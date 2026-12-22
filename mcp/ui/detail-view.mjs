/**
 * Detail view lifecycle controller extracted from app.mjs.
 * Owns default tab/anchor selection, persistent 3-slot detail chrome/pane mounting,
 * stream poll/finish scroll coordination, and stream interaction clicks.
 */

import {
  patchMessageStream,
  updateJumpPill,
  hasStreamContent,
} from './message-stream.mjs';
import {
  toggleStreamExpanded,
  isNearStreamBottom,
  captureReadingAnchor,
  restoreReadingAnchor,
  scrollStreamToBottom,
  scrollStreamToElement,
  noteStreamProgress,
} from './message-stream-state.mjs';

import { resolveQuotaBannerTarget } from './role-prefs.mjs';

export function buildQuotaBannerHtml(detail, { roleData, roleSaving, dict, escapeHtml }) {
  if (detail?.status !== 'failed' || detail?.failureReason !== 'quota') return '';
  const target = resolveQuotaBannerTarget(detail, roleData, dict);
  let actionHtml = '';
  if (target?.canSwitchSolo) {
    const btnLabel = target.mode === 'project'
      ? dict.quotaSwitchProjectSoloBtn(target.label)
      : dict.quotaSwitchGlobalSoloBtn;
    actionHtml = `<button type="button" class="quota-banner-btn" id="btn-quota-switch-solo" data-quota-solo-scope="${escapeHtml(target.scope)}" ${roleSaving ? 'disabled' : ''}>${escapeHtml(btnLabel)}</button>`;
  } else if (target?.chooseScope) {
    actionHtml = `<button type="button" class="quota-banner-btn" id="btn-role-menu" ${roleSaving ? 'disabled' : ''}>${escapeHtml(dict.quotaChooseScopeBtn)}</button>`;
  } else if (target?.alreadySolo) {
    const hint = target.mode === 'project'
      ? dict.quotaAlreadySoloProjectHint(target.label)
      : dict.quotaAlreadySoloGlobalHint;
    actionHtml = `<span class="quota-banner-state">${escapeHtml(hint)}</span>`;
  }
  return `<div class="quota-banner" role="alert">
        <span class="quota-banner-text">${escapeHtml(dict.quotaBannerText)}</span>
        ${actionHtml}
      </div>`;
}

export function resolveDetailLanding(detail, preferredTab) {
  if (preferredTab) {
    return {
      tab: preferredTab,
      anchor: preferredTab === 'activity' && detail?.status === 'running' ? 'bottom' : 'none',
      scrollMode: preferredTab === 'activity' && detail?.status === 'running' ? 'following' : 'initial',
    };
  }
  if (!detail) return { tab: 'activity', anchor: 'none', scrollMode: 'initial' };
  if (detail.status === 'running') {
    return { tab: 'activity', anchor: 'bottom', scrollMode: 'following' };
  }
  if (hasStreamContent(detail)) {
    return {
      tab: 'activity',
      anchor: detail.status === 'ok' ? 'final-reply' : 'latest-error',
      scrollMode: 'initial',
    };
  }
  if (detail.report) return { tab: 'report', anchor: 'none', scrollMode: 'initial' };
  if (detail.tailLines?.length) return { tab: 'log', anchor: 'none', scrollMode: 'initial' };
  return { tab: 'activity', anchor: 'none', scrollMode: 'initial' };
}

export function renderDetailView({
  state,
  dict,
  fromPoll,
  setHtmlIfChanged,
  getBoardScrollEl,
  hasActiveTextSelection,
  getRoleMeta,
  stageMeta,
  formatTokens,
  formatDuration,
  liveDurationMs,
  statusLabel,
  localizedActivity,
  escapeHtml,
  renderSimpleMarkdown,
  icon,
  waveHtml,
  roleData,
  roleSaving,
}) {
  const rail = document.getElementById('rail');
  const feed = document.getElementById('feed');
  if (!rail || !feed) return;

  const detail = state.selectedDetail;
  const fallback = (state.snapshot.runs || []).find((r) => r.runId === state.selectedRunId);
  const run = detail || fallback;

  const ctxName = run?.groupTitle || run?.projectName || '';
  const ctxIcon = run?.groupKind === 'conversation' || run?.conversationTitle ? 'chat' : 'folder';
  setHtmlIfChanged(
    rail,
    'rail',
    `<button type="button" class="return" id="btn-back">${icon('left', 15)}<span>${escapeHtml(dict.backRuns)}</span></button>${ctxName ? `<span class="detail-context-chip" title="${escapeHtml(ctxName)}">${icon(ctxIcon, 13)}<span class="ellipsis">${escapeHtml(ctxName)}</span></span>` : ''}`,
  );

  if (!detail) {
    setHtmlIfChanged(
      feed,
      'feed',
      `
      <div class="detail">
        <span class="skel-bar" style="width:120px;height:14px;"></span>
        <span class="skel-bar" style="width:76%;height:26px;margin-top:12px;"></span>
        <span class="skel-bar" style="width:100%;height:78px;margin-top:20px;border-radius:20px;"></span>
        <span class="skel-bar" style="width:100%;height:140px;margin-top:18px;border-radius:16px;"></span>
      </div>
    `,
    );
    return;
  }

  const prevBox = state.detailTab !== 'activity' ? feed.querySelector('[data-scroll-box="output"]') : null;
  const savedOutTop = prevBox ? prevBox.scrollTop : 0;
  const savedOutAtBottom = prevBox
    ? prevBox.scrollHeight - prevBox.scrollTop - prevBox.clientHeight <= 24
    : false;

  const isLive = detail.status === 'running';
  const roleText = detail.role ? getRoleMeta(detail.role, dict).name : dict.defaultVal;
  const tokStr = formatTokens(detail.tokensUsed) || '—';
  const durStr = formatDuration(liveDurationMs(detail));
  const files = detail.editedFiles || [];
  const streamCount =
    Array.isArray(detail.stream) && detail.stream.length > 0
      ? detail.stream.length
      : (detail.events || []).length;
  const statusGlyph = isLive
    ? waveHtml
    : icon(detail.status === 'ok' ? 'check' : detail.status === 'interrupted' ? 'pause' : 'alert', 16, 2.2);

  const specRows = [
    ...(detail.projectPath && detail.projectPath !== detail.cwd
      ? [[dict.metaProject, detail.projectPath]]
      : []),
    [dict.metaWorkdir, detail.cwd || '—'],
    [dict.metaModeSandbox, `${detail.mode || 'exec'} · ${detail.sandbox || dict.defaultVal}`],
    [dict.metaStage, detail.stage ? stageMeta(detail.stage, dict).name : dict.defaultVal],
    [dict.metaRole, detail.role ? `${roleText} (${detail.role})` : roleText],
    [dict.metaRunId, detail.runId || '—'],
    [dict.metaExitCode, detail.exitCode ?? '—'],
  ];

  const tabs = [
    ['activity', dict.tabActivity, streamCount],
    ['files', dict.tabFiles, files.length],
    ['report', dict.tabReport, null],
    ['log', dict.tabLog, null],
  ];

  const canAttach = Boolean(state.hostCapabilities?.updateModelContext);
  const quotaBannerHtml = buildQuotaBannerHtml(detail, { roleData, roleSaving, dict, escapeHtml });
  const copyLabel =
    state.detailTab === 'report' && detail.report
      ? dict.copyReport
      : state.detailTab === 'log'
        ? dict.copyLog
        : dict.copySummary;

  const existingShell = feed.querySelector(':scope > article.detail[data-detail-shell]');
  if (!existingShell || existingShell.getAttribute('data-detail-shell') !== detail.runId) {
    state.lastHtml.feed = null;
    state.lastHtml.detailChrome = null;
    state.lastHtml.detailPane = null;
    state.lastHtml.detailFoot = null;
    feed.innerHTML = `<article class="detail" data-detail-shell="${escapeHtml(detail.runId)}"><div id="detail-chrome"></div><div id="pane"></div><div id="detail-foot"></div></article>`;
  }

  const chromeEl = document.getElementById('detail-chrome');
  const paneEl = document.getElementById('pane');
  const footEl = document.getElementById('detail-foot');

  setHtmlIfChanged(
    chromeEl,
    'detailChrome',
    `
      <div class="flex detail-status ${escapeHtml(detail.status)}">
        ${statusGlyph}
        <span>${escapeHtml(statusLabel(detail.status, dict))}</span>
        ${detail.projectName ? `<span class="mute">· ${escapeHtml(detail.projectName)}</span>` : ''}
      </div>
      <h2>${escapeHtml(detail.title)}</h2>
      <div class="modelinfo between">
        <span class="desktop-only ellipsis">${escapeHtml(localizedActivity(detail, dict))}</span>
        <span class="mobile-only ellipsis">${escapeHtml(detail.model || dict.defaultVal)}${detail.effort ? ` · ${escapeHtml(detail.effort)}` : ''}</span>
        <button type="button" class="link" id="btn-toggle-meta" aria-expanded="${state.metaOpen}">
          <span>${escapeHtml(dict.detailsToggle)}</span>
          ${icon('down', 14)}
        </button>
      </div>
      <div class="specs" ${state.metaOpen ? '' : 'hidden'}>
        ${specRows
          .map(
            ([label, val]) =>
              `<div><span class="mute">${escapeHtml(label)}</span><span>${escapeHtml(val)}</span></div>`,
          )
          .join('')}
      </div>
      ${quotaBannerHtml}
      <div class="metrics mobile-only">
        <div><span>${escapeHtml(dict.metricElapsed)}</span><b data-live-dur="${escapeHtml(detail.runId)}">${escapeHtml(durStr)}</b></div>
        <div><span>${escapeHtml(dict.metricTokens)}</span><b>${escapeHtml(tokStr)}</b></div>
        <div><span>${escapeHtml(dict.metricCmds)}</span><b>${detail.commandCount || 0}</b></div>
        <div><span>${escapeHtml(dict.metricFiles)}</span><b>${files.length}</b></div>
      </div>
      <div class="metrics desktop-only">
        <div><span>${escapeHtml(dict.metricMode)}</span><b>${escapeHtml(detail.mode || 'exec')}</b></div>
        <div><span>${escapeHtml(dict.metricRole)}</span><b>${escapeHtml(roleText)}</b></div>
        <div><span>${escapeHtml(dict.metricTokens)}</span><b>${escapeHtml(tokStr)}</b></div>
      </div>
      <div id="tabs" role="tablist">
        ${tabs
          .map(
            ([key, label, count]) => `<button type="button" role="tab" data-detail-tab="${key}" class="${state.detailTab === key ? 'current' : ''}" aria-selected="${state.detailTab === key}">
              <span class="tab-label" data-label="${escapeHtml(label)}">${escapeHtml(label)}</span>${count !== null && count > 0 ? `<small>${count}</small>` : ''}
            </button>`,
          )
          .join('')}
        <button type="button" class="tab-copy" id="btn-copy-detail" title="${escapeHtml(copyLabel)}" aria-label="${escapeHtml(copyLabel)}">
          ${icon('copy', 13.5)}<span>${escapeHtml(copyLabel)}</span>
        </button>
      </div>
    `,
  );

  setHtmlIfChanged(
    footEl,
    'detailFoot',
    isLive || canAttach
      ? `<div class="bottom-line between mobile-only">
        ${
          isLive
            ? `<button type="button" class="circle" data-stop-run="${escapeHtml(detail.runId)}" data-stop-title="${escapeHtml(detail.title)}" title="${escapeHtml(dict.stopRun)}" aria-label="${escapeHtml(dict.stopRun)}">${icon('stop', 16)}</button>`
            : ''
        }
        ${
          canAttach
            ? `<button type="button" class="soft" id="btn-attach-detail">${icon('attach', 15)}<span>${escapeHtml(dict.attach)}</span></button>`
            : ''
        }
      </div>`
      : '',
  );

  if (state.detailTab === 'activity') {
    state.lastHtml.detailPane = null;
    let streamRoot = paneEl?.querySelector(':scope > #stream-root');
    if (!streamRoot && paneEl) {
      paneEl.innerHTML = '<div id="stream-root" class="ms-root"></div>';
      streamRoot = paneEl.firstElementChild;
    }
    if (streamRoot) {
      const scrollEl = getBoardScrollEl();
      const ss = state.streamState;
      const wasLive = ss.lastStatus === 'running';
      const readingAnchor =
        fromPoll && ss.scrollMode === 'reading' ? captureReadingAnchor(streamRoot, scrollEl) : null;

      const { itemIds } = patchMessageStream(streamRoot, detail, {
        detail,
        streamState: ss,
        dict,
        escapeHtml,
        renderSimpleMarkdown,
        icon,
      });

      const hasSel = hasActiveTextSelection();
      noteStreamProgress(ss, itemIds, { isLive, hasSelection: hasSel });

      if (ss.pendingAnchor !== 'none') {
        const anchor = ss.pendingAnchor;
        ss.pendingAnchor = 'none';
        if (anchor === 'bottom') {
          scrollStreamToBottom(ss, scrollEl);
        } else if (anchor === 'final-reply') {
          const msgs = streamRoot.querySelectorAll('.ms-block-message');
          const target =
            streamRoot.querySelector('[data-final-reply="true"]') ||
            msgs[msgs.length - 1];
          if (target) {
            scrollStreamToElement(ss, scrollEl, target, 14);
            ss.scrollMode = 'reading';
          }
        } else if (anchor === 'latest-error') {
          const errs = streamRoot.querySelectorAll('[data-has-error="true"]');
          const target = errs[errs.length - 1] || streamRoot.querySelector('[data-final-reply="true"]');
          if (target) {
            scrollStreamToElement(ss, scrollEl, target, 14);
            ss.scrollMode = 'reading';
          }
        }
      } else if (fromPoll) {
        // Keep following smoothly both while live and on the final poll when the run finishes.
        if (ss.scrollMode === 'following' && !hasSel && (isLive || wasLive)) {
          const finalEl = !isLive ? streamRoot.querySelector('[data-final-reply="true"]') : null;
          if (finalEl) {
            scrollStreamToElement(ss, scrollEl, finalEl, 14);
            ss.scrollMode = isNearStreamBottom(scrollEl, 64) ? 'following' : 'reading';
          } else {
            scrollStreamToBottom(ss, scrollEl);
          }
        } else if (readingAnchor) {
          restoreReadingAnchor(ss, streamRoot, scrollEl, readingAnchor);
        }
      }

      ss.lastStatus = detail.status || '';
      updateJumpPill(streamRoot, ss, dict, {
        isLive,
        isAtBottom: isNearStreamBottom(scrollEl, 64),
        escapeHtml,
        icon,
      });
    }
    return;
  }

  let paneHtml = '';
  if (state.detailTab === 'files') {
    paneHtml =
      files.length === 0
        ? `<p class="blank">${escapeHtml(dict.noFiles)}</p>`
        : files
            .map(
              (f) => `<button type="button" class="file-item" data-open-file="${escapeHtml(f.path)}" title="${escapeHtml(f.path)}">
              <span class="file-flag">${escapeHtml(f.status || 'M')}</span>
              <span class="ellipsis">${escapeHtml(f.path)}</span>
              <small>${escapeHtml(f.status || dict.fileModified)}</small>
            </button>`,
            )
            .join('');
  } else if (state.detailTab === 'report') {
    paneHtml = detail.report
      ? `<div class="report" data-scroll-box="output">${renderSimpleMarkdown(detail.report)}</div>`
      : `<p class="blank">${escapeHtml(isLive ? dict.waitingReport : dict.noReport)}</p>`;
  } else {
    const tail = (detail.tailLines || []).join('\n');
    paneHtml = tail
      ? `<pre data-scroll-box="output">${escapeHtml(tail)}</pre>`
      : `<p class="blank">${escapeHtml(dict.noLog)}</p>`;
  }
  setHtmlIfChanged(paneEl, 'detailPane', paneHtml);
  const nextBox = paneEl?.querySelector('[data-scroll-box="output"]');
  if (nextBox) {
    const autoBottom = fromPoll && state.detailTab === 'log' && isLive && savedOutAtBottom;
    nextBox.scrollTop = autoBottom ? nextBox.scrollHeight : savedOutTop;
  }
}

export function handleStreamClick(btn, { state, dict, getBoardScrollEl, render, showToast, escapeHtml, icon }) {
  if (btn.id === 'btn-ms-jump') {
    scrollStreamToBottom(state.streamState, getBoardScrollEl());
    const root = document.getElementById('stream-root');
    if (root) {
      updateJumpPill(root, state.streamState, dict, {
        isLive: state.selectedDetail?.status === 'running',
        isAtBottom: true,
        escapeHtml,
        icon,
      });
    }
    return true;
  }
  if (btn.hasAttribute('data-ms-toggle')) {
    const key = btn.getAttribute('data-ms-toggle');
    const isOpen = btn.getAttribute('data-ms-open') === '1';
    if (key) {
      const nextOpen = toggleStreamExpanded(state.streamState, key, isOpen);
      if (nextOpen && !isNearStreamBottom(getBoardScrollEl(), 64)) {
        state.streamState.scrollMode = 'reading';
      }
      render({ force: true });
    }
    return true;
  }
  if (btn.hasAttribute('data-ms-copy-id')) {
    const copyId = btn.getAttribute('data-ms-copy-id');
    const root = document.getElementById('stream-root');
    const cmdText = copyId && root?._msCmdLookup?.get(copyId);
    if (cmdText) {
      navigator.clipboard
        ?.writeText(cmdText)
        .then(() => showToast(dict.toastCopied))
        .catch(() => showToast(dict.toastCopyUnavailable));
    }
    return true;
  }
  return false;
}
