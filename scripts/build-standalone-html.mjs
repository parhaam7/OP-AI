import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');

const indexHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtmlPath)) {
  throw new Error('dist/index.html not found. Run "npm run build" first.');
}

const html = fs.readFileSync(indexHtmlPath, 'utf8');

// Locate built JS and CSS assets referenced in dist/index.html
const jsMatch = html.match(/<script\s+type="module"[^>]*src="([^"]+)"[^>]*><\/script>/i);
const cssMatch = html.match(/<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/i);

if (!jsMatch) {
  throw new Error('Could not find built module script tag in dist/index.html');
}

const resolveDistAsset = (ref) => {
  const cleaned = ref.replace(/^\.?\//, '');
  return path.join(distDir, cleaned);
};

const jsPath = resolveDistAsset(jsMatch[1]);
const cssPath = cssMatch ? resolveDistAsset(cssMatch[1]) : null;

if (!fs.existsSync(jsPath)) {
  throw new Error(`Built JS asset not found at ${jsPath}`);
}

const rawCss = cssPath && fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

// Convert the Vite ES module bundle into a classic self-executing IIFE bundle
// so the resulting single-file HTML opens cleanly directly via file:// with zero CORS errors.
const built = await esbuild.build({
  entryPoints: [jsPath],
  bundle: true,
  write: false,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
});

const iifeJs = built.outputFiles[0].text
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--');

const safeCss = rawCss.replace(/<\/style/gi, '<\\/style');

// Construct single-file standalone HTML
let standalone = html
  .replace(/<html(\s|>)/i, '<html data-standalone="1"$1')
  .replace(/<script\s+type="module"[^>]*src="[^"]+"[^>]*><\/script>\s*/i, '')
  .replace(/<link\s+rel="stylesheet"[^>]*href="[^"]+"[^>]*>\s*/i, '');

if (safeCss) {
  standalone = standalone.replace(
    /<\/head>/i,
    () => `    <style id="standalone-app-css">${safeCss}</style>\n  </head>`
  );
}

standalone = standalone.replace(
  /<\/body>/i,
  () => `    <script id="standalone-app-js">${iifeJs}</script>\n  </body>`
);

fs.mkdirSync(publicDir, { recursive: true });
const outPublicMain = path.join(publicDir, 'on-premise-ai-v1.3.html');
const outPublicLegacy = path.join(publicDir, 'on-premise-ai-redesign.html');
const outDistMain = path.join(distDir, 'on-premise-ai-v1.3.html');
const outDistLegacy = path.join(distDir, 'on-premise-ai-redesign.html');

fs.writeFileSync(outPublicMain, standalone, 'utf8');
fs.writeFileSync(outPublicLegacy, standalone, 'utf8');
fs.writeFileSync(outDistMain, standalone, 'utf8');
fs.writeFileSync(outDistLegacy, standalone, 'utf8');

const kb = (Buffer.byteLength(standalone, 'utf8') / 1024).toFixed(1);
console.log(`Standalone HTML generated: ${outPublicMain} (${kb} KB)`);
