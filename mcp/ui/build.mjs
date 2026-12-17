import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const templatePath = path.join(__dirname, 'index.html');
const extraCssPaths = [
  path.join(__dirname, 'role-prefs.css'),
  path.join(__dirname, 'message-stream.css'),
];
const entryPath = path.join(__dirname, 'app.mjs');
const activeAssetPath = path.join(__dirname, 'assets', 'pulse-active.webp');
const idleAssetPath = path.join(__dirname, 'assets', 'pulse-idle.webp');
const outPath = path.resolve(__dirname, '..', 'app.html');

const bundle = await esbuild.build({
  entryPoints: [entryPath],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  metafile: true,
  write: false,
});

const jsCode = bundle.outputFiles[0]?.text || '';
if (!jsCode) {
  throw new Error('Failed to bundle mcp/ui/app.mjs');
}

function readWebpDataUri(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing Pulse UI asset: ${filePath}`);
  }
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:image/webp;base64,${b64}`;
}

function collectBundledNotices(metafile) {
  const pkgRoots = new Set();
  for (const inputPath of Object.keys(metafile?.inputs || {})) {
    const abs = path.resolve(inputPath);
    const marker = `${path.sep}node_modules${path.sep}`;
    const idx = abs.lastIndexOf(marker);
    if (idx === -1) continue;
    const rest = abs.slice(idx + marker.length).split(path.sep);
    const pkgName = rest[0]?.startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0];
    if (!pkgName) continue;
    pkgRoots.add(path.join(abs.slice(0, idx + marker.length), pkgName));
  }
  const notices = [];
  for (const root of Array.from(pkgRoots).sort()) {
    let pkgMeta = {};
    try {
      pkgMeta = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    const licenseFile = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license', 'license.md']
      .map((name) => path.join(root, name))
      .find((p) => fs.existsSync(p));
    const licenseText = licenseFile
      ? fs.readFileSync(licenseFile, 'utf8').trim()
      : `License: ${pkgMeta.license || 'See package metadata'}`;
    notices.push(
      `=== ${pkgMeta.name || path.basename(root)}@${pkgMeta.version || 'unknown'} (${pkgMeta.license || 'unknown'}) ===\n${licenseText}`,
    );
  }
  return notices.join('\n\n').replace(/--!?>/g, '-- >');
}

const thirdPartyNotices = collectBundledNotices(bundle.metafile);
const noticeComment = thirdPartyNotices
  ? `<!--\nThird-Party Notices for Bundled Dependencies:\n\n${thirdPartyNotices}\n-->\n`
  : '';

const activeImgUri = readWebpDataUri(activeAssetPath);
const idleImgUri = readWebpDataUri(idleAssetPath);

let template = fs.readFileSync(templatePath, 'utf8');
const extraCss = extraCssPaths
  .map((p) => fs.readFileSync(p, 'utf8').trim())
  .filter(Boolean)
  .join('\n\n');
const scriptPlaceholder = '<!-- INLINE_APP_SCRIPT -->';
const extraCssPlaceholder = '/* INLINE_EXTRA_CSS */';
const activePlaceholder = '__PULSE_ACTIVE_IMG__';
const idlePlaceholder = '__PULSE_IDLE_IMG__';

for (const token of [scriptPlaceholder, extraCssPlaceholder, activePlaceholder, idlePlaceholder]) {
  if (!template.includes(token)) {
    throw new Error(`Missing ${token} in ${templatePath}`);
  }
}

// Escape closing script tags defensively before inlining into HTML.
// Use replacer functions so `$&` / `$$` / `$'` sequences are never interpreted.
const safeJs = jsCode.replace(/<\/script>/gi, '<\\/script>');
let rendered = template
  .replaceAll(extraCssPlaceholder, () => extraCss)
  .replaceAll(activePlaceholder, () => activeImgUri)
  .replaceAll(idlePlaceholder, () => idleImgUri)
  .replace(scriptPlaceholder, () => `<script>${safeJs}</script>`);

const html = noticeComment
  ? rendered.replace(/^<!doctype html>\r?\n/i, (m) => `${m}${noticeComment}`)
  : rendered;

for (const token of [scriptPlaceholder, extraCssPlaceholder, activePlaceholder, idlePlaceholder]) {
  if (html.includes(token)) {
    throw new Error(`Template placeholder ${token} leaked into built HTML`);
  }
}

// Validate bundled JS parses cleanly before writing.
new Function(safeJs);
if (process.argv.includes('--check')) {
  const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  if (existing !== html) {
    console.error(`${path.relative(process.cwd(), outPath)} is out of sync with mcp/ui/*; run npm run build:ui`);
    process.exit(1);
  }
  console.log(`Verified ${path.relative(process.cwd(), outPath)} matches mcp/ui/*`);
} else {
  fs.writeFileSync(outPath, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${path.relative(process.cwd(), outPath)} (${kb} KB)`);
}
