/**
 * Codex Desktop-style chronological message stream presenter and incremental DOM patcher.
 * Uses full rendered-content signatures to prevent stale equal-length or locale updates.
 * Plain-text escaping for commands/outputs/diffs; Markdown rendering only for assistant prose.
 */

import {
  isStreamExpanded,
  reconcileGroupExpandKeys,
} from './message-stream-state.mjs';

export const STREAM_STRINGS = {
  en: {
    tabActivity: 'Stream',
    metaProject: 'Project',
    streamPromptLabel: 'Task brief',
    streamPromptPreview: 'Preview',
    streamPromptTruncated: 'Truncated',
    streamShowMore: 'Show full prompt',
    streamShowLess: 'Collapse',
    streamThinking: 'Reasoning',
    streamFinalReply: 'Final response',
    streamWorking: 'Codex is working…',
    streamCopyCmd: 'Copy',
    streamUnattributed: 'Background output',
    streamStatusRunning: 'Running',
    streamStatusOk: 'Done',
    streamStatusUnknown: 'Unconfirmed',
    streamStatusInterrupted: 'Interrupted',
    streamStatusError: 'Failed',
    streamTruncatedNote: 'Long message trimmed for responsiveness. Open Report or Log for full text.',
    streamCommandTruncated: 'Command trimmed',
    streamOutputTruncated: 'Output trimmed',
    streamDiffTruncated: 'Diff trimmed',
    streamSuperseded: 'Log file was reused by a newer run, so this run’s transcript is hidden.',
    streamGapWindow: (kb) => `Earlier log omitted (${kb} KB)`,
    streamGapItems: (n) => `${n} earlier ${n === 1 ? 'event' : 'events'} omitted`,
    streamGapBudget: 'Earlier details omitted to fit view budget',
    streamJumpLatest: (n) => (n > 0 ? `Latest · ${n} new` : 'Jump to latest'),
    streamGroupRunning: (parts) => `Working · ${parts}`,
    streamGroupDone: (parts) => parts,
    streamCmdPart: (n) => `${n} ${n === 1 ? 'command' : 'commands'}`,
    streamCmdRunningPart: (n) => `${n} ${n === 1 ? 'command' : 'commands'}`,
    streamToolPart: (n) => `${n} ${n === 1 ? 'tool' : 'tools'}`,
    streamFilePart: (n) => `${n} ${n === 1 ? 'file' : 'files'} edited`,
    streamErrPart: (n) => `${n} failed`,
    streamOpenFile: 'Open',
  },
  zh: {
    tabActivity: '消息流',
    metaProject: '所属项目',
    streamPromptLabel: '任务指令',
    streamPromptPreview: '预览',
    streamPromptTruncated: '已截断',
    streamShowMore: '展开完整指令',
    streamShowLess: '收起',
    streamThinking: '思考过程',
    streamFinalReply: '最终回复',
    streamWorking: 'Codex 正在推进…',
    streamCopyCmd: '复制',
    streamUnattributed: '后台输出',
    streamStatusRunning: '执行中',
    streamStatusOk: '完成',
    streamStatusUnknown: '未确认',
    streamStatusInterrupted: '已中断',
    streamStatusError: '失败',
    streamTruncatedNote: '部分超长正文已精简，可切到「报告」或「日志」查看全文。',
    streamCommandTruncated: '命令已精简，完整内容见日志',
    streamOutputTruncated: '输出已精简',
    streamDiffTruncated: '变更差异已精简',
    streamSuperseded: '原始日志路径已被更新的任务复用，为避免串单已隐藏该次消息流。',
    streamGapWindow: (kb) => `已省略更早日志（约 ${kb} KB）`,
    streamGapItems: (n) => `已省略更早的 ${n} 条记录`,
    streamGapBudget: '为保持流畅已省略部分较早记录',
    streamJumpLatest: (n) => (n > 0 ? `回到底部 · ${n} 条新动态` : '回到底部'),
    streamGroupRunning: (parts) => `正在执行 · ${parts}`,
    streamGroupDone: (parts) => parts,
    streamCmdPart: (n) => `执行了 ${n} 条命令`,
    streamCmdRunningPart: (n) => `${n} 条命令`,
    streamToolPart: (n) => `调用了 ${n} 次工具`,
    streamFilePart: (n) => `修改 ${n} 个文件`,
    streamErrPart: (n) => `${n} 条失败`,
    streamOpenFile: '打开',
  },
};

function normalizeCompareText(text) {
  return String(text || '').replace(/\r\n/g, '\n').trim();
}

function isErrorStatus(status) {
  const s = String(status || '');
  return s.startsWith('exit') || s === 'error';
}

function formatStatusMeta(item, dict) {
  const s = String(item.status || '');
  if (s === 'running') return { cls: 'run', label: dict.streamStatusRunning };
  if (s === 'ok') return { cls: 'ok', label: item.duration || dict.streamStatusOk };
  if (isErrorStatus(s)) {
    const label = s.startsWith('exit')
      ? [s, item.duration].filter(Boolean).join(' · ')
      : [dict.streamStatusError, item.duration].filter(Boolean).join(' · ');
    return { cls: 'err', label };
  }
  if (s === 'interrupted') return { cls: 'warn', label: dict.streamStatusInterrupted };
  if (s === 'unknown') return { cls: 'mute', label: dict.streamStatusUnknown };
  return { cls: 'mute', label: item.duration || s };
}

function summarizeActionGroup(items, dict) {
  let cmdCount = 0;
  let toolCount = 0;
  let errCount = 0;
  let runningCount = 0;
  const filePaths = new Set();

  for (const item of items) {
    if (item.kind === 'exec') {
      if (!item.unattributed) cmdCount += 1;
      if (isErrorStatus(item.status)) errCount += 1;
      if (item.status === 'running') runningCount += 1;
    } else if (item.kind === 'tool') {
      toolCount += 1;
      if (isErrorStatus(item.status)) errCount += 1;
      if (item.status === 'running') runningCount += 1;
    } else if (item.kind === 'file') {
      filePaths.add(item.path || item.displayPath || item.id);
    }
  }

  const parts = [];
  if (cmdCount > 0) {
    parts.push(runningCount > 0 ? dict.streamCmdRunningPart(cmdCount) : dict.streamCmdPart(cmdCount));
  }
  if (toolCount > 0) parts.push(dict.streamToolPart(toolCount));
  if (filePaths.size > 0) parts.push(dict.streamFilePart(filePaths.size));
  if (!parts.length && items.length > 0) parts.push(dict.streamUnattributed);
  if (errCount > 0) parts.push(dict.streamErrPart(errCount));

  const joined = parts.join(' · ');
  return {
    title: runningCount > 0 ? dict.streamGroupRunning(joined) : dict.streamGroupDone(joined),
    cmdCount,
    toolCount,
    fileCount: filePaths.size,
    errCount,
    runningCount,
    hasError: errCount > 0,
    hasRunning: runningCount > 0,
  };
}

function synthesizeLegacyStream(detail) {
  const out = [];
  if (detail.promptPreview) {
    out.push({
      id: `${detail.runId || 'run'}:legacy:prompt:0`,
      kind: 'prompt',
      text: detail.promptPreview,
      source: 'preview',
    });
  }
  const events = Array.isArray(detail.events) ? detail.events : [];
  events.forEach((ev, idx) => {
    if (ev.kind === 'file') {
      out.push({
        id: `${detail.runId || 'run'}:legacy:file:${idx}`,
        kind: 'file',
        path: ev.path || ev.summary || '',
        displayPath: ev.summary || ev.path || '',
        status: ev.status || 'M',
      });
    } else {
      out.push({
        id: `${detail.runId || 'run'}:legacy:exec:${idx}`,
        kind: 'exec',
        summary: ev.summary || '',
        command: ev.summary || '',
        status: detail.status === 'running' ? ev.status || 'running' : ev.status === 'running' ? 'unknown' : ev.status || 'ok',
        duration: ev.duration || '',
        output: '',
      });
    }
  });
  return out;
}

export function buildStreamBlocks(detail, dict) {
  const isLive = detail.status === 'running';
  const rawItems =
    Array.isArray(detail.stream) && detail.stream.length > 0
      ? detail.stream
      : detail.truncatedReason === 'superseded'
        ? []
        : synthesizeLegacyStream(detail);

  const blocks = [];
  let pendingActions = [];

  const flushActions = () => {
    if (!pendingActions.length) return;
    const items = pendingActions;
    pendingActions = [];
    blocks.push({
      kind: 'action-group',
      key: `grp:${items[0].id}`,
      memberKeys: items.map((it) => it.id),
      items,
      summary: summarizeActionGroup(items, dict),
    });
  };

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    if (item.kind === 'exec' || item.kind === 'file' || item.kind === 'tool') {
      pendingActions.push(item);
      continue;
    }
    flushActions();
    if (item.kind === 'prompt' || item.kind === 'message' || item.kind === 'thinking' || item.kind === 'gap') {
      blocks.push({ kind: item.kind, key: item.id, item });
    }
  }
  flushActions();

  const reportText = normalizeCompareText(detail.report);
  if (!isLive && reportText) {
    let lastMsgIdx = -1;
    for (let i = blocks.length - 1; i >= 0; i -= 1) {
      if (blocks[i].kind === 'message') {
        lastMsgIdx = i;
        break;
      }
    }
    let matchedLastMsg = false;
    if (lastMsgIdx >= 0) {
      const lastItem = blocks[lastMsgIdx].item;
      const lastText = normalizeCompareText(lastItem.text);
      if (lastText === reportText) {
        matchedLastMsg = true;
      } else if (lastItem.truncated && lastText.length > 24) {
        const prefix = lastText.replace(/…$/, '').trim();
        if (prefix.length > 24 && reportText.startsWith(prefix)) matchedLastMsg = true;
      }
    }
    if (matchedLastMsg) {
      blocks[lastMsgIdx] = {
        kind: 'final-report',
        key: blocks[lastMsgIdx].key,
        text: detail.report,
        isMerged: true,
      };
    } else {
      blocks.push({
        kind: 'final-report',
        key: `${detail.runId || 'run'}:final-report`,
        text: detail.report,
        isMerged: false,
      });
    }
  }

  return {
    blocks,
    itemIds: rawItems.map((it) => it.id),
    actionGroups: blocks.filter((b) => b.kind === 'action-group'),
  };
}

function quickSig(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

function renderActionRow(item, { streamState, dict, escapeHtml, icon }) {
  if (item.kind === 'file') {
    const label = item.displayPath || item.path || '';
    const hasDiff = Boolean(item.diff && item.diff.trim());
    const expanded = hasDiff && isStreamExpanded(streamState, item.id, false);
    const html = `
      <div class="ms-row ms-row-file ${expanded ? 'is-open' : ''}">
        <div class="ms-row-head">
          <button type="button" class="ms-row-main ${hasDiff ? 'is-expandable' : ''}" ${hasDiff ? `data-ms-toggle="${escapeHtml(item.id)}" data-ms-open="${expanded ? '1' : '0'}" aria-expanded="${expanded}"` : `data-open-file="${escapeHtml(item.path)}"`}>
            <span class="ms-file-flag">${escapeHtml(item.status || 'M')}</span>
            <span class="ms-row-summary ellipsis" title="${escapeHtml(item.path)}">${escapeHtml(label)}</span>
          </button>
          <div class="ms-row-right">
            ${hasDiff ? `<button type="button" class="ms-inline-act" data-open-file="${escapeHtml(item.path)}">${escapeHtml(dict.streamOpenFile)}</button>` : ''}
            ${hasDiff ? `<span class="ms-chev ${expanded ? 'is-open' : ''}">${icon('down', 13)}</span>` : ''}
          </div>
        </div>
        ${
          expanded && hasDiff
            ? `<div class="ms-drawer">
                <pre class="ms-pre ms-diff">${escapeHtml(item.diff)}</pre>
                ${item.diffTruncated ? `<div class="ms-drawer-foot">${escapeHtml(dict.streamDiffTruncated)}</div>` : ''}
              </div>`
            : ''
        }
      </div>
    `;
    return { key: item.id, sig: quickSig(html), html };
  }

  const meta = formatStatusMeta(item, dict);
  const cmdText = item.kind === 'tool' ? item.summary || item.name || '' : item.command || item.summary || '';
  const hasDetail = Boolean(
    (item.command && item.command !== item.summary) ||
      (item.output && item.output.trim()) ||
      item.unattributed ||
      item.commandTruncated,
  );
  const expanded = hasDetail && isStreamExpanded(streamState, item.id, false);
  const summaryText =
    item.kind === 'tool'
      ? `${item.name ? `${item.name} · ` : ''}${item.summary || ''}`
      : item.unattributed
        ? dict.streamUnattributed
        : item.summary || cmdText;
  const canCopyCmd = Boolean(cmdText && !item.unattributed && !item.commandTruncated);
  const footNotes = [
    item.commandTruncated ? dict.streamCommandTruncated : '',
    item.outputTruncated ? dict.streamOutputTruncated : '',
  ].filter(Boolean);

  const html = `
    <div class="ms-row ms-row-exec ${expanded ? 'is-open' : ''} ${meta.cls === 'run' ? 'is-running' : ''}">
      <div class="ms-row-head">
        <button type="button" class="ms-row-main ${hasDetail ? 'is-expandable' : ''}" ${hasDetail ? `data-ms-toggle="${escapeHtml(item.id)}" data-ms-open="${expanded ? '1' : '0'}" aria-expanded="${expanded}"` : 'disabled'}>
          <span class="ms-dot ${meta.cls}" aria-hidden="true"></span>
          <span class="ms-row-summary ms-mono ellipsis" title="${escapeHtml(summaryText)}">${escapeHtml(summaryText)}</span>
        </button>
        <div class="ms-row-right">
          ${meta.label ? `<span class="ms-row-meta ${meta.cls}">${escapeHtml(meta.label)}</span>` : ''}
          ${hasDetail ? `<span class="ms-chev ${expanded ? 'is-open' : ''}">${icon('down', 13)}</span>` : ''}
        </div>
      </div>
      ${
        expanded && hasDetail
          ? `<div class="ms-drawer">
              ${
                cmdText && !item.unattributed
                  ? `<div class="ms-cmd-bar">
                      <pre class="ms-pre ms-cmd">${escapeHtml(cmdText)}</pre>
                      ${canCopyCmd ? `<button type="button" class="ms-copy-btn" data-ms-copy-id="${escapeHtml(item.id)}" title="${escapeHtml(dict.streamCopyCmd)}">${icon('copy', 12)}<span>${escapeHtml(dict.streamCopyCmd)}</span></button>` : ''}
                    </div>`
                  : ''
              }
              ${
                item.output && item.output.trim()
                  ? `<pre class="ms-pre ms-out">${escapeHtml(item.output)}</pre>`
                  : ''
              }
              ${footNotes.length ? `<div class="ms-drawer-foot">${escapeHtml(footNotes.join(' · '))}</div>` : ''}
            </div>`
          : ''
      }
    </div>
  `;
  return { key: item.id, sig: quickSig(html), html };
}

function buildBlockRenderSpec(block, idx, totalBlocks, ctx) {
  const { detail, streamState, dict, escapeHtml, renderSimpleMarkdown, icon } = ctx;
  const isLive = detail.status === 'running';
  const isLast = idx === totalBlocks - 1;

  if (block.kind === 'prompt') {
    const text = String(block.item.text || '').trim();
    const collapsible = text.length > 140 || text.includes('\n');
    const expanded = collapsible && isStreamExpanded(streamState, block.key, false);
    const metaLabel =
      block.item.source === 'preview'
        ? dict.streamPromptPreview
        : block.item.truncated
          ? dict.streamPromptTruncated
          : '';
    const html = `
      <div class="ms-prompt ${expanded ? 'is-open' : ''}">
        <div class="ms-prompt-head">
          <span class="ms-prompt-label">${escapeHtml(dict.streamPromptLabel)}</span>
          ${metaLabel ? `<span class="ms-prompt-meta">${escapeHtml(metaLabel)}</span>` : ''}
        </div>
        <div class="ms-prompt-body ${collapsible && !expanded ? 'is-clamped' : ''}">${escapeHtml(text)}</div>
        ${
          collapsible
            ? `<button type="button" class="ms-text-btn" data-ms-toggle="${escapeHtml(block.key)}" data-ms-open="${expanded ? '1' : '0'}" aria-expanded="${expanded}">
                <span>${escapeHtml(expanded ? dict.streamShowLess : dict.streamShowMore)}</span>
                ${icon('down', 13)}
              </button>`
            : ''
        }
      </div>
    `;
    return { key: block.key, kind: 'prompt', sig: quickSig(html), html };
  }

  if (block.kind === 'gap') {
    const g = block.item;
    let label = dict.streamGapBudget;
    if (g.reason === 'log_window') {
      label = dict.streamGapWindow(Math.max(1, Math.round((g.omittedBytes || 0) / 1024)));
    } else if (g.reason === 'item_limit' && g.omittedCount) {
      label = dict.streamGapItems(g.omittedCount);
    }
    const html = `<div class="ms-gap"><span>${escapeHtml(label)}</span></div>`;
    return { key: block.key, kind: 'gap', sig: quickSig(html), html };
  }

  if (block.kind === 'thinking') {
    const text = String(block.item.text || '').trim();
    const expanded = isStreamExpanded(streamState, block.key, false);
    const html = `
      <div class="ms-thinking ${expanded ? 'is-open' : ''}">
        <button type="button" class="ms-group-toggle ms-thinking-toggle" data-ms-toggle="${escapeHtml(block.key)}" data-ms-open="${expanded ? '1' : '0'}" aria-expanded="${expanded}">
          <span class="ms-chev ${expanded ? 'is-open' : ''}">${icon('down', 13)}</span>
          <span>${escapeHtml(dict.streamThinking)}</span>
        </button>
        ${expanded ? `<div class="ms-thinking-body">${escapeHtml(text)}</div>` : ''}
      </div>
    `;
    return { key: block.key, kind: 'thinking', sig: quickSig(html), html };
  }

  if (block.kind === 'message') {
    const text = String(block.item.text || '').trim();
    const truncNote = block.item.truncated ? `<p class="ms-trunc-note">${escapeHtml(dict.streamTruncatedNote)}</p>` : '';
    const html = `
      <div class="ms-message">
        <div class="ms-prose">${renderSimpleMarkdown(text)}</div>
        ${truncNote}
      </div>
    `;
    return { key: block.key, kind: 'message', sig: quickSig(html), html };
  }

  if (block.kind === 'final-report') {
    const text = String(block.text || '').trim();
    const html = `
      <div class="ms-final" data-final-reply="true">
        <div class="ms-final-rule"><span>${escapeHtml(dict.streamFinalReply)}</span></div>
        <div class="ms-prose">${renderSimpleMarkdown(text)}</div>
      </div>
    `;
    return { key: block.key, kind: 'final-report', sig: quickSig(html), html };
  }

  if (block.kind === 'action-group') {
    const defaultExpanded = (isLive && isLast) || (!isLive && isLast && block.summary.hasError);
    const expanded = isStreamExpanded(streamState, block.key, defaultExpanded);
    const rows = expanded
      ? block.items.map((it) => renderActionRow(it, { streamState, dict, escapeHtml, icon }))
      : [];
    const headHtml = `
      <span class="ms-chev ${expanded ? 'is-open' : ''}">${icon('down', 13)}</span>
      ${block.summary.hasRunning ? '<span class="ms-dot run" aria-hidden="true"></span>' : ''}
      <span class="ms-group-title">${escapeHtml(block.summary.title)}</span>
    `;
    return {
      key: block.key,
      kind: 'action-group',
      expanded,
      headHtml,
      headSig: quickSig(`${block.key}|${expanded}|${headHtml}`),
      hasError: block.summary.hasError,
      summary: block.summary,
      rows,
    };
  }

  return null;
}

function patchActionGroupEl(sectionEl, spec) {
  sectionEl.className = `ms-block ms-block-action-group ${spec.expanded ? 'is-open' : ''} ${spec.summary.hasRunning ? 'is-running' : ''} ${spec.summary.hasError ? 'has-error' : ''}`;
  if (spec.hasError) sectionEl.setAttribute('data-has-error', 'true');
  else sectionEl.removeAttribute('data-has-error');

  let toggleBtn = sectionEl.querySelector(':scope > .ms-group-toggle');
  if (!toggleBtn) {
    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'ms-group-toggle';
    sectionEl.prepend(toggleBtn);
  }
  if (toggleBtn.dataset.headSig !== spec.headSig) {
    toggleBtn.dataset.headSig = spec.headSig;
    toggleBtn.setAttribute('data-ms-toggle', spec.key);
    toggleBtn.setAttribute('data-ms-open', spec.expanded ? '1' : '0');
    toggleBtn.setAttribute('aria-expanded', String(spec.expanded));
    toggleBtn.innerHTML = spec.headHtml;
  }

  let listEl = sectionEl.querySelector(':scope > .ms-group-list');
  if (!spec.expanded) {
    if (listEl) listEl.remove();
    return;
  }
  if (!listEl) {
    listEl = document.createElement('div');
    listEl.className = 'ms-group-list';
    sectionEl.appendChild(listEl);
  }

  const existingRows = new Map();
  for (const child of Array.from(listEl.children)) {
    const k = child.getAttribute('data-ms-row');
    if (k) existingRows.set(k, child);
  }
  const wantedKeys = new Set(spec.rows.map((r) => r.key));
  for (const [k, node] of existingRows) {
    if (!wantedKeys.has(k)) node.remove();
  }
  let cursor = listEl.firstElementChild;
  for (const row of spec.rows) {
    let el = existingRows.get(row.key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'ms-row-wrap';
      el.setAttribute('data-ms-row', row.key);
      el.dataset.rowSig = row.sig;
      el.innerHTML = row.html;
      listEl.insertBefore(el, cursor);
    } else {
      if (el.dataset.rowSig !== row.sig) {
        el.dataset.rowSig = row.sig;
        el.innerHTML = row.html;
      }
      if (el !== cursor) listEl.insertBefore(el, cursor);
      else cursor = cursor.nextElementSibling;
    }
  }
}

export function patchMessageStream(rootEl, detail, ctx) {
  const { streamState, dict, escapeHtml } = ctx;
  const { blocks, itemIds, actionGroups } = buildStreamBlocks(detail, dict);
  reconcileGroupExpandKeys(streamState, actionGroups);

  const cmdLookup = new Map();
  for (const g of actionGroups) {
    for (const it of g.items) {
      if (it.kind === 'exec' && it.command && !it.commandTruncated && !it.unattributed) {
        cmdLookup.set(it.id, it.command);
      } else if (it.kind === 'tool' && it.summary) {
        cmdLookup.set(it.id, it.summary);
      }
    }
  }
  rootEl._msCmdLookup = cmdLookup;

  const isLive = detail.status === 'running';
  if (!blocks.length) {
    const emptyMsg =
      detail.truncatedReason === 'superseded'
        ? dict.streamSuperseded
        : isLive
          ? dict.streamWorking
          : dict.noEvents;
    const emptySig = quickSig(`empty|${isLive ? 1 : 0}|${emptyMsg}`);
    if (rootEl.dataset.emptySig !== emptySig) {
      rootEl.dataset.emptySig = emptySig;
      rootEl.innerHTML = isLive
        ? `<div class="ms-live-foot"><span class="ms-dot run" aria-hidden="true"></span><span>${escapeHtml(emptyMsg)}</span></div>`
        : `<p class="blank">${escapeHtml(emptyMsg)}</p>`;
    }
    return { blocks, itemIds };
  }
  delete rootEl.dataset.emptySig;

  let listContainer = rootEl.querySelector(':scope > .ms-list');
  if (!listContainer) {
    rootEl.innerHTML = '<div class="ms-list"></div>';
    listContainer = rootEl.firstElementChild;
  }

  const specs = blocks.map((b, i) => buildBlockRenderSpec(b, i, blocks.length, ctx)).filter(Boolean);
  const existing = new Map();
  for (const child of Array.from(listContainer.children)) {
    const k = child.getAttribute('data-stream-block');
    if (k) existing.set(k, child);
  }
  const wanted = new Set(specs.map((s) => s.key));
  for (const [k, node] of existing) {
    if (!wanted.has(k)) node.remove();
  }

  let cursor = listContainer.firstElementChild;
  for (const spec of specs) {
    let el = existing.get(spec.key);
    if (!el) {
      el = document.createElement('section');
      el.setAttribute('data-stream-block', spec.key);
      if (spec.kind === 'action-group') {
        patchActionGroupEl(el, spec);
      } else {
        el.className = `ms-block ms-block-${spec.kind}`;
        el.dataset.blockSig = spec.sig;
        el.innerHTML = spec.html;
      }
      listContainer.insertBefore(el, cursor);
    } else {
      if (spec.kind === 'action-group') {
        delete el.dataset.blockSig;
        patchActionGroupEl(el, spec);
      } else if (el.dataset.blockSig !== spec.sig) {
        el.className = `ms-block ms-block-${spec.kind}`;
        el.dataset.blockSig = spec.sig;
        el.innerHTML = spec.html;
      }
      if (el !== cursor) listContainer.insertBefore(el, cursor);
      else cursor = cursor.nextElementSibling;
    }
  }

  let liveFoot = rootEl.querySelector(':scope > .ms-live-foot');
  if (isLive) {
    if (!liveFoot) {
      liveFoot = document.createElement('div');
      liveFoot.className = 'ms-live-foot';
      rootEl.appendChild(liveFoot);
    }
    const footText = dict.streamWorking;
    if (liveFoot.dataset.footText !== footText) {
      liveFoot.dataset.footText = footText;
      liveFoot.innerHTML = `<span class="ms-dot run" aria-hidden="true"></span><span>${escapeHtml(footText)}</span>`;
    }
  } else if (liveFoot) {
    liveFoot.remove();
  }

  return { blocks, itemIds };
}

export function updateJumpPill(rootEl, streamState, dict, { isLive, isAtBottom = false, escapeHtml, icon }) {
  if (!rootEl) return;
  const show = !isAtBottom && streamState.scrollMode === 'reading' && (isLive || streamState.unreadCount > 0);
  let pill = rootEl.querySelector(':scope > .ms-jump-wrap');
  if (!show) {
    if (pill) pill.remove();
    return;
  }
  const label = dict.streamJumpLatest(streamState.unreadCount);
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'ms-jump-wrap';
    rootEl.appendChild(pill);
  }
  if (pill.dataset.jumpLabel !== label) {
    pill.dataset.jumpLabel = label;
    pill.innerHTML = `<button type="button" class="ms-jump-btn" id="btn-ms-jump">${icon('down', 13)}<span>${escapeHtml(label)}</span></button>`;
  }
}

/**
 * Determine whether a run has substantive stream content worth landing on.
 * A finished run with ONLY a synthetic preview prompt (no messages/actions/report)
 * falls back to Raw Log so failure diagnostics surface immediately.
 */
export function hasStreamContent(detail) {
  if (!detail) return false;
  if (detail.truncatedReason === 'superseded') return false;
  const stream = Array.isArray(detail.stream) ? detail.stream : [];
  if (stream.length > 0) {
    const hasSubstantive = stream.some((it) => it.kind !== 'prompt' || it.source !== 'preview');
    if (hasSubstantive) return true;
    if (detail.status === 'running') return true;
    return Boolean(detail.report) || !(detail.tailLines && detail.tailLines.length > 0);
  }
  return Boolean(detail.events?.length || detail.report);
}
