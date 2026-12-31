// Puts several pictures from shots/ side by side: node tools/contact.mjs out a b c
import { chromium } from 'playwright'; import { readFile } from 'node:fs/promises';
const [out, ...names] = process.argv.slice(2), b = await chromium.launch(), p = await b.newPage({ viewport: { width: names.length * 400, height: 860 } });
await p.setContent(`<body style="margin:0;background:#fff;display:flex;gap:10px">${(await Promise.all(names.map(async n => `<img style="width:390px;height:auto;align-self:start" src="data:image/png;base64,${(await readFile(`shots/${n}.png`)).toString('base64')}">`))).join('')}`);
await p.screenshot({ path: `shots/${out}.png` }); await b.close();
