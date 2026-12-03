import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const templatePath = path.join(__dirname, 'index.html');
const entryPath = path.join(__dirname, 'app.mjs');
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

const template = fs.readFileSync(templatePath, 'utf8');
const placeholder = '<!-- INLINE_APP_SCRIPT -->';
if (!template.includes(placeholder)) {
  throw new Error(`Missing ${placeholder} in ${templatePath}`);
}

// Escape closing script tags defensively before inlining into HTML.
// Use a replacer function so `$&` / `$$` / `$'` sequences in minified JS are never interpreted.
const safeJs = jsCode.replace(/<\/script>/gi, '<\\/script>');
const rendered = template.replace(placeholder, () => `<script>${safeJs}</script>`);
const html = noticeComment
  ? rendered.replace(/^<!doctype html>\r?\n/i, (m) => `${m}${noticeComment}`)
  : rendered;
if (html.includes(placeholder)) {
  throw new Error('Template placeholder leaked into built HTML');
}
// Validate bundled JS parses cleanly before writing.
new Function(safeJs);
fs.writeFileSync(outPath, html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built ${path.relative(process.cwd(), outPath)} (${kb} KB)`);
