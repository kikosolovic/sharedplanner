// Draws the icons: one upright orange line and two grey branches, with square ends, on black.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
await mkdir('icons', { recursive: true });
const art = k => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="display:block;width:100%;height:100%"><rect width="100" height="100" fill="#000"/><g transform="translate(50 50) scale(${k}) translate(-50 -50)" fill="none" stroke-width="10"><path d="M55 58H80V34" stroke="#757575" stroke-linejoin="miter"/><path d="M45 72H20V48" stroke="#757575" stroke-linejoin="miter"/><path d="M50 14V86" stroke="#ff8c00"/></g></svg>`;
const b = await chromium.launch(), p = await b.newPage();
for (const [name, size, k] of [['icon-180', 180, .8], ['icon-192', 192, .86], ['icon-512', 512, .86], ['icon-512-maskable', 512, .66]]) {
  await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px}</style>${art(k)}`); await p.screenshot({ path: `icons/${name}.png` });
}
await b.close();
