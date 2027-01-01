// The start, the addresses of the screens, and everything that can be pressed.
import { writeBackup } from './rules.js';
import { S, demo, start, trees, realToday, undo, putBack, wipe, clearOld, signIn, reset, leave, keep, quiet } from './store.js';
import { $, drawTasks, drawGoal, drawMore, drawPage, drawNav, drawGate, unfold, at, listDo, ahead } from './screens.js';
import { drawPlan, zoomTo, toToday, refit } from './timeline.js';
import { M, drawMap, mapDo, stopAdding, dragged, refitMap } from './map.js';
import { form, areaForm, planForm, log, tick, formDo, drawSheet, ics, ask } from './forms.js';
import { chatDo, drawChat, openChat } from './chat.js';
import { mediaDo, openGallery, openTrash, measure } from './media.js';

S.refresh = () => { trees(); drawGate(); drawNav(); if (S.phase !== 'ready' && S.phase !== 'wait') return; goalPlan(); for (const [id, draw] of SHOW) if (getComputedStyle($(id)).visibility === 'visible') draw(); drawSheet(); };
const SHOW = [['v-plan', drawPlan], ['v-tasks', drawTasks], ['v-goal', drawGoal], ['v-page', drawPage], ['v-more', drawMore], ['v-map', drawMap], ['v-chat', drawChat]];   // only what can be seen is drawn
S.warn = text => { $('warn-t').textContent = text; $('warn').hidden = false; };

function goalPlan() { const g = S.all.goal[at.cur]; if (g && g.plan !== S.plan) { S.plan = g.plan; keep.set('plan', g.plan); S.T = S.trees.get(g.plan); } }   // a goal of another plan opens that plan
const PAGES = ['plans', 'changes', 'photos', 'trash'];
function route() {
  const h = location.hash.slice(1), g = h.startsWith('goal-') ? h.slice(5) : '', was = at.cur, old = at.page, v = g ? 'goal' : PAGES.includes(h) ? 'page' : ['map', 'tasks', 'chat', 'more'].includes(h) ? h : 'plan', tab = v === 'page' && h !== 'plans' ? 'more' : v;
  at.cur = g; at.page = v === 'page' ? h : ''; if (v !== 'page' && v !== 'goal') at.last = v; else if (tab === 'more') at.last = 'more';
  document.body.dataset.v = v; if (v === 'plan' || v === 'map') document.body.dataset.l = v;
  const lit = v === 'goal' || h === 'plans' ? at.last : tab; for (const n of ['plan', 'map', 'tasks', 'chat', 'more']) n === lit ? $('n-' + n).setAttribute('aria-current', 'page') : $('n-' + n).removeAttribute('aria-current');
  if (at.page && at.page !== old) { $('v-page').scrollTop = 0; if (h === 'photos') openGallery(); if (h === 'trash') openTrash(); if (h === 'changes') { at.seen = +keep.get('seen-' + S.uid, 0); keep.set('seen-' + S.uid, Date.now()); } }
  if (v === 'more') measure();
  if (g && g !== was) $('v-goal').scrollTop = 0;
  if (v !== 'map' && M.add) stopAdding();
  S.refresh(); if (v === 'chat') openChat();
}
addEventListener('hashchange', route);

async function give(name, data, type) {   // the phone's share sheet, or a download where there is none
  const file = new File([data], name, {type});
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [file]})) try { await navigator.share({files: [file]}); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const DO = {
  ...listDo, ...mapDo, ...formDo, ...mediaDo, ...chatDo,
  add: d => { if (S.phase !== 'ready') return; if (!S.plan) return planForm(); if (!d.kind && document.body.dataset.v === 'map' && M.node.get(M.sel) && M.node.get(M.sel).kind !== 'task') return mapDo.madd(); form(d.kind || (S.T.goals.length ? 'task' : 'goal'), null, {...(d.goal && {goal: d.goal}), ...(d.sub && {sub: d.sub})}); },
  addgoal: () => form('goal', null), edit: d => form(d.kind, d.id), area: d => areaForm(d.id), log: d => log(d.id), flip: d => { const t = S.items.get(d.id); tick(d.id, t.repeat ? true : !t.done); }, open: d => { location.hash = 'goal-' + d.id; },
  zoom: d => zoomTo(+d.n), today: toToday, plans: () => { location.hash = 'plans'; }, undo: () => { undo(); S.refresh(); }, calm: () => { $('warn').hidden = true; }, putback: d => putBack(d.id),
  emptytrash: async () => { if (await ask('Empty the trash', 'Everything in it, with its photos and videos, is deleted for good, for both people.', [['yes', 'Empty it']]) === 'yes') { await quiet(wipe(Date.now() + 1)); openTrash(); measure(); } },
  ics: () => give('planner-reminders.ics', ics(ahead()), 'text/calendar'),
  file: async () => { if (await give(`planner-backup-${S.today}.json`, writeBackup([...S.plans.values()], S.items.values(), S.today), 'application/json')) { keep.set('backup', S.today); drawMore(); } },
  signout: () => leave().catch(e => S.warn(e.message)), reload: () => location.reload(),
  forgot: async () => { const e = $('em').value.trim(), m = $('gate-e'); if (!e) { m.textContent = 'Type your email first'; return $('em').focus(); } m.textContent = await reset(e).then(() => 'If that account exists, an email with a link is on its way.', e => problem(e)); }
};
mediaDo.unfold = DO.unfold = id => id && unfold(id);
document.addEventListener('click', e => {
  const s = e.target.closest('[data-s]'); if (s) { unfold(s.dataset.s); drawGoal(); }
  const b = e.target.closest('[data-do]'); if (b && !dragged(b)) DO[b.dataset.do]?.(b.dataset);
});
document.addEventListener('change', e => { const id = e.target.dataset?.tick; if (id) { const t = S.items.get(id); if (t?.repeat) e.target.checked = false; tick(id, t?.repeat ? true : e.target.checked); } });
$('find').addEventListener('input', drawTasks);
const problem = e => ({'auth/network-request-failed': 'There is no connection. Try again when the phone is online.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/invalid-email': 'That isn’t an email address'})[e.code] || 'The email or password isn’t right.';
document.addEventListener('submit', async e => {
  if (e.target.id !== 'signin') return; e.preventDefault(); const b = $('gate-ok'), m = $('gate-e'); m.textContent = ''; b.disabled = true;
  try { await signIn($('em').value.trim(), $('pw').value); } catch (err) { console.error(err.code); m.textContent = problem(err); } finally { b.disabled = false; }
});
const midnight = () => { const d = realToday(); if (!document.hidden && d !== S.today) { S.today = d; S.refresh(); } };
document.addEventListener('visibilitychange', midnight); setInterval(midnight, 60000);
matchMedia('(min-width:960px)').addEventListener('change', () => S.refresh());
addEventListener('online', () => S.refresh()); addEventListener('offline', () => S.refresh());

/* ---------- Text as large as the phone is set to. iPhones only tell it through this font ---------- */
function scale() {
  if (!CSS.supports('-webkit-touch-callout', 'none')) return; const e = document.createElement('p'); e.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; document.body.append(e);
  const k = parseFloat(getComputedStyle(e).fontSize) / 17; e.remove(); document.documentElement.style.fontSize = k > .7 && Math.abs(k - 1) > .02 ? Math.min(2, k) * 100 + '%' : '';
}
scale(); addEventListener('pageshow', () => { scale(); refit(); });

/* ---------- The app's own files, kept on the phone. A new version waits until the app is out of sight ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw'))) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(r => {
  const next = () => r.waiting?.postMessage('next'); next(); document.addEventListener('visibilitychange', () => { if (document.hidden) next(); else r.update().catch(() => {}); });
}).catch(e => console.error(e));

route();
document.fonts?.ready.then(() => { refit(); refitMap(); });
start(() => { if (!keep.get('seen-' + S.uid)) keep.set('seen-' + S.uid, Date.now()); if (!demo) setTimeout(clearOld, 8000); }).catch(e => { console.error(e); S.phase = 'lost'; S.refresh(); });
