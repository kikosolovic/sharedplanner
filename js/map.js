// The map. The plan in the middle, parts of life around it, goals outside them, and sub-goals and tasks unfolding outwards.
// Every name sits on its own line, and that line is its progress bar.
import { R3, P, many, mean, tp, isLate, says, span, M3, count, status, clean, newId, soonest, addMonths, im } from './rules.js';
import { S, commit, openPlan } from './store.js';
import { $, esc, paint, check, still, planName, blank } from './screens.js';
import { settle } from './forms.js';

const mp = $('mp'), mw = $('mw'), mn = $('mn'), dock = $('dock');
export const M = {cam: {x: 0, y: 0, k: 1}, open: new Set(), shut: new Set(), sel: '', add: '', node: new Map(), list: [], el: new Map(), svg: new Map(), raf: 0, own: false, aim: null, seen: false, plan: '', want: null, anchor: '', box: null, refit: false};
const CLS = {root: 'root', area: 'area', goal: 'goal2', sub: 'sub2', task: 'task2'}, WIDTH = {area: 6, goal: 4, sub: 3, task: 2};
const share = n => n.kind === 'area' ? mean(n.it.goals) : n.kind === 'task' ? tp(n.it) : n.kind === 'root' ? S.T.p : n.it.p;

function branches() {             // the part of the plan that is unfolded, as a tree
  const T = S.T, node = (id, kind, it, all, open, kid) => ({id, kind, it, n: all.length, kids: open ? all.map(kid) : []});
  const task = t => node(t.id, 'task', t, [], false), sub = s => node(s.id, 'sub', s, s.tasks, M.open.has(s.id), task), goal = g => node(g.id, 'goal', g, g.subs, M.open.has(g.id), sub);
  const root = node('root', 'root', null, [], false); root.kids = [...T.areas.map(a => node(a.id, 'area', a, a.goals, !M.shut.has(a.id), goal)), ...T.goals.filter(g => !g.area).map(goal)];
  return root;
}
function face(n) {
  const i = n.it, name = n.kind === 'area' ? i.name : i?.title, t = S.today;
  const b = say => `<button class="nb" id="b${esc(n.id)}" data-n="${esc(n.id)}"${n.n ? ` aria-expanded="${!!n.kids.length}"` : ''} aria-label="${esc(say)}"><span>${esc(name)}</span></button>`;
  if (n.kind === 'root') return `<button class="nb" id="broot" data-n="root" aria-label="${esc(openPlan()?.title)}, ${P(S.T.p)}"><b class="num">${P(S.T.p)}</b><small>${esc(openPlan()?.title)}</small></button>`;
  if (n.kind === 'area') return b(`${name}, part of life, ${many(n.n, 'goal')}, ${P(share(n))}`);
  if (n.kind === 'goal') return b(`${name}, goal, ${P(i.p)}, ${says(i, t)}`);
  if (n.kind === 'sub') return b(`${name}, sub-goal, ${P(i.p)}`);
  return check(i, 'm') + b(`${name}, task, ${status(i, t)}`);
}

/* ---------- Where everything goes, with the middle at 0, 0. x and y are the corner of a name, path its line ---------- */
const r = R3;
function line(n, d, end, y) { n.d = d; n.end = [end, y]; }
function name(n, s, inner, y) { n.s = s; n.x = s < 0 ? -(inner + n.w) : inner; n.y = y; }
function above(n) {               // the room a name and what is unfolded from it take above and below its line
  const half = n.kids.length ? reach(n) / 2 : 0; return [Math.min(-(Math.max(n.h, n.kind === 'task' ? 34 : 30) + 6), -half), Math.max(8, half)];
}
const reach = n => n.kids.reduce((a, k) => { const [t, b] = above(k); return a + b - t; }, 0) + Math.max(0, n.kids.length - 1) * 6;
function sideways(kids, x, y, s, high, bend = 28) {
  let cur = y - high / 2;
  for (const c of kids) {
    const [t, b] = above(c), ly = cur - t, len = bend + 6 + c.w + 14; cur = ly + b + 6;
    line(c, `M${r(x)} ${r(y)}C${r(x + s * bend / 2)} ${r(y)} ${r(x + s * bend / 2)} ${r(ly)} ${r(x + s * bend)} ${r(ly)}H${r(x + s * len)}`, x + s * len, ly);
    c.s = s; c.x = s < 0 ? x - bend - 6 - c.w : x + bend + 6; c.y = ly - 6 - c.h;
    if (c.kids.length) sideways(c.kids, x + s * len, ly, s, reach(c));
  }
}
function plot(root) {
  root.x = -root.w / 2; root.y = -root.h / 2; root.s = 1; const start = root.h / 2 + 10;
  if (mp.clientWidth >= 640) {    // on a wide screen everything unfolds to the left and right
    const side = [{s: -1, l: [], n: 0}, {s: 1, l: [], n: 0}];
    for (const a of root.kids) { const c = side[1].n < side[0].n ? side[1] : side[0]; c.l.push(a); c.n += a.kids.length + 1; }
    for (const c of side) if (c.l.length) sideways(c.l, c.s * (root.w / 2 + 12), 0, c.s, reach({kids: c.l}), 44);
  } else {                        // on a phone the parts of life take the four corners
    const four = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([s, v]) => ({s, v, l: [], n: 0}));
    root.kids.forEach((a, i) => { const c = i < 4 ? four[i] : four.reduce((x, y) => y.n * 100 + y.l.length < x.n * 100 + x.l.length ? y : x); c.l.push(a); c.n += a.kids.length + 1; });
    for (const c of four) corner(c.l, c.s, c.v, start);
  }
  let x0 = root.x, x1 = -x0, y0 = root.y, y1 = -y0;
  for (const n of M.list) {
    n.r = n.kind === 'root' ? [root.x, root.y, root.x + root.w, root.y + root.h] : [Math.min(n.x, n.end[0]), Math.min(n.y, n.end[1] - 6), Math.max(n.x + n.w, n.end[0]), Math.max(n.y + n.h, n.end[1] + 6)];
    x0 = Math.min(x0, n.r[0]); y0 = Math.min(y0, n.r[1]); x1 = Math.max(x1, n.r[2]); y1 = Math.max(y1, n.r[3]);
  }
  M.box = [x0, y0, x1, y1];
}
function corner(list, s, v, start) {
  const R = 18, Q = 12; let cur = v * start;
  list.forEach((a, k) => {
    const u = 8 + (list.length - 1 - k) * 9;
    if (a.kind === 'goal') {      // a goal without a part of life hangs on the middle itself
      const [t, b] = above(a), y = v < 0 ? cur - 26 - b : cur + 26 - t, inner = u + R + 6, end = s * (inner + a.w + 14);
      line(a, `M${r(s * u)} ${r(v * start)}V${r(y - v * R)}Q${r(s * u)} ${r(y)} ${r(s * (u + R))} ${r(y)}H${r(end)}`, end, y); name(a, s, inner, y - 6 - a.h);
      if (a.kids.length) sideways(a.kids, end, y, s, reach(a));
      cur = v < 0 ? y + t : y + b; return;
    }
    const y = cur + v * ((k ? 26 : 34) + a.h + 6), n = a.kids.length, inner = u + R + 6, far = Math.max(u + R + 18 + n * 9 + 14, inner + a.w + 14);
    line(a, `M${r(s * u)} ${r(v * start)}V${r(y - v * R)}Q${r(s * u)} ${r(y)} ${r(s * (u + R))} ${r(y)}H${r(s * far)}`, s * far, y);
    name(a, s, inner, v < 0 ? y + 8 : y - 8 - a.h);   // under the line at the top and above it at the bottom, out of the way of the goals
    cur = y + v * 4;
    a.kids.forEach((g, i) => {
      const gx = u + R + 18 + (n - 1 - i) * 9, [t, b] = above(g), gap = i ? 12 : 16, gy = v < 0 ? cur - gap - b : cur + gap - t, end = s * Math.max(gx + Q + 6 + g.w + 14, far + 22);
      line(g, `M${r(s * gx)} ${r(y)}V${r(gy - v * Q)}Q${r(s * gx)} ${r(gy)} ${r(s * (gx + Q))} ${r(gy)}H${r(end)}`, end, gy); name(g, s, gx + Q + 6, gy - 6 - g.h);
      if (g.kids.length) sideways(g.kids, end, gy, s, reach(g));
      cur = v < 0 ? gy + t : gy + b;
    });
  });
}

/* ---------- The camera ---------- */
const low = () => dock.hidden ? 14 : dock.offsetHeight + 20;
function eye() {
  const c = M.cam; mw.style.transform = `translate(${R3(c.x)}px,${R3(c.y)}px) scale(${R3(c.k)})`;
  if (M.box) { const [x0, y0, x1, y1] = M.box; $('b-fit').hidden = x0 * c.k + c.x > -2 && y0 * c.k + c.y > -2 && x1 * c.k + c.x < mp.clientWidth + 2 && y1 * c.k + c.y < mp.clientHeight + 2; }
}
function look(ids, max = 1) {     // the camera that shows these nodes between the title and the panel below
  const W = mp.clientWidth, H = mp.clientHeight, top = M.add ? $('madd').offsetHeight + 12 : 66, foot = M.add ? H * .42 : low(), l = ids.map(id => M.node.get(id)).filter(Boolean);
  if (!l.length) return null;
  const x0 = Math.min(...l.map(n => n.r[0])), y0 = Math.min(...l.map(n => n.r[1])), x1 = Math.max(...l.map(n => n.r[2])), y1 = Math.max(...l.map(n => n.r[3])), room = Math.max(80, H - top - foot);
  const k = Math.max(.3, Math.min(max, (W - 32) / (x1 - x0), room / (y1 - y0)));
  return {k, x: W / 2 - (x0 + x1) / 2 * k, y: top + room / 2 - (y0 + y1) / 2 * k};
}
const whole = () => look(M.list.map(n => n.id));
function nudge(id) {              // moves the camera only if the node is hidden or under the panel
  const n = M.node.get(id); if (!n?.r) return null;
  const c = {...M.cam}, W = mp.clientWidth, H = mp.clientHeight - low(), [x0, y0, x1, y1] = n.r.map((v, i) => v * c.k + (i % 2 ? c.y : c.x));
  c.x += Math.max(0, 12 - x0) - Math.max(0, x1 + 12 - W); c.y += Math.max(0, 64 - y0) - Math.max(0, y1 + 8 - H); return c;
}
function fly(cam, ms) {
  cancelAnimationFrame(M.raf); M.own = false; cam ||= M.aim; if (!cam) return eye(); M.aim = cam;
  const c = {...M.cam}, t0 = performance.now(), mix = (a, b, e) => a + (b - a) * e;
  const step = now => { const k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, e = 1 - (1 - k) ** 3; if (M.own) return; M.cam = {x: mix(c.x, cam.x, e), y: mix(c.y, cam.y, e), k: mix(c.k, cam.k, e)}; eye(); if (k < 1) M.raf = requestAnimationFrame(step); else M.aim = null; };
  step(ms ? t0 : t0 + 1);
}
export const mapOn = () => document.body.dataset.v === 'map' || (document.body.dataset.l === 'map' && innerWidth >= 960);

/* ---------- Drawing ---------- */
const make = (kind, to) => { const e = document.createElementNS('http://www.w3.org/2000/svg', kind); $(to).append(e); return e; };
export function drawMap() {
  if (blank() || !mp.clientWidth) return;
  paint($('m-name'), planName());
  if (M.plan !== S.plan) { M.plan = S.plan; M.seen = false; M.sel = ''; M.add = ''; $('madd').hidden = true; M.open.clear(); M.shut.clear(); }
  if (!openPlan()) { mw.style.visibility = 'hidden'; dock.hidden = true; $('b-all').hidden = $('b-fit').hidden = true; return; } mw.style.visibility = '';
  if (!S.T.areas.length && !S.T.goals.length) M.sel = 'root';
  const root = branches(), list = [], held = M.anchor && M.node.get(M.anchor)?.r ? {id: M.anchor, x: M.node.get(M.anchor).x, y: M.node.get(M.anchor).y} : null; M.anchor = '';
  (function walk(n, up) { n.up = up; list.push(n); n.kids.forEach(k => walk(k, n)); })(root, null);
  const was = M.node; M.list = list; M.node = new Map(list.map(n => [n.id, n]));
  for (const [id, e] of M.el) if (!M.node.has(id)) { e.remove(); M.el.delete(id); for (const s of M.svg.get(id) || []) s.remove(); M.svg.delete(id); }
  const todo = [];
  list.forEach((n, i) => {
    let e = M.el.get(n.id);
    if (!e) { e = document.createElement('div'); e.id = 'm' + n.id; M.el.set(n.id, e); if (n.up) M.svg.set(n.id, [make('path', 'm-base'), make('path', 'm-done'), make('circle', 'm-dots')]); }
    e.className = `n ${CLS[n.kind]}${n.kind === 'task' && isLate(n.it, S.today) ? ' late' : ''}`; n.el = e; const same = !paint(e, face(n)) && !M.refit && was.get(n.id); if (same) { n.w = same.w; n.h = same.h; } else todo.push(n);
    if (mn.children[i] !== e) mn.insertBefore(e, mn.children[i] || null);
  });
  M.refit = false; measure(todo); plot(root);
  if (M.sel && !M.node.has(M.sel)) M.sel = '';
  const lit = new Set(); if (M.sel && M.sel !== 'root') { for (let n = M.node.get(M.sel); n; n = n.up) lit.add(n.id); (function walk(n) { lit.add(n.id); n.kids.forEach(walk); })(M.node.get(M.sel)); }
  for (const n of list) {
    const dark = lit.size > 0 && !lit.has(n.id), t = n.kind === 'task' ? n.it : null, p = share(n), dk = dark ? 'dk' : '';
    n.el.className = `n ${CLS[n.kind]}${n.s < 0 ? ' l' : ''}${n.id === M.sel ? ' on' : ''}${dark ? ' dk' : ''}${t && tp(t) >= 1 ? ' done' : ''}${t && isLate(t, S.today) ? ' late' : ''}`;
    n.el.style.transform = `translate(${R3(n.x)}px,${R3(n.y)}px)`;
    if (!n.up) continue;
    const [base, done, end] = M.svg.get(n.id), w = WIDTH[n.kind], folded = n.n > 0 && !n.kids.length;
    for (const e of [base, done]) { e.setAttribute('d', n.d); e.setAttribute('stroke-width', w); e.setAttribute('class', dk); }
    done.setAttribute('pathLength', 1); done.style.strokeDasharray = `${R3(p)} 2`; done.style.display = p ? '' : 'none';
    end.setAttribute('r', folded ? 4.5 : 0); end.setAttribute('cx', R3(n.end[0])); end.setAttribute('cy', R3(n.end[1])); end.setAttribute('class', dk || (p >= 1 ? 'full' : ''));
  }
  if (held && M.node.has(held.id)) { const n = M.node.get(held.id), c = M.cam; M.cam = {...c, x: c.x + (held.x - n.x) * c.k, y: c.y + (held.y - n.y) * c.k}; }
  $('b-all').hidden = !S.T.goals.length; $('b-all').textContent = S.T.goals.some(g => !M.open.has(g.id)) ? 'Unfold all' : 'Fold all';
  drawDock();
  const want = M.want; M.want = null;
  if (!M.seen) { if (mapOn()) M.seen = true; return fly(whole(), 0); }
  let cam = null;
  if (want === 'all') cam = whole(); else if (typeof want === 'string') cam = nudge(want); else if (want) { const all = whole(); cam = all.k >= .9 && !M.add ? all : look(want); }
  fly(cam, still.matches || !mapOn() ? 0 : 300);
}
function measure(todo) {          // names keep to their widest line, so that lines end where names end
  const spans = todo.flatMap(n => { const t = n.el.querySelector('.nb>span'); return t ? [t] : []; }); for (const t of spans) t.style.width = '';
  const w = spans.map(t => { const g = document.createRange(); g.selectNodeContents(t); return Math.ceil(g.getBoundingClientRect().width / M.cam.k + .5); });
  spans.forEach((t, i) => { t.style.width = w[i] + 'px'; });
  for (const n of todo) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
}
function drawDock() {
  const n = M.node.get(M.sel), i = n?.it, act = (label, a, id = '', cls = 'w') => `<button class="${cls}" data-do="${a}" data-id="${esc(id)}"${a === 'edit' ? ` data-kind="${n.kind}"` : ''}>${label}</button>`;
  if (!n || M.add) { dock.hidden = true; return; }
  const T = S.T, [name, info, buttons] = n.kind === 'root' ? [openPlan().title, `${T.areas.length} ${T.areas.length === 1 ? 'part' : 'parts'} of life, ${many(T.goals.length, 'goal')}`, act('Add a part of life', 'madd', '', 'btn') + (T.areas.length ? '' : act('Add a goal', 'addgoal'))]
    : n.kind === 'area' ? [i.name, `${P(mean(i.goals))}, ${many(i.goals.length, 'goal')}`, act('Add a goal', 'madd', '', 'btn') + act('Edit', 'area', i.id)]
    : n.kind === 'goal' ? [i.title, `${P(i.p)}, ${says(i, S.today)}`, act('Add a sub-goal', 'madd', '', 'btn') + act('Open', 'open', i.id)]
    : n.kind === 'sub' ? [i.title, `${span(i.start, i.end, M3)}, ${count(i.tasks)}`, act('Add a task', 'madd', '', 'btn') + act('Edit', 'edit', i.id)]
    : [i.title, status(i, S.today), (i.type === 'number' ? act('Log progress', 'log', i.id, 'btn') : act(i.done ? 'Not done after all' : 'Mark as done', 'flip', i.id, 'btn')) + act('Edit', 'edit', i.id)];
  dock.hidden = false; paint(dock, `<b>${esc(name)}</b><span class="sm">${esc(info)}</span><div class="r">${buttons}</div>`);
}

/* ---------- Choosing, unfolding and adding ---------- */
function tap(id) {
  const n = M.node.get(id); if (!n) return;
  const open = n.kids.length > 0, was = M.sel === id; M.anchor = id;
  if (n.n && n.kind !== 'root' && (!open || was)) {        // first tap unfolds and selects, a second tap folds again
    const set = n.kind === 'area' ? M.shut : M.open, put = n.kind === 'area' ? open : !open;
    put ? set.add(id) : set.delete(id); M.sel = id;
    M.want = open ? (M.open.size ? id : 'all') : [id, ...(n.kind === 'area' ? n.it.goals : n.kind === 'goal' ? n.it.subs : n.it.tasks).map(k => k.id)];
  } else { M.sel = was ? '' : id; M.want = M.sel || null; }
  drawMap();
}
function quick(title) {           // adds a child to the chosen node, with dates that can be changed later
  const n = M.node.get(M.add), i = n.it, now = soonest(S.today), p = openPlan(), said = `added “${title}”`;
  const add = (kind, d) => { M.want = [M.add, ...n.kids.map(k => k.id)]; const id = newId(kind); M.want.push(id); commit([{id, space: p.space, set: clean({...d, kind, title, plan: p.id, made: Date.now()}, S.today)}], said); };
  if (n.kind === 'root') { const t = title.slice(0, 40); if (S.T.area[t]) return; M.want = 'all'; commit(settle(S.T, t), said); }
  else if (n.kind === 'area') { M.shut.delete(n.id); add('goal', {area: i.name, start: now, end: addMonths(now, 11)}); }
  else if (n.kind === 'goal') { M.open.add(n.id); const end = im(i.b - 1), a = im(i.a); add('sub', {goal: i.id, start: end >= now && now > a ? now : a, end, weight: 1}); }
  else { M.open.add(n.id); add('task', {type: 'once', sub: i.id}); }
}
export function stopAdding() { M.add = ''; $('madd').hidden = true; M.want = M.sel || null; drawMap(); }
export const mapDo = {
  fit: () => { M.want = 'all'; drawMap(); },
  unfoldall: () => { const all = S.T.goals.every(g => M.open.has(g.id)); M.open.clear(); M.shut.clear(); if (!all) for (const g of S.T.goals) { M.open.add(g.id); for (const s of g.subs) M.open.add(s.id); } M.sel = ''; M.want = 'all'; drawMap(); },
  madd: () => {
    const n = M.node.get(M.sel); if (!n) return;
    M.add = M.sel; if (n.n && !n.kids.length) (n.kind === 'area' ? M.shut.delete(n.id) : M.open.add(n.id));
    $('q-l').textContent = n.kind === 'root' ? 'New part of life' : `New ${{area: 'goal', goal: 'sub-goal', sub: 'task'}[n.kind]} in ${n.kind === 'area' ? n.it.name : n.it.title}`;
    $('madd').hidden = false; $('q').value = ''; $('q').focus(); M.want = [n.id, ...n.kids.map(k => k.id)]; drawMap();
  },
  qsave: () => { const t = $('q').value.trim(); if (t) quick(t); $('q').value = ''; $('q').focus(); }, qend: stopAdding
};
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mapDo.qsave(); } if (e.key === 'Escape') stopAdding(); });

/* ---------- Fingers, mouse and wheel ---------- */
const fingers = new Map(); let hold = null, swam = false, drift = 0, speed = {x: 0, y: 0, t: 0};
export const dragged = e => swam && mp.contains(e);
const pos = e => { const q = mp.getBoundingClientRect(); return {x: e.clientX - q.left, y: e.clientY - q.top}; };
function grip() {                 // remembers where the fingers and the camera are when a gesture starts or changes
  const f = [...fingers.values()], c = M.cam;
  if (f.length === 1) hold = {x: f[0].x, y: f[0].y, cx: c.x, cy: c.y};
  else if (f.length > 1) { const x = (f[0].x + f[1].x) / 2, y = (f[0].y + f[1].y) / 2; hold = {d: Math.max(20, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y)), k: c.k, wx: (x - c.x) / c.k, wy: (y - c.y) / c.k}; }
}
const zoomAt = (k, x, y, wx, wy) => { k = Math.min(2.2, Math.max(.3, k)); M.cam = {k, x: x - wx * k, y: y - wy * k}; eye(); };
mp.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button) return;
  cancelAnimationFrame(drift); M.own = true; M.aim = null; if (!fingers.size) swam = false;
  fingers.set(e.pointerId, pos(e)); speed = {x: 0, y: 0, t: e.timeStamp}; grip();
});
mp.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  const was = fingers.get(e.pointerId), p = pos(e); fingers.set(e.pointerId, p);
  if (fingers.size > 1) {
    const f = [...fingers.values()], x = (f[0].x + f[1].x) / 2, y = (f[0].y + f[1].y) / 2;
    swam = true; zoomAt(hold.k * Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) / hold.d, x, y, hold.wx, hold.wy); return;
  }
  const dx = p.x - hold.x, dy = p.y - hold.y;
  if (!swam) { if (Math.hypot(dx, dy) < 8) return; swam = true; mp.setPointerCapture(e.pointerId); mp.classList.add('drag'); }
  const dt = Math.max(1, e.timeStamp - speed.t); speed = {x: .6 * speed.x + .4 * (p.x - was.x) / dt, y: .6 * speed.y + .4 * (p.y - was.y) / dt, t: e.timeStamp};
  M.cam = {...M.cam, x: hold.cx + dx, y: hold.cy + dy}; eye();
});
const lift = e => {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size) return grip();
  mp.classList.remove('drag');
  if (!swam || e.timeStamp - speed.t > 60 || still.matches) return;
  let v = {x: speed.x * 16, y: speed.y * 16};
  const go = () => { v = {x: v.x * .93, y: v.y * .93}; M.cam = {...M.cam, x: M.cam.x + v.x, y: M.cam.y + v.y}; eye(); if (Math.hypot(v.x, v.y) > .3) drift = requestAnimationFrame(go); };
  drift = requestAnimationFrame(go);
};
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
mp.addEventListener('wheel', e => {
  e.preventDefault(); cancelAnimationFrame(drift); M.own = true; M.aim = null; const p = pos(e), c = M.cam;
  if (e.ctrlKey || (!e.deltaX && Math.abs(e.deltaY) >= 80)) zoomAt(c.k * Math.exp(-e.deltaY / (e.ctrlKey ? 240 : 700)), p.x, p.y, (p.x - c.x) / c.k, (p.y - c.y) / c.k);
  else { M.cam = {...c, x: c.x - e.deltaX, y: c.y - e.deltaY}; eye(); }
}, {passive: false});
mp.addEventListener('click', e => {
  if (swam) { swam = false; e.preventDefault(); return; }
  const b = e.target.closest('[data-n]'); if (b) return tap(b.dataset.n);
  if (!e.target.closest('.n') && M.sel) { M.sel = ''; drawMap(); }
});
mn.addEventListener('focusin', e => { if (!e.target.matches(':focus-visible') || fingers.size) return; const c = nudge(e.target.closest('.n').id.slice(1)); if (c) fly(c, still.matches ? 0 : 200); });
let width = 0; new ResizeObserver(() => { if (mp.clientWidth && Math.abs(mp.clientWidth - width) > 1) { width = mp.clientWidth; M.want = 'all'; drawMap(); } }).observe(mp);
export const refitMap = () => { M.refit = true; M.want = 'all'; drawMap(); };
