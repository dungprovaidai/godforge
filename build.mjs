// Bundles the game into one self-contained HTML page. three.js is loaded from a CDN.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const cdnThree = {
  name: 'cdn-three',
  setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: CDN, external: true })); },
};

const out = await esbuild.build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  write: false,
  plugins: [cdnThree],
  legalComments: 'none',
});
const js = out.outputFiles[0].text;

const fonts = [
  ['Cinzel Decorative', 'cinzel-decorative', [700, 900]],
  ['Cinzel', 'cinzel', [700, 800]],
  ['Nunito', 'nunito', [600, 700, 800]],
];
const faces = fonts.flatMap(([family, pkg, weights]) => weights.map((w) => {
  const data = readFileSync(join(root, `node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`)).toString('base64');
  return `@font-face{font-family:'${family}';font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${data}) format('woff2')}`;
})).join('\n');

const css = readFileSync(join(root, 'src/ui/style.css'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>GODFORGE</title>
<meta name="claude:search" content="First-person anime fantasy blacksmith simulator: heat, hammer, quench, assemble and enchant 3D weapons, then test them in a combat arena.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${faces}
${css}
</style>
</head>
<body>
<canvas id="game" tabindex="0" aria-label="GODFORGE forge view"></canvas>
<div id="hud" class="hidden"></div>
<div id="loading"><i></i><span>Stoking the forge</span></div>
<script type="module">
${js.replace(/<\/script/gi, '<\\/script')}
</script>
<script>
setTimeout(function () {
  var l = document.getElementById('loading');
  if (!window.__booted && l) l.textContent = 'The forge did not light. Check your connection and reload the page.';
}, 20000);
</script>
</body>
</html>
`;

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KiB`);
