import fs from 'node:fs';
import path from 'node:path';

const HEAD_BYTES = 8 * 1024;
const TAIL_BYTES = 96 * 1024;
const MAX_TIMELINE_EVENTS = 24;
const MAX_TAIL_LINES = 60;
const MAX_REPORT_BYTES = 64 * 1024;

const NOISE_LINE_RE = /^(?:\d{4}-\d{2}-\d{2}T\S+\s+(?:ERROR|WARN|INFO|DEBUG)\s+(?:codex_|rmcp::)|codex_models_manager|rmcp::|hook:|\[(?:mcp|hook)-noise\])/i;
const SHELL_PREFIX_RE = /^\/(?:usr\/)?bin\/(?:zsh|bash|sh)\s+-l?c\s+/;
const TRAILING_IN_DIR_RE = /\s+in\s+\/\S+$/;
const EXEC_RESULT_RE = /^\s*(succeeded|exited\s+(-?\d+))\s+in\s+([^:]+):?$/;
const FILE_UPDATE_ENTRY_RE = /^([MADRCU?!])\s+(.+)$/;
const PATCH_COMPLETED_RE = /^patch:\s+completed\b/i;

// Keep these patterns in sync with log_has_quota_error in run_state.sh.
const QUOTA_RE = /\b(?:usage_limit_reached|insufficient_quota|rate_limit_exceeded|exceeded your current quota|(?:hit|reached) your usage limit|usage limit has been reached|billing hard limit|rate limit (?:reached|exceeded))\b/i;
const RATE_RE = /\b(?:429 too many requests|http 429|status(?: code)?(?: +|:\s*)429)\b/i;
const RESUME_RE = /^(?:thinking|codex|tokens used)$/i;
const CONTENT_RE = /^(?:(?:user|exec)$|(?:file update|apply patch|diff)(?: |$)|patch: completed|@@ )/i;
const MCP_RE = /\br?mcp(?:\b|_)/i;
const DIAGNOSTIC_RE = /^(?:(?:api|openai|codex) )?(?:error|fatal):/i;
const ERROR_JSON_RE = /^\{\s*(?:$|"(?:error|code|type|message|status)"\s*:)/i;
const DETAIL_RE = /^(?:\{?\s*"(?:error|type|code|message|status)"\s*:|(?:details?|message|code|type|status(?: code)?|body|caused by):)/i;
const SOURCE_RE = /^(?:[+#*/>|-]|(?:const|let|var|return|throw|assert|expect|test|it|assertionerror|expected|received)\b|\d+\s*[:|])|[={"`]|\w\(|(?:^|\W)'/i;

export function detectFailureReason(tailLines) {
  // A full window may start halfway through a prompt or a tool's stdout.
  let inContent = tailLines.length >= MAX_TAIL_LINES;
  let diagnostic = '';
  let collecting = false;
  const bare = [];
  for (const raw of tailLines) {
    const line = raw.trim();
    if (!line || NOISE_LINE_RE.test(line)) continue;
    if (RESUME_RE.test(line) || CONTENT_RE.test(line)) {
      inContent = CONTENT_RE.test(line);
      diagnostic = '';
      collecting = false;
      bare.length = 0;
      continue;
    }
    if (MCP_RE.test(line)) {
      inContent = true;
      collecting = false;
      continue;
    }

    // A top-level CLI error can follow tool output without a section delimiter.
    // JSON inside that output is only evidence when attached to such an error.
    const messageDetail = collecting && /^\{\s*"message"\s*:/i.test(raw);
    if (DIAGNOSTIC_RE.test(raw) || (!inContent && !messageDetail && ERROR_JSON_RE.test(raw))) {
      inContent = false;
      diagnostic = line;
    } else if (collecting && (line === '{' || DETAIL_RE.test(line) ||
        ((/^\s/.test(raw) || diagnostic.endsWith(':')) && !SOURCE_RE.test(line)))) {
      diagnostic += '\n' + line;
    } else {
      collecting = false;
      if (!inContent && !diagnostic && !SOURCE_RE.test(line)) {
        bare.push(line);
        if (bare.length > 5) bare.shift();
      }
      continue;
    }
    collecting = !line.endsWith('}');
  }
  const terminal = diagnostic || bare.join('\n');
  return QUOTA_RE.test(terminal) || RATE_RE.test(terminal) ? 'quota' : '';
}

function truncateText(text, maxLen = 140) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function stripShellWrapper(rawCommand) {
  let text = String(rawCommand || '').trim();
  if (!SHELL_PREFIX_RE.test(text)) {
    return truncateText(text, 160);
  }
  text = text.replace(SHELL_PREFIX_RE, '').replace(TRAILING_IN_DIR_RE, '').trim();
  if (text.length >= 2 && (text[0] === "'" || text[0] === '"')) {
    const quote = text[0];
    if (text[text.length - 1] === quote) {
      text = text.slice(1, -1);
    } else {
      text = text.slice(1);
    }
    if (quote === '"') {
      text = text.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    } else {
      text = text.replace(/'\\''/g, "'").replace(/\\'/g, "'");
    }
  }
  return truncateText(text, 160);
}

export function readBoundedFile(filePath, { headBytes = HEAD_BYTES, tailBytes = TAIL_BYTES } = {}) {
  if (!filePath || typeof filePath !== 'string') {
    return { head: '', tail: '', truncated: false, size: 0, mtimeMs: null, exists: false };
  }
  let fd;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return { head: '', tail: '', truncated: false, size: 0, mtimeMs: null, exists: false };
    }
    const size = stat.size;
    const mtimeMs = Number.isFinite(stat.mtimeMs) ? stat.mtimeMs : null;
    if (size === 0) {
      return { head: '', tail: '', truncated: false, size: 0, mtimeMs, exists: true };
    }
    fd = fs.openSync(filePath, 'r');
    if (size <= headBytes + tailBytes) {
      const buf = Buffer.alloc(size);
      fs.readSync(fd, buf, 0, size, 0);
      const text = buf.toString('utf8');
      return { head: text, tail: text, truncated: false, size, mtimeMs, exists: true };
    }
    const headBuf = Buffer.alloc(headBytes);
    fs.readSync(fd, headBuf, 0, headBytes, 0);
    const tailBuf = Buffer.alloc(tailBytes);
    fs.readSync(fd, tailBuf, 0, tailBytes, size - tailBytes);
    let tailText = tailBuf.toString('utf8');
    const firstNewline = tailText.indexOf('\n');
    if (firstNewline >= 0 && firstNewline < 256) {
      tailText = tailText.slice(firstNewline + 1);
    }
    return {
      head: headBuf.toString('utf8'),
      tail: tailText,
      truncated: true,
      size,
      mtimeMs,
      exists: true,
    };
  } catch {
    return { head: '', tail: '', truncated: false, size: 0, mtimeMs: null, exists: false };
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors on read-only handles.
      }
    }
  }
}

export function readReportFile(filePath, maxBytes = MAX_REPORT_BYTES) {
  if (!filePath || typeof filePath !== 'string') return '';
  let fd;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0) return '';
    const bytesToRead = Math.min(stat.size, maxBytes);
    const buf = Buffer.alloc(bytesToRead);
    fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buf, 0, bytesToRead, 0);
    let text = buf.toString('utf8');
    if (stat.size > maxBytes) {
      text += '\n\n...(truncated)';
    }
    return text.trim();
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors.
      }
    }
  }
}

function parseHeaderMetadata(headText) {
  const meta = {
    workdir: '',
    model: '',
    sandbox: '',
    effort: '',
    sessionId: '',
  };
  const lines = headText.split(/\r?\n/).slice(0, 80);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!meta.workdir && trimmed.startsWith('workdir:')) {
      meta.workdir = trimmed.slice('workdir:'.length).trim();
    } else if (!meta.model && trimmed.startsWith('model:')) {
      meta.model = trimmed.slice('model:'.length).trim();
    } else if (!meta.sandbox && trimmed.startsWith('sandbox:')) {
      meta.sandbox = trimmed.slice('sandbox:'.length).trim();
    } else if (!meta.effort && trimmed.startsWith('reasoning effort:')) {
      meta.effort = trimmed.slice('reasoning effort:'.length).trim();
    } else if (!meta.sessionId && trimmed.startsWith('session id:')) {
      meta.sessionId = trimmed.slice('session id:'.length).trim();
    }
  }
  return meta;
}

function normalizeFilePath(rawPath, cwd) {
  const cleaned = String(rawPath || '').trim();
  if (!cleaned) return '';
  if (path.isAbsolute(cleaned)) return cleaned;
  if (cwd && path.isAbsolute(cwd)) return path.resolve(cwd, cleaned);
  return cleaned;
}

export function parseCodexLog({ head = '', tail = '' }, { cwd = '' } = {}) {
  const header = parseHeaderMetadata(head);
  const effectiveCwd = header.workdir || cwd;
  const lines = tail.split(/\r?\n/);

  const events = [];
  const editedFilesMap = new Map();
  const cleanTail = [];

  let section = 'idle';
  let currentExec = null;
  let expectingTokensValue = false;
  let tokensUsed = null;
  let commandCount = 0;
  let latestCodexLine = '';
  let latestThinkingLine = '';
  let phase = 'starting';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) continue;
    if (NOISE_LINE_RE.test(trimmed)) continue;

    cleanTail.push(line);
    if (cleanTail.length > MAX_TAIL_LINES) {
      cleanTail.shift();
    }

    if (expectingTokensValue) {
      if (/^[0-9][0-9,]*$/.test(trimmed)) {
        const parsed = Number.parseInt(trimmed.replace(/,/g, ''), 10);
        if (Number.isFinite(parsed)) tokensUsed = parsed;
      }
      expectingTokensValue = false;
      continue;
    }

    if (trimmed === 'tokens used') {
      expectingTokensValue = true;
      section = 'tokens';
      continue;
    }

    if (trimmed === 'exec') {
      section = 'exec_cmd';
      phase = 'exec';
      currentExec = null;
      continue;
    }

    if (trimmed === 'thinking') {
      section = 'thinking';
      phase = 'thinking';
      continue;
    }

    if (trimmed === 'file update' || PATCH_COMPLETED_RE.test(trimmed)) {
      section = trimmed === 'file update' ? 'file_update' : 'patch_completed';
      phase = 'editing';
      continue;
    }

    if (trimmed === 'codex') {
      section = 'codex';
      phase = 'reporting';
      continue;
    }

    if (trimmed === 'user') {
      section = 'user';
      continue;
    }

    if (section === 'exec_cmd') {
      const cmdSummary = stripShellWrapper(trimmed);
      commandCount += 1;
      currentExec = {
        kind: 'exec',
        summary: cmdSummary,
        status: 'running',
        duration: '',
      };
      events.push(currentExec);
      section = 'exec_output';
      continue;
    }

    if (section === 'exec_output') {
      const resultMatch = EXEC_RESULT_RE.exec(line);
      if (resultMatch && currentExec) {
        if (resultMatch[1] === 'succeeded') {
          currentExec.status = 'ok';
        } else {
          currentExec.status = `exit ${resultMatch[2] || '?'}`;
        }
        currentExec.duration = resultMatch[3].trim();
      }
      continue;
    }

    if (section === 'file_update' || section === 'patch_completed') {
      const fileMatch = FILE_UPDATE_ENTRY_RE.exec(trimmed);
      if (fileMatch) {
        const changeType = fileMatch[1];
        const absPath = normalizeFilePath(fileMatch[2], effectiveCwd);
        if (absPath) {
          editedFilesMap.set(absPath, { status: changeType, path: absPath });
          events.push({
            kind: 'file',
            summary: `${changeType} ${path.basename(absPath)}`,
            path: absPath,
            status: changeType,
          });
        }
        continue;
      }
      if (
        section === 'patch_completed' &&
        trimmed !== '--------' &&
        !/^(?:apply_patch|patch:|succeeded|exited)\b/i.test(trimmed) &&
        (/^[./~]/.test(trimmed) || trimmed.includes('/') || /^[\w.-]+\.[A-Za-z0-9]+$/.test(trimmed))
      ) {
        const absPath = normalizeFilePath(trimmed, effectiveCwd);
        if (absPath) {
          const prev = editedFilesMap.get(absPath);
          editedFilesMap.set(absPath, { status: prev?.status || '', path: absPath });
          events.push({
            kind: 'file',
            summary: path.basename(absPath),
            path: absPath,
            status: prev?.status || '',
          });
        }
      }
      continue;
    }

    if (section === 'thinking') {
      if (!latestThinkingLine || trimmed.length > 8) {
        latestThinkingLine = truncateText(trimmed, 120);
      }
      continue;
    }

    if (section === 'codex') {
      if (trimmed !== '--------' && trimmed.length > 2) {
        latestCodexLine = truncateText(trimmed, 140);
      }
    }
  }

  let currentActivity = '';
  const lastEvent = events[events.length - 1];
  if (phase === 'exec' && lastEvent?.kind === 'exec') {
    currentActivity =
      lastEvent.status === 'running'
        ? `Running: ${lastEvent.summary}`
        : `Ran (${lastEvent.status}${lastEvent.duration ? `, ${lastEvent.duration}` : ''}): ${lastEvent.summary}`;
  } else if (phase === 'editing' && lastEvent?.kind === 'file') {
    currentActivity = `Edited ${lastEvent.summary}`;
  } else if (phase === 'thinking' && latestThinkingLine) {
    currentActivity = `Thinking: ${latestThinkingLine}`;
  } else if (phase === 'reporting' && latestCodexLine) {
    currentActivity = latestCodexLine;
  } else if (lastEvent) {
    currentActivity = lastEvent.summary;
  } else if (header.sessionId) {
    currentActivity = 'Codex session initialized';
  } else {
    currentActivity = 'Starting Codex worker…';
  }

  return {
    header,
    phase,
    currentActivity,
    commandCount,
    editedFiles: Array.from(editedFilesMap.values()),
    tokensUsed,
    events: events.slice(-MAX_TIMELINE_EVENTS),
    tailLines: cleanTail,
  };
}

export {
  HEAD_BYTES, TAIL_BYTES, FILE_UPDATE_ENTRY_RE, NOISE_LINE_RE, PATCH_COMPLETED_RE,
  normalizeFilePath, parseHeaderMetadata, truncateText,
};
