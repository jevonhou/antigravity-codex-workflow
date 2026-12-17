import { createHash } from 'node:crypto';

export const MAX_STREAM_ITEMS = 200;
export const MAX_STREAM_BYTES = 96 * 1024;
const PROMPT_LIMIT = 2000;
const bytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

export function computeStreamRevision(stream, streamTruncated, truncatedReason) {
  return hash(JSON.stringify({ stream, streamTruncated, truncatedReason }));
}

export function computeReportHash(report) {
  return report ? hash(report) : '';
}

export function streamDetail(stream = [], truncatedReason = '') {
  const streamTruncated = Boolean(truncatedReason && truncatedReason !== 'superseded');
  const streamRevision = computeStreamRevision(stream, streamTruncated, truncatedReason);
  return { stream, streamTruncated, truncatedReason, streamRevision };
}

function prefix(text, length) {
  if (length >= text.length) return text;
  return text.slice(0, /[\uD800-\uDBFF]/.test(text[length - 1]) ? length - 1 : length);
}

// Find the longest prefix that fits, accounting for escapes and the new flag.
// Only remeasure the changed item, never the entire array per iteration.
function shrink(item, field, flag, minimum, excess) {
  const text = item[field];
  if (!text || text.length <= minimum) return 0;
  const before = bytes(item);
  const candidate = { ...item };
  candidate[flag] = true;
  const setLength = n => {
    candidate[field] = prefix(text, n);
    return bytes(candidate);
  };
  let low = minimum;
  let high = Math.min(text.length - 1, MAX_STREAM_BYTES);
  if (setLength(low) <= before - excess) {
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (setLength(mid) <= before - excess) low = mid;
      else high = mid - 1;
    }
  }
  const saved = before - setLength(low);
  if (saved <= 0) return 0;
  Object.assign(item, candidate);
  return saved;
}

export function budgetStream(items, { runId, logGen }) {
  const prompt = items.find(item => item.kind === 'prompt');
  const windowGap = items.find(item => item.reason === 'log_window');
  const pinned = [prompt, windowGap].filter(Boolean).map(item => ({ ...item }));
  let reason = windowGap ? 'log_window' : '';
  if (prompt && prompt.text.length > PROMPT_LIMIT) {
    pinned[0].text = prefix(prompt.text, PROMPT_LIMIT);
    pinned[0].truncated = true;
    reason ||= 'byte_budget';
  }

  const capacity = MAX_STREAM_ITEMS - pinned.length;
  const recent = [];
  for (let i = items.length - 1; i >= 0 && recent.length < capacity; i--) {
    if (items[i] !== prompt && items[i] !== windowGap) recent.push({ ...items[i] });
  }
  if (items.length > MAX_STREAM_ITEMS) {
    reason = 'item_limit';
    recent.pop(); // reserve the gap's slot
    pinned.push({
      id: `${runId}:${logGen}:gap:synthetic:1`, kind: 'gap', reason,
      omittedCount: items.length - pinned.length - recent.length,
    });
  }
  recent.reverse();
  let excess = bytes([...pinned, ...recent]) - MAX_STREAM_BYTES;
  if (excess > 0) {
    reason = 'byte_budget';
    const outputs = recent.filter(item => item.output || item.diff);
    for (const [index, item] of outputs.entries()) {
      if (excess <= 0) break;
      const keep = index >= outputs.length - 3 ? 1024 : 0;
      const field = item.kind === 'file' ? 'diff' : 'output';
      excess -= shrink(item, field, field + 'Truncated', keep, excess);
    }
    for (const item of recent) {
      if (excess <= 0) break;
      if (item.text) excess -= shrink(item, 'text', 'truncated', 256, excess);
    }
    for (const item of recent) {
      if (excess <= 0) break;
      if (item.command) excess -= shrink(item, 'command', 'commandTruncated', 512, excess);
    }
  }

  if (excess > 0) {
    let gap = pinned.find(item => item.reason === 'item_limit');
    if (!gap) {
      gap = { id: `${runId}:${logGen}:gap:synthetic:1`, kind: 'gap', omittedCount: 0 };
      pinned.push(gap);
    }
    gap.reason = 'byte_budget';
    let total = bytes([...pinned, ...recent]);
    while (recent.length && (total > MAX_STREAM_BYTES || pinned.length + recent.length > MAX_STREAM_ITEMS)) {
      total -= bytes(recent.shift()) + 1;
      const before = bytes(gap);
      gap.omittedCount++;
      total += bytes(gap) - before;
    }
  }
  return streamDetail([...pinned, ...recent], reason);
}
