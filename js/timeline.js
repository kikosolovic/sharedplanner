// The timeline. One month is --m wide; everything is placed in months from the first one.
import { MON, mi, at, dim, addDays, P, R3, many, tp, isLate, says, state, byDue, brief, range } from './rules.js';
import { S, openPlan, keep } from './store.js';
import { $, esc, paint, bar, dot, still, unit, planName, blank } from './screens.js';

const tl = $('tl'), tc = $('tc'), EDGE = 20;
let base = 0, len = 0, E = {}, months = [], here = null, shown = '';
const Z = {m: 6, pre: Math.min(3, Math.max(0, +keep.get('zoom', 0) || 0))};
const SPAN = [0, 12, 3, 1], presets = () => { const w = tl.clientWidth - 2 * EDGE; return SPAN.map(n => w / (n || len)); };

export function drawHead() {
  if (blank()) return;
  const T = S.T, open = Object.values(T.task).filter(t => t.due && tp(t) < 1).sort(byDue), late = open.filter(t => isLate(t, S.today)).length, soon = open.filter(t => !isLate(t, S.today) && t.due < addDays(S.today, 7)).length, n = open[0];
  $('head').textContent = !openPlan() || !T.goals.length ? 'Your plan starts here' : late ? many(late, 'task') + ' overdue' : soon ? many(soon, 'task') + ' due this week' : 'Nothing due this week';
  paint($('next'), n ? `<a href="#goal-${T.sub[n.sub].goal}" data-s="${n.sub}">${late ? 'Start with' : 'Next'}: ${esc(n.title)}, ${late ? 'due' : 'by'} ${brief(n.due, S.today)}</a>` : '');
  paint($('p-name'), planName());
}
function ruler() {
  let h = '', g = '';
  for (let k = 0; k < len; k++) {
    const n = base + k, y = n % 12 ? '' : ' y', d = dim(n);
    g += `<i class="${y}" style="--x:${k}"></i>`; h += `<div class="ml${y}" style="--x:${k}"><b></b></div>`;
    for (const i of [5, 10, 15, 20, 25]) h += `<div class="dy" style="--x:${R3(k + (i - .5) / d)}">${i}</div>`;
  }
  $('grid').innerHTML = g + `<i class="${(base + len) % 12 ? '' : 'y'}" style="--x:${len}"></i>`;
  $('ri').innerHTML = h + '<b id="here">Today</b>'; here = $('here');
  months = [...$('ri').querySelectorAll('.ml')].map((el, k) => ({el, k, b: el.firstChild, w: 0, off: false}));
}
export function drawPlan() {
  drawHead();
  const g = S.T.goals, r = range(g, S.today), t = S.today;
  if (r.base !== base || r.len !== len || !months.length) { base = r.base; len = r.len; tc.style.setProperty('--n', len); ruler(); }
  tc.style.setProperty('--t', R3(at(t) - base));
  if (blank()) return size();
  $('line').hidden = $('ru').hidden = $('grid').hidden = !g.length;
  paint($('rows'), !openPlan() ? `<div class="stay"><p>A plan holds your goals. Share it with the other person, or keep it for yourself.</p><div class="r"><button class="btn" data-do="newplan">Add a plan</button><button class="w dim" data-do="restore">Restore a backup</button></div></div>`
  : g.length ? g.map(g => {
    const line = (x, own) => `<span class="sub${own ? ' own' : ''}" data-i="${own ? 'own' : ''}${x.id}"${own ? '' : ` data-s="${x.id}"`} style="--x:${x.a - base};--w:${x.b - x.a}">${own ? '' : `<b>${esc(x.title)}</b>`}${bar(x.id, x.p)}</span>`;
    return `<a class="goal" href="#goal-${g.id}" draggable="false" aria-label="${esc([g.title, g.area, P(g.p), says(g, t)].filter(Boolean).join(', '))}"><span class="lab"><b>${esc(g.title)}</b><span class="s">${state(g, t) === 'behind' ? '<em>Behind</em>' : ''}<span class="num${g.p ? '' : ' zero'}">${P(g.p)}</span></span></span><span class="lane" data-i="${g.id}">${
      g.subs.length ? g.subs.map(s => line(s)).join('') : line(g, true)}${
      g.tasks.filter(t => t.due).map(k => `<span class="tk${tp(k) >= 1 ? ' done' : isLate(k, t) ? ' late' : ''}" data-i="${k.id}" data-s="${k.sub}" style="--x:${R3(at(k.due) + .5 / dim(mi(k.due)) - base)}">${dot(k, 12)}<b>${esc(k.title)}</b></span>`).join('')}</span></a>`;
  }).join('') + `<button class="stay w" id="p-add" data-do="add" data-kind="goal">Add a goal</button>`
  : `<div class="stay"><p>Set out a goal, split it into sub-goals and tasks, and follow your progress.</p><div class="r"><button class="btn" data-do="add" data-kind="goal">Add a goal</button><button class="w dim" data-do="restore">Restore a backup</button></div></div>`);
  E = {}; for (const e of $('rows').querySelectorAll('[data-i]')) E[e.dataset.i] = e;
  size();
  if (shown !== S.plan) { shown = S.plan; tl.scrollTop = 0; home(); }
}
const pen = document.createElement('canvas').getContext('2d'); let wide = new Map();
function tw(s, px, w = 500) { const k = w + '/' + px + s; if (!wide.has(k)) { pen.font = `${w} ${px}px Barlow, system-ui, sans-serif`; wide.set(k, pen.measureText(s).width); } return wide.get(k); }
export const refit = () => { wide = new Map(); for (const e of months) e.w = 0; size(); };
function lanes(list) {            // packs [start, end] pairs into as few lines as they need
  const ends = [], at = list.map(([a, b]) => { let k = ends.findIndex(e => e <= a + .5); if (k < 0) k = ends.push(0) - 1; ends[k] = b; return k; });
  return {at, n: ends.length};
}
function layout() {               // more zoom shows more: lines, then names and circles, then task names and days
  const m = Z.m, u = unit(), L = m < 25 * u ? 0 : m < 70 * u ? 1 : m < 200 * u ? 2 : 3, px = 14 * u, name = 20 * u;
  tc.className = 'l' + L; tc.style.setProperty('--m', m + 'px');
  const label = k => { const c = (base + k) % 12, y = Math.floor((base + k) / 12); return L < 2 ? (c && L ? MON[c].slice(0, 3) : y) : MON[c] + (c ? '' : ' ' + y); };
  const step = !L ? 12 : [1, 3, 6, 12].find(s => (s === 1 && L > 1 ? 60 * u : 30 * u) + 10 <= s * m) || 12;
  for (const e of months) {
    const c = (base + e.k) % 12, on = c % step === 0 || (step === 12 && !e.k), w = Math.min(step - c % step, len - e.k), s = on ? String(label(e.k)) : '';
    if (e.b.textContent !== s) { e.b.textContent = s; e.w = 0; } if (on) { e.w ||= tw(s, px); e.span = w; e.fits = e.w + 10 <= w * m; e.el.style.setProperty('--w', w); } else e.fits = false;
  }
  for (const g of S.T.goals) {
    if (!E[g.id]) continue;
    const s = lanes(g.subs.map(s => { const x = (s.a - base) * m, w = Math.max(3, (s.b - s.a) * m); return [x, x + (L ? Math.max(w, tw(s.title, px) + 14) : w)]; })), row = g.subs.map((_, i) => s.at[i]), n = Math.max(1, s.n), lane = new Map(g.subs.map((q, i) => [q.id, row[i]])), top = [];
    const ts = g.tasks.filter(t => t.due && E[t.id]), put = [];
    let y = 2;
    for (let i = 0; i < n; i++) {
      top[i] = y; y += L ? (g.subs.length ? name : 0) + 5 + 12 : 11;
      if (L > 1) { const l = ts.filter(t => lane.get(t.sub) === i), k = lanes(l.map(t => { const x = (at(t.due) - base) * m; return [x, x + tw(t.title, px, 700) + 34]; })); l.forEach((t, j) => put.push([t, y - 4 + k.at[j] * 27 * u])); y += k.n * 27 * u; }
      else if (L) for (const t of ts) if (lane.get(t.sub) === i) put.push([t, top[i] + name + 2.5 - 6]);
    }
    g.subs.forEach((q, i) => { E[q.id].style.top = top[row[i]] + 'px'; }); if (E['own' + g.id]) E['own' + g.id].style.top = '2px';
    for (const [t, y] of put) E[t.id].style.top = y + 'px';
    E[g.id].style.height = y + 'px';
  }
  tuck();
  const p = presets(), hit = p.findIndex(q => Math.abs(Math.log(q / m)) < .03);
  [0, 1, 2, 3].forEach(i => { $('z' + i).setAttribute('aria-pressed', i === hit); $('z' + i).hidden = SPAN[i] > len; });
  document.querySelector('.zoom').style.visibility = S.T.goals.length ? '' : 'hidden';
}
function tuck() {                 // a month steps aside where Today stands
  if (!here) return;
  const u = unit(), x = (at(S.today) - base) * Z.m, w = tw('Today', 14 * u, 700) + 8, left = Math.max(-8, x - w / 2), s = tl.scrollLeft;
  here.style.left = left + 'px';
  for (const e of months) {
    let hide = !e.fits;
    if (!hide) { const x0 = Math.max(e.k * Z.m, Math.min(s - EDGE, (e.k + e.span) * Z.m - e.w - 10)); hide = x0 < left + w && x0 + e.w + 12 > left; }
    if (e.off !== hide) { e.off = hide; e.b.style.visibility = hide ? 'hidden' : ''; }
  }
  const px = x + EDGE - s; $('b-today').hidden = !S.T.goals.length || (px >= 0 && px <= tl.clientWidth);
}
tl.addEventListener('scroll', tuck, {passive: true});
export function size() {          // keeps the chosen zoom when the screen changes width
  if (!tl.clientWidth || !len) return;
  tc.style.setProperty('--vw', tl.clientWidth + 'px');
  if (SPAN[Z.pre] > len) Z.pre = 0;
  if (Z.pre >= 0) Z.m = presets()[Z.pre]; else Z.m = Math.max(Z.m, presets()[0]);
  layout();
}
const place = (month, px) => { tl.scrollLeft = month * Z.m + EDGE - px; }, home = () => place(at(S.today) - base, 54);
let glide = 0;
export function zoomTo(pre) {     // zooms around today if it is in view, otherwise around the middle
  const m0 = Z.m, w = tl.clientWidth, t = at(S.today) - base, px = t * m0 + EDGE - tl.scrollLeft, seen = px >= 0 && px <= w;
  const m1 = presets()[pre], a = seen ? t : (tl.scrollLeft + w / 2 - EDGE) / m0, p0 = seen ? px : w / 2, p1 = seen ? Math.min(54, t * m1 + EDGE) : w / 2;
  Z.pre = -1; cancelAnimationFrame(glide); keep.set('zoom', pre);
  const t0 = performance.now(), ms = still.matches ? 0 : 300;
  const step = n => {
    const k = ms ? Math.min(1, Math.max(0, (n - t0) / ms)) : 1, e = 1 - (1 - k) ** 3;
    Z.m = m0 * (m1 / m0) ** e; layout(); place(a, p0 + (p1 - p0) * e);
    if (k < 1) glide = requestAnimationFrame(step); else Z.pre = pre;
  };
  step(ms ? t0 : t0 + 1);
}
export const toToday = () => tl.scrollTo({left: (at(S.today) - base) * Z.m + EDGE - 54, behavior: still.matches ? 'auto' : 'smooth'});
function pinch(m, a, px) { const p = presets(); Z.pre = -1; Z.m = Math.min(p[3] * 1.5, Math.max(p[0], m)); layout(); place(a, px); }
let two = null, wait = 0;
const gap = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), mid = e => (e.touches[0].clientX + e.touches[1].clientX) / 2 - tl.getBoundingClientRect().left;
tl.addEventListener('touchstart', e => { if (e.touches.length === 2) { cancelAnimationFrame(glide); two = {d: gap(e), m: Z.m, a: (tl.scrollLeft + mid(e) - EDGE) / Z.m}; } }, {passive: true});
tl.addEventListener('touchmove', e => { if (two && e.touches.length === 2) { if (e.cancelable) e.preventDefault(); const m = two.m * gap(e) / two.d, x = mid(e); cancelAnimationFrame(wait); wait = requestAnimationFrame(() => two && pinch(m, two.a, x)); } }, {passive: false});
tl.addEventListener('touchend', e => { if (e.touches.length < 2) two = null; });
tl.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); const px = e.clientX - tl.getBoundingClientRect().left; pinch(Z.m * Math.exp(-e.deltaY / 240), (tl.scrollLeft + px - EDGE) / Z.m, px); }, {passive: false});
let drag = null, moved = false;   // a mouse can grab the timeline and pull it
tl.addEventListener('pointerdown', e => { moved = false; if (e.pointerType === 'mouse' && !e.button) drag = {x: e.clientX, y: e.clientY, l: tl.scrollLeft, t: tl.scrollTop}; });
addEventListener('pointermove', e => { if (!drag) return; const x = e.clientX - drag.x, y = e.clientY - drag.y; if (!moved && Math.hypot(x, y) < 5) return; moved = true; tl.classList.add('drag'); tl.scrollLeft = drag.l - x; tl.scrollTop = drag.t - y; });
addEventListener('pointerup', () => { drag = null; tl.classList.remove('drag'); });
tl.addEventListener('dragstart', e => e.preventDefault());
tl.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
new ResizeObserver(size).observe(tl);
