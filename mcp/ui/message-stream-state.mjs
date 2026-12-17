/**
 * Stateful interaction controller for the Codex Desktop-style message stream.
 * Keeps three-state expand intents (auto / expanded / collapsed), eviction-safe
 * group identity tracking, ID-based unread counts, and scroll mode isolated from app.mjs.
 */

const MAX_SEEN_IDS = 600;

export function createStreamState() {
  return {
    runId: null,
    expandModes: new Map(), // key -> 'expanded' | 'collapsed'
    groupMembers: new Map(), // memberId -> groupKey (for eviction inheritance)
    seenIds: new Set(), // seen atomic stream item IDs (works even at 200-item cap)
    scrollMode: 'initial', // 'initial' | 'following' | 'reading'
    pendingAnchor: 'none', // 'none' | 'bottom' | 'final-reply' | 'latest-error'
    unreadCount: 0,
    lastStatus: '',
    programmaticScrollUntil: 0,
  };
}

export function resetStreamState(ss, runId, { initialAnchor = 'none', status = '' } = {}) {
  ss.runId = runId || null;
  ss.expandModes.clear();
  ss.groupMembers.clear();
  ss.seenIds.clear();
  ss.scrollMode = initialAnchor === 'bottom' ? 'following' : 'initial';
  ss.pendingAnchor = initialAnchor;
  ss.unreadCount = 0;
  ss.lastStatus = status;
  ss.programmaticScrollUntil = 0;
}

/**
 * Three-state expand resolution:
 * - explicit 'expanded' or 'collapsed' always wins over automatic defaults
 * - absent key falls back to `defaultExpanded`
 */
export function isStreamExpanded(ss, key, defaultExpanded = false) {
  const explicit = ss.expandModes.get(key);
  if (explicit === 'expanded') return true;
  if (explicit === 'collapsed') return false;
  return Boolean(defaultExpanded);
}

export function toggleStreamExpanded(ss, key, currentExpanded) {
  ss.expandModes.set(key, currentExpanded ? 'collapsed' : 'expanded');
  return !currentExpanded;
}

/**
 * Carry over user expand intent when an action group's leading item is evicted
 * by budget trimming: any surviving member previously recorded under the old
 * group key migrates that expand mode to the new leading key.
 */
export function reconcileGroupExpandKeys(ss, groups) {
  if (!Array.isArray(groups)) return;
  const nextMembers = new Map();
  for (const g of groups) {
    const members = g.memberKeys || [];
    if (!ss.expandModes.has(g.key)) {
      for (const memberId of members) {
        const prevKey = ss.groupMembers.get(memberId) || `grp:${memberId}`;
        if (prevKey !== g.key && ss.expandModes.has(prevKey)) {
          const mode = ss.expandModes.get(prevKey);
          ss.expandModes.delete(prevKey);
          ss.expandModes.set(g.key, mode);
          break;
        }
      }
    }
    for (const memberId of members) {
      nextMembers.set(memberId, g.key);
    }
  }
  ss.groupMembers = nextMembers;
}

export function getScrollMetrics(scrollEl) {
  if (scrollEl) {
    return {
      top: scrollEl.scrollTop,
      height: scrollEl.scrollHeight,
      clientHeight: scrollEl.clientHeight,
    };
  }
  const doc = document.documentElement;
  return {
    top: window.scrollY || doc.scrollTop || 0,
    height: Math.max(doc.scrollHeight, document.body?.scrollHeight || 0),
    clientHeight: window.innerHeight || doc.clientHeight || 0,
  };
}

export function isNearStreamBottom(scrollEl, threshold = 36) {
  const { top, height, clientHeight } = getScrollMetrics(scrollEl);
  if (height <= clientHeight + threshold) return true;
  return height - top - clientHeight <= threshold;
}

export function scrollStreamToBottom(ss, scrollEl) {
  ss.programmaticScrollUntil = Date.now() + 260;
  ss.scrollMode = 'following';
  ss.unreadCount = 0;
  if (scrollEl) {
    scrollEl.scrollTop = scrollEl.scrollHeight;
  } else {
    window.scrollTo(0, document.documentElement.scrollHeight);
  }
}

export function scrollStreamToElement(ss, scrollEl, targetEl, topPadding = 16) {
  if (!targetEl) return false;
  ss.programmaticScrollUntil = Date.now() + 260;
  if (scrollEl) {
    const containerRect = scrollEl.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const nextTop = Math.max(0, scrollEl.scrollTop + (targetRect.top - containerRect.top) - topPadding);
    scrollEl.scrollTop = nextTop;
  } else {
    const targetRect = targetEl.getBoundingClientRect();
    const nextTop = Math.max(0, window.scrollY + targetRect.top - topPadding - 52);
    window.scrollTo(0, nextTop);
  }
  return true;
}

export function captureReadingAnchor(streamRoot, scrollEl) {
  if (!streamRoot) return null;
  const blocks = streamRoot.querySelectorAll('[data-stream-block]');
  if (!blocks.length) return null;
  const viewportTop = scrollEl ? scrollEl.getBoundingClientRect().top : 56;
  for (const el of blocks) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom > viewportTop + 4) {
      return {
        key: el.getAttribute('data-stream-block'),
        offsetTop: rect.top - viewportTop,
      };
    }
  }
  return null;
}

export function restoreReadingAnchor(ss, streamRoot, scrollEl, anchor) {
  if (!anchor || !streamRoot) return;
  const blocks = streamRoot.querySelectorAll('[data-stream-block]');
  let target = null;
  for (const el of blocks) {
    if (el.getAttribute('data-stream-block') === anchor.key) {
      target = el;
      break;
    }
  }
  if (!target) return;
  const viewportTop = scrollEl ? scrollEl.getBoundingClientRect().top : 56;
  const delta = target.getBoundingClientRect().top - viewportTop - anchor.offsetTop;
  if (Math.abs(delta) < 1.5) return;
  ss.programmaticScrollUntil = Date.now() + 180;
  if (scrollEl) {
    scrollEl.scrollTop += delta;
  } else {
    window.scrollTo(0, window.scrollY + delta);
  }
}

export function handleStreamUserScroll(ss, scrollEl) {
  if (Date.now() < ss.programmaticScrollUntil) return false;
  const atBottom = isNearStreamBottom(scrollEl, 36);
  const prevMode = ss.scrollMode;
  const prevUnread = ss.unreadCount;
  if (atBottom) {
    ss.scrollMode = 'following';
    ss.unreadCount = 0;
  } else {
    ss.scrollMode = 'reading';
  }
  return prevMode !== ss.scrollMode || prevUnread !== ss.unreadCount;
}

/**
 * Count truly new atomic items by ID so unread tracking remains accurate even
 * after hitting the 200-item sliding window cap.
 */
export function noteStreamProgress(ss, itemIds, { isLive, hasSelection }) {
  const ids = Array.isArray(itemIds) ? itemIds : [];
  if (ss.seenIds.size === 0) {
    for (const id of ids) ss.seenIds.add(id);
    return 0;
  }
  let added = 0;
  for (const id of ids) {
    if (!ss.seenIds.has(id)) {
      ss.seenIds.add(id);
      added += 1;
    }
  }
  if (ss.seenIds.size > MAX_SEEN_IDS) {
    const active = new Set(ids);
    const excess = ss.seenIds.size - MAX_SEEN_IDS;
    let removed = 0;
    for (const oldId of ss.seenIds) {
      if (active.has(oldId)) continue;
      ss.seenIds.delete(oldId);
      removed += 1;
      if (removed >= excess) break;
    }
  }
  if (added > 0 && isLive && (ss.scrollMode === 'reading' || hasSelection)) {
    ss.unreadCount += added;
  }
  return added;
}
