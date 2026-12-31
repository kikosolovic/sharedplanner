// Bundles Firebase and Mediabunny once into vendor/, and fetches the Barlow fonts. Run with: npm run vendor
import { build } from 'esbuild';
import { copyFile, readFile, writeFile, access } from 'node:fs/promises';

const common = { bundle: true, minify: true, format: 'esm', target: ['safari16.4', 'chrome109'], legalComments: 'none', logLevel: 'info' };
const version = async p => JSON.parse(await readFile(`node_modules/${p}/package.json`, 'utf8')).version;
await Promise.all([
  build({ ...common, entryPoints: ['tools/entry-firebase.js'], outfile: 'vendor/firebase.js', banner: { js: `/* Firebase ${await version('firebase')}, Apache-2.0, see firebase-licence.txt */` } }),
  build({ ...common, stdin: { contents: `export { Input, Output, Conversion, Quality, BlobSource, BufferTarget, Mp4OutputFormat, CanvasSink, ALL_FORMATS } from 'mediabunny';`, resolveDir: '.' }, outfile: 'vendor/mediabunny.js', banner: { js: `/* Mediabunny ${await version('mediabunny')}, MPL-2.0, see mediabunny-licence.txt */` } }),
]);
await copyFile('node_modules/mediabunny/LICENSE', 'vendor/mediabunny-licence.txt');

const get = async (url, file, headers) => {
  try { await access(file); return; } catch {}
  const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`${r.status} for ${url}`);
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
};
await get('https://www.apache.org/licenses/LICENSE-2.0.txt', 'vendor/firebase-licence.txt');
await get('https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt', 'vendor/barlow-licence.txt');
const css = await (await fetch('https://fonts.googleapis.com/css2?family=Barlow:wght@500;700&display=swap', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' } })).text();
for (const [, set, weight, url] of css.matchAll(/\/\* ([\w-]+) \*\/[^}]*?font-weight: (\d+)[^}]*?url\((\S+?)\)/g))
  if (set.startsWith('latin')) await get(url, `vendor/barlow-${weight}${set === 'latin' ? '' : '-ext'}.woff2`);
