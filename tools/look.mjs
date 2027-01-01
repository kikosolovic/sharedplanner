// Takes a picture of every screen of the demo as an iPhone 15 and a Pixel 7, into shots/. The app must be running (npm run serve).
import { chromium, webkit, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';
await mkdir('shots', { recursive: true });
const URL0 = (process.env.APP || 'http://localhost:8123') + '/?demo&today=2027-06-05';
await Promise.all([[webkit, 'iPhone 15'], [chromium, 'Pixel 7']].map(async ([type, name]) => {
  const b = await type.launch(), p = await (await b.newContext({ ...devices[name] })).newPage(), tag = name.split(' ')[0].toLowerCase(), say = m => console.log(`[${tag}] ${m}`);
  p.on('pageerror', e => say('ERROR ' + e.stack)); p.on('console', m => m.type() === 'error' && say('console ' + m.text()));
  const shot = async n => { await p.waitForTimeout(400); await p.screenshot({ path: `shots/${tag}-${n}.png` }); }, step = async (n, f) => { try { await f(); await shot(n); } catch (e) { say(`${n}: ${e.message.split('\n')[0]}`); } };
  p.setDefaultTimeout(4000); await p.goto(URL0);
  await step('timeline-all', () => p.waitForSelector('.goal'));
  await step('timeline-quarter', () => p.tap('#z2')); await step('timeline-month', () => p.tap('#z3')); await p.tap('#z0');
  await step('map', () => p.tap('#n-map')); await step('map-goal', () => p.tap('#bg1, .goal2 .nb')); await step('map-all', () => p.tap('#b-all')); await step('map-add', async () => { await p.tap('.root .nb'); await p.tap('#dock .btn'); });
  await step('tasks', () => p.tap('#n-tasks')); await step('goal', async () => { await p.tap('#n-plan'); await p.tap('.goal'); });
  await step('form-task', () => p.tap('#v-goal .tt')); await p.tap('#sheet [data-do=close]').catch(() => {});
  await step('form-new', () => p.tap('#n-add')); await p.tap('#sheet [data-do=close]').catch(() => {});
  await step('chat', () => p.tap('#n-chat')); await step('chat-settings', () => p.tap('#c-key')); await p.tap('#sheet [data-do=close]').catch(() => {});
  await step('more', () => p.tap('#n-more')); await step('changes', () => p.tap('text=Show changes')); await step('plans', async () => { await p.tap('#n-plan'); await p.tap('.pn'); });
  await b.close();
}));
