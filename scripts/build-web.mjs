// Egyetlen, önálló HTML-fájlba csomagolja a programot: npm run build
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const font = async (family, dir, weight) => (await Promise.all([['latin-ext', 'U+0100-02AF, U+1E00-1EFF'], ['latin', 'U+0000-00FF, U+2000-206F, U+20AC']].map(async ([set, range]) => {
  const data = await readFile(new URL(`../node_modules/@fontsource/${dir}/files/${dir}-${set}-${weight}-normal.woff2`, import.meta.url));
  return `@font-face{font-family:'${family}';font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${data.toString('base64')})}`;
}))).join('');

const style = await readFile('src/app/style.css', 'utf8');
const ui = (await Promise.all([['latin-ext', 'U+0100-02AF, U+1E00-1EFF'], ['latin', 'U+0000-00FF, U+2000-206F, U+20AC']].map(async ([set, range]) => {
  const data = await readFile(new URL(`../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-${set}-wght-normal.woff2`, import.meta.url));
  return `@font-face{font-family:'Instrument Sans';font-weight:400 700;unicode-range:${range};src:url(data:font/woff2;base64,${data.toString('base64')})}`;
}))).join('');
const fonts = ui + (await Promise.all([font('Barlow Semi Condensed', 'barlow-semi-condensed', 600)])).join('');
const js = await build({ entryPoints: ['src/app/main.js'], bundle: true, write: false, define: { APP_VERSION: JSON.stringify(JSON.parse(await readFile('package.json', 'utf8')).version) }, format: 'iife', target: 'chrome110', minify: true, charset: 'utf8' });
const html = (await readFile('src/app/index.html', 'utf8'))
  .replace('/*STYLE*/', () => fonts + style)
  .replace('/*SCRIPT*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'));
await mkdir('dist', { recursive: true });
await writeFile('dist/arclight.html', html);
console.log(`dist/arclight.html: ${Math.round(html.length / 1024)} kB`);
