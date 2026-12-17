import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { HEAD_BYTES as TIMELINE_HEAD, TAIL_BYTES as TIMELINE_TAIL } from './log-parser.mjs';

const HEAD_BYTES = 64 * 1024;
const TAIL_BYTES = 6 * 1024 * 1024;
const PREFIX_BYTES = 256;
const EMPTY = Buffer.alloc(0);
class ShortRead extends Error {}

function readRange(fd, position, length) {
  const buf = Buffer.allocUnsafe(length);
  let read = 0;
  while (read < length) {
    const n = fs.readSync(fd, buf, read, length - read, position + read);
    if (!n) throw new ShortRead();
    read += n;
  }
  return buf;
}

const continuation = byte => (byte & 0xc0) === 0x80;

// The writer may still be partway through a code point at EOF.
function completePrefix(buf) {
  let i = buf.length - 1;
  while (i >= 0 && continuation(buf[i])) i--;
  if (i < 0) return EMPTY;
  const lead = buf[i];
  const width = lead < 0xc0 ? 1 : lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
  return i + width > buf.length ? buf.subarray(0, i) : buf;
}

// Match readBoundedFile's legacy text window without reopening a potentially
// replaced log. Both list and detail keep at least the legacy head and tail.
function timelineWindow(start, end, size) {
  if (size <= TIMELINE_HEAD + TIMELINE_TAIL) {
    const text = start.toString('utf8');
    return { head: text, tail: text, truncated: false };
  }
  const head = start.toString('utf8', 0, TIMELINE_HEAD);
  let tail = end.toString('utf8', end.length - TIMELINE_TAIL);
  const newline = tail.indexOf('\n');
  if (newline >= 0 && newline < 256) tail = tail.slice(newline + 1);
  return { head, tail, truncated: true };
}

export function readStreamLog(filePath, options = {}) {
  const { headBytes = HEAD_BYTES, tailBytes = TAIL_BYTES, includeTimeline = false } = options;
  const missing = {
    exists: false, size: 0, mtimeMs: null, ino: 0, logGen: '0',
    headBuf: EMPTY, headOffset: 0, tailBuf: EMPTY, tailOffset: 0,
    omittedBytes: 0, truncated: false,
  };
  if (!filePath || typeof filePath !== 'string') return missing;
  let fd;
  try {
    if (!fs.statSync(filePath).isFile()) return missing;
    fd = fs.openSync(filePath, 'r');
    const { size, mtimeMs, ino } = fs.fstatSync(fd);
    const truncated = size > headBytes + tailBytes;
    const length = truncated ? Math.min(size, Math.max(headBytes, PREFIX_BYTES)) : size;
    const start = readRange(fd, 0, length);
    const newline = start.indexOf(0x0a);
    const hash = newline < 0 ? 'pending' : createHash('sha256')
      .update(start.subarray(0, Math.min(newline, PREFIX_BYTES))).digest('hex').slice(0, 12);
    const headBuf = completePrefix(truncated ? start.subarray(0, headBytes) : start);
    let tailOffset = size;
    let tailBuf = EMPTY;
    let end = start;
    if (truncated && tailBytes) {
      // Inspect the preceding byte so an already aligned first line survives.
      end = readRange(fd, size - tailBytes - 1, tailBytes + 1);
      let i = 1;
      while (continuation(end[i])) i++;
      if (end[i - 1] !== 0x0a) {
        const newline = end.indexOf(0x0a, i);
        i = newline < 0 ? end.length : newline + 1;
      }
      tailOffset = size - end.length + i;
      tailBuf = completePrefix(end.subarray(i));
    }
    return {
      ...(includeTimeline && { timeline: timelineWindow(start, end, size) }),
      exists: true, size, mtimeMs, ino, logGen: `${ino}-${hash}`,
      headBuf, headOffset: 0, tailBuf, tailOffset, truncated,
      omittedBytes: truncated ? tailOffset - headBuf.length : 0,
    };
  } catch (error) {
    if (error.syscall || error instanceof ShortRead || error.code === 'ERR_INVALID_ARG_VALUE') return missing;
    throw error;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export function* scanLines(buf, offset = 0) {
  let start = 0;
  while (start < buf.length) {
    const newline = buf.indexOf(0x0a, start);
    const end = newline < 0 ? buf.length : newline;
    const crlf = end > start && buf[end - 1] === 0x0d && newline >= 0;
    yield {
      text: buf.toString('utf8', start, crlf ? end - 1 : end),
      byteOffset: offset + start,
      nextOffset: offset + end + Number(newline >= 0),
      eol: newline < 0 ? '' : crlf ? '\r\n' : '\n',
    };
    start = end + 1;
  }
}
