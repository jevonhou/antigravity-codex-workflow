import path from 'node:path';
import {
  FILE_UPDATE_ENTRY_RE, NOISE_LINE_RE, PATCH_COMPLETED_RE,
  normalizeFilePath, parseHeaderMetadata, stripShellWrapper, truncateText,
} from './log-parser.mjs';
import { scanLines } from './stream-reader.mjs';

const EXEC_RESULT_STRICT_RE = /^\s*(succeeded|exited\s+(-?\d+))\s+in\s+(\d+(?:\.\d+)?\s*(?:ms|s|m|h)(?:\s+\d+(?:\.\d+)?\s*(?:ms|s))?):?$/;
const TOOL_RE = /^(?:mcp:\s*|tool\s+)([\w.-]+)(.*)$|^(web_search|image_generation)\b(.*)$/;
const SECTION_RE = /^(?:user|codex|thinking|exec|file update|apply patch|tokens used)$/;
const SHELL_RE = /^\/(?:usr\/)?bin\/(?:bash|zsh|sh)\s+-l?c\s+/;
const TOKEN_COUNT_RE = /^\d+(?:,\d+)*$/;
const COMMAND_RE = /^(?:[./~]\S+|(?:[\w]+=[^\s]+\s+)*[\w.-]+\s+\S|(?:ls|pwd|date|env|whoami|true|false|make|uptime|hostname|printenv|id|df|ps|jobs|uname|echo|cat|wait|exit|bash|sh|zsh)$)/;
const CODE_RE = /^(?:(?:const|let|var|class|function|return|import|export|def|from)\s|[{}[\]]|\w+\()/;
const FILE_MARKER_RE = /^(?:file update|apply patch)(?:$| in \/)/;
const isFileMarker = text => FILE_MARKER_RE.test(text) || PATCH_COMPLETED_RE.test(text);
const isNoise = text => NOISE_LINE_RE.test(text) || /^(?:codex_\w+::|rmcp::|hook:)/.test(text);

function fileEntry(text, allowBare) {
  let match = FILE_UPDATE_ENTRY_RE.exec(text);
  if (match) return { status: match[1], path: match[2] };
  match = /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(text);
  if (match) return { status: { Update: 'M', Add: 'A', Delete: 'D' }[match[1]], path: match[2] };
  match = /^diff --git a\/(.+) b\/\1$/.exec(text);
  if (match) return { status: '', path: match[1], diff: true };
  match = /^diff --git a\/.+? b\/(.+)$/.exec(text);
  if (match) return { status: '', path: match[1], diff: true };
  match = /^diff --git (?:a\/)?(.+?) (?:b\/)?(.+)$/.exec(text);
  if (match) return { status: '', path: match[2], diff: true };
  if (allowBare && /^(?:(?:\/|\.\.?\/|~\/)[^\s\0\r\n][^\0\r\n]*|[\w.-]+\/[\w./-]+|[\w.-]+\.[\w-]+)$/.test(text) && !/[;|&<>`$]/.test(text)) {
    return { status: '', path: text };
  }
  return null;
}

function toolLine(text) {
  const match = TOOL_RE.exec(text);
  if (!match) return null;
  const name = match[1] || match[3];
  const detail = (match[2] ?? match[4]).trim();
  const status = /^(?:ready|success|succeeded|completed|done|ok)\b/i.test(detail) ? 'ok'
    : /^(?:failed|error|unavailable)\b/i.test(detail) ? 'error' : 'running';
  const duration = /\bin (\d+(?:\.\d+)?\s*(?:ms|s|m|h))\b/.exec(detail)?.[1];
  return { name, summary: truncateText(text), status, ...(duration && { duration }) };
}

export function streamHeader(buf, parse = parseHeaderMetadata) {
  // Metadata-like lines in the prompt or stdout do not belong to the header.
  const lines = [];
  for (const { text } of scanLines(buf.subarray(0, 64 * 1024))) {
    const marker = text.trimEnd();
    if (SECTION_RE.test(marker) || isFileMarker(marker)) break;
    lines.push(text);
    if (lines.length === 80) break;
  }
  return parse(lines.join('\n'));
}

function* logLines(buf, offset) {
  for (const line of scanLines(buf, offset)) {
    if (!isNoise(line.text.trim())) yield line;
  }
}

function heredocDelimiters(text) {
  if (!text.includes('<<')) return [];
  // The wrapper quotes the script as a whole. Only scan inside an open script.
  text = text.trim();
  if (SHELL_RE.test(text)) {
    text = text.replace(SHELL_RE, '');
    if (/^['"]/.test(text)) {
      const quote = text[0];
      if (text.includes(quote + ' in /') || (text.endsWith(quote) && !text.endsWith('\\' + quote))) return [];
      text = text.slice(1);
      if (quote === '"') text = text.replace(/\\"/g, '"');
    } else if (/\s+in \//.test(text)) return [];
  }
  const ends = [];
  // Consume quoted arguments, escaped characters and arithmetic before redirections.
  const tokens = /\\.|'[^']*(?:'|$)|"(?:\\.|[^"\\])*(?:"|$)|\(\(.*?(?:\)\)|$)|(?<!<)<<(?!<)-?\s*(['"]?)([A-Za-z_][\w.-]*)\1(?=$|[\s;|&<>])/g;
  for (const match of text.matchAll(tokens)) {
    if (match[2]) ends.push(match[2]);
  }
  return ends;
}

function parseWindow(buf, offset, items, { prefix, cwd, isFinished, headOnly = false, recovering = false }) {
  let mode = 'idle';
  let active;
  let field;
  let separator = '';
  let fence = '';
  let fenceCloseOffset = -2; // -2: unchecked, -1: proven unclosed, >=0: exact close byteOffset
  let skipThrough = -1;
  let literalMarker = false;
  let acceptingPaths = false;
  const pending = new Set();
  let unresolvedCount = 0;
  const tentativeResults = [];
  const files = new Map();
  const tools = new Map();
  const heredocs = [];

  function begin(nextMode, item, nextField) {
    mode = nextMode;
    active = item;
    field = nextField;
    separator = '';
    literalMarker = false;
    if (mode !== 'file') files.clear();
  }

  function append(line) {
    if (!active || !field) return;
    active[field] = (active[field] || '') + separator + line.text;
    separator = line.eol;
  }

  function add(kind, line, data) {
    const item = { id: `${prefix}:${kind}:${line.byteOffset}`, kind, ...data };
    items.push(item);
    return item;
  }

  // Look ahead only at candidates. Do not split the whole 6 MiB window into objects.
  function following(line) {
    const start = line.nextOffset;
    for (const next of logLines(buf.subarray(start - offset), start)) {
      if (next.text.trim()) return next;
    }
    return null;
  }

  function tokenCount(line) {
    const next = following(line);
    return next && (next.eol || isFinished) && TOKEN_COUNT_RE.test(next.text.trim()) ? next : null;
  }

  function closesFence(text) {
    const trimmed = text.trim();
    return trimmed.startsWith(fence) && /^(`+|~+)$/.test(trimmed);
  }

  // Scan at most once per opened stdout fence (O(N) worst-case):
  // - ignores shorter nested fences (e.g. ``` inside ````)
  // - rejects borrowed closing fences from later language-tagged or self-paired reply blocks
  function analyzeStdoutFence(openLine) {
    const fenceChar = fence[0];
    const fenceLen = fence.length;
    const rest = buf.subarray(openLine.nextOffset - offset);
    let sawCodex = false;
    const bareAfterCodex = [];
    for (const next of logLines(rest, openLine.nextOffset)) {
      const t = next.text.trimEnd();
      if (closesFence(t)) {
        if (!sawCodex) return next.byteOffset;
        bareAfterCodex.push(next.byteOffset);
        continue;
      }
      const openM = /^\s*(`{3,}|~{3,})\s*\S/.exec(t);
      if (openM && openM[1][0] === fenceChar && openM[1].length >= fenceLen) {
        return bareAfterCodex.length % 2 === 1 ? bareAfterCodex[0] : -1;
      }
      if (t === 'codex') sawCodex = true;
    }
    return bareAfterCodex.length % 2 === 1 ? bareAfterCodex[0] : -1;
  }

  function isTerminalCodexEscape(line) {
    const rest = buf.subarray(line.nextOffset - offset);
    let sawContent = false;
    let innerFence = '';
    for (const next of logLines(rest, line.nextOffset)) {
      const t = next.text.trimEnd();
      const fM = /^\s*(`{3,}|~{3,})(.*)$/.exec(t);
      if (innerFence) {
        if (fM && fM[1].startsWith(innerFence) && !fM[2].trim()) innerFence = '';
        sawContent = true;
        continue;
      }
      if (fM) {
        innerFence = fM[1];
        sawContent = true;
        continue;
      }
      if (EXEC_RESULT_STRICT_RE.test(next.text)) return false;
      if (t === 'exec' && SHELL_RE.test(following(next)?.text.trim() || '')) return false;
      if (t === 'tokens used') {
        const count = tokenCount(next);
        if (count) return sawContent && !following(count);
      }
      if (t) sawContent = true;
    }
    return false;
  }

  function commandBoundary(next) {
    const command = next?.text.trim();
    if (!command || SECTION_RE.test(command) || isFileMarker(command)
        || CODE_RE.test(command) || FILE_UPDATE_ENTRY_RE.test(command)) return false;
    if (COMMAND_RE.test(command)) return true;
    if (!/^[\w.-]+$/.test(command)) return false;
    // Bare executable names need corroboration in text or stdout.
    if (mode === 'idle' || mode === 'exec_cmd') return true;
    return EXEC_RESULT_STRICT_RE.test(following(next)?.text || '');
  }

  function fileBoundary(next) {
    if (!next) return false;
    const entry = fileEntry(next.text.trim(), true);
    if (!entry) return false;
    if (mode !== 'exec_output' || entry.diff) return true;
    // A lone status line embedded in otherwise ordinary stdout is not a diff.
    const after = following(next)?.text;
    return !after || SECTION_RE.test(after) || isFileMarker(after) || TOOL_RE.test(after)
      || fileEntry(after, true) || /^(?:@@|[-+]|index |diff |\*\*\* | )/.test(after);
  }

  function commandLine(line) {
    append(line);
    if (heredocs.length) {
      const end = heredocs[0];
      const text = line.text.trim();
      if (text === end || (text.startsWith(end) && /^['"](?: in .+)?$/.test(text.slice(end.length)))) {
        heredocs.shift();
      }
    } else {
      const ends = heredocDelimiters(line.text);
      if (ends.length && !EXEC_RESULT_STRICT_RE.test(following(line)?.text || '')) {
        heredocs.push(...ends);
      }
    }
  }

  function demoteTentativeRecoveries() {
    while (tentativeResults.length) {
      const entry = tentativeResults.pop();
      const idx = items.indexOf(entry.cmd);
      const detached = {
        id: `${prefix}:exec:${entry.resultByteOffset}`,
        kind: 'exec',
        summary: '',
        command: '',
        status: entry.cmd.status,
        duration: entry.cmd.duration,
        output: entry.cmd.output,
        unattributed: true,
      };
      entry.cmd.status = 'unknown';
      entry.cmd.duration = '';
      entry.cmd.output = '';
      if (idx >= 0) items.splice(idx + 1, 0, detached);
      else items.push(detached);
      if (active === entry.cmd) active = detached;
    }
  }

  function result(line, match) {
    let item;
    if (unresolvedCount === 0 && pending.size === 1) {
      [item] = pending;
      if (recovering) {
        tentativeResults.push({ cmd: item, resultByteOffset: line.byteOffset });
      }
    } else {
      // Only a truly orphan result (neither pending nor known unresolved concurrent
      // results) reveals pre-window concurrency and demotes tentative attributions.
      if (recovering && pending.size === 0 && unresolvedCount === 0) {
        demoteTentativeRecoveries();
      }
      for (const candidate of pending) candidate.status = 'unknown';
      unresolvedCount = Math.max(0, unresolvedCount + pending.size - 1);
      item = add('exec', line, { summary: '', command: '', output: '', unattributed: true });
    }
    pending.clear();
    item.status = match[1] === 'succeeded' ? 'ok' : `exit ${match[2]}`;
    item.duration = match[3];
    begin('exec_output', item, 'output');
  }

  function change(line, entry) {
    const abs = normalizeFilePath(entry.path, cwd);
    let item = files.get(abs);
    if (!item) {
      const relative = cwd && path.isAbsolute(cwd) ? path.relative(cwd, abs) : '';
      const displayPath = relative && !/^\.\.(?:\/|$)/.test(relative) ? relative : path.basename(abs);
      item = add('file', line, { path: abs, displayPath, status: entry.status });
      files.set(abs, item);
    } else if (entry.status) {
      item.status = entry.status;
    }
    begin('file', item, 'diff');
    if (item.diff) separator = '\n';
    if (entry.diff) append(line);
    acceptingPaths = !entry.diff;
  }

  for (const line of logLines(buf, offset)) {
    if (line.byteOffset <= skipThrough) continue;
    const text = line.text.trimEnd();
    const complete = line.eol || (isFinished && !headOnly);
    if (heredocs.length) {
      commandLine(line);
      continue;
    }
    if (!complete) {
      const entry = mode === 'file' && !active && acceptingPaths && fileEntry(text, true);
      if (entry) change(line, entry);
      else append(line);
      continue;
    }
    const match = EXEC_RESULT_STRICT_RE.exec(line.text);
    const fenceMode = mode !== 'exec_cmd' && mode !== 'idle' && mode !== 'file' && mode !== 'tokens';
    if (fence && fenceMode && fenceCloseOffset === -1) {
      const boundary = match
        || (text === 'exec' && SHELL_RE.test(following(line)?.text.trim() || ''))
        || (text === 'tokens used' && tokenCount(line))
        || (text === 'codex' && (mode === 'prompt' || isTerminalCodexEscape(line)));
      if (boundary) {
        fence = '';
        fenceCloseOffset = -2;
      }
    }
    if (fenceMode) {
      const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
      if (fence || marker) {
        if (!fence) {
          fence = marker;
          fenceCloseOffset = analyzeStdoutFence(line);
        } else if (marker && closesFence(text) && (fenceCloseOffset < 0 || line.byteOffset === fenceCloseOffset)) {
          fence = '';
          fenceCloseOffset = -2;
        }
        append(line);
        continue;
      }
    }

    if (match && !headOnly && !(recovering && mode === 'idle')) {
      result(line, match);
      continue;
    }

    if (text === 'user' && !recovering && (mode === 'idle' || mode === 'tool')) {
      begin('prompt', add('prompt', line, { text: '', source: 'log' }), 'text');
      continue;
    }

    if (text === 'codex' || text === 'thinking') {
      const next = following(line);
      const output = mode === 'exec_output';
      if (next && !SECTION_RE.test(next.text) && !isFileMarker(next.text)
          && !(output && (CODE_RE.test(next.text) || FILE_UPDATE_ENTRY_RE.test(next.text)))) {
        if (headOnly) return;
        const item = text === 'codex'
          ? add('message', line, { text: '', source: 'log' })
          : add('thinking', line, { text: '' });
        begin(item.kind, item, 'text');
        continue;
      }
      literalMarker = true;
      append(line);
      continue;
    }

    if (text === 'exec') {
      const next = following(line);
      if (commandBoundary(next)) {
        if (headOnly) return;
        const item = add('exec', line, {
          summary: stripShellWrapper(next.text), command: '', output: '', duration: '', status: 'running',
        });
        pending.add(item);
        begin('exec_cmd', item, 'command');
        skipThrough = next.byteOffset;
        commandLine(next);
        continue;
      }
    }

    if (isFileMarker(text) && !literalMarker) {
      let next = following(line);
      if (text.startsWith('apply patch') && (next?.text === '*** Begin Patch' || PATCH_COMPLETED_RE.test(next?.text || ''))) {
        next = following(next);
      }
      if (fileBoundary(next)) {
        if (headOnly) return;
        if (text.startsWith('apply patch')) files.clear();
        begin('file', null, null);
        acceptingPaths = true;
        continue;
      }
    }

    if (text === 'tokens used') {
      const next = tokenCount(line);
      if (next) {
        if (headOnly) return;
        skipThrough = next.byteOffset;
        begin('tokens', null, null);
        continue;
      }
    }

    const tool = toolLine(text);
    if (tool) {
      if (headOnly && mode === 'idle') continue;
      if (headOnly) return;
      let item = tools.get(tool.name);
      if (item && tool.status !== 'running') {
        Object.assign(item, tool);
      } else {
        item = add('tool', line, tool);
      }
      if (tool.status === 'running') tools.set(tool.name, item);
      else tools.delete(tool.name);
      begin('tool', item, 'output');
      continue;
    }

    if (mode === 'file') {
      if (text === '*** Begin Patch' || text === '*** End Patch' || PATCH_COMPLETED_RE.test(text)) continue;
      const entry = fileEntry(text, acceptingPaths);
      if (entry) {
        change(line, entry);
        continue;
      }
      if (text) acceptingPaths = false;
    }
    if (text) literalMarker = false;
    if (mode === 'exec_cmd') commandLine(line);
    else append(line);
  }
  if (headOnly && mode === 'prompt' && active.text) active.truncated = true;
}

export function parseStream(readResult, {
  runId, cwd = '', header = streamHeader(readResult.headBuf), promptPreview = '', effectiveStatus = 'running',
  isFinished = effectiveStatus !== 'running',
} = {}) {
  const { headBuf, tailBuf, tailOffset, truncated, logGen, omittedBytes } = readResult;
  const prefix = `${runId}:${logGen}`;
  const options = { prefix, cwd: header.workdir || cwd, isFinished };
  const items = [];
  if (!readResult.exists) return { header, items };
  parseWindow(headBuf, 0, items, { ...options, headOnly: truncated });
  const promptIndex = items.findIndex(item => item.kind === 'prompt');
  if (promptIndex >= 0) {
    const [prompt] = items.splice(promptIndex, 1);
    if (prompt.text.trim()) items.unshift(prompt);
  }
  if (items[0]?.kind !== 'prompt' && typeof promptPreview === 'string' && promptPreview.trim()) {
    items.unshift({ id: `${prefix}:prompt:synthetic:0`, kind: 'prompt', text: promptPreview, source: 'preview' });
  }
  if (truncated) {
    items.push({ id: `${prefix}:gap:synthetic:0`, kind: 'gap', reason: 'log_window', omittedBytes });
    parseWindow(tailBuf, tailOffset, items, { ...options, recovering: true });
  }
  if (isFinished) {
    for (const item of items) {
      if (item.status === 'running') {
        item.status = effectiveStatus === 'interrupted' ? 'interrupted' : 'unknown';
      }
    }
  }
  return { header, items };
}
