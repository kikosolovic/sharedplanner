// Everything that is read and written, with two versions underneath: Firestore, and a demo that lives in memory.
import { firebaseConfig, people } from '../config.js';
import { clean, cleanPlan, cleanMedia, build, iso, okD, inside, readBackup, remap, addDays } from './rules.js';

export { people };
const query0 = new URLSearchParams(location.search);
export const demo = query0.has('demo');
const emulator = query0.has('emulator') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const realToday = () => demo && okD(query0.get('today') || '') ? query0.get('today') : iso(new Date());

export const S = {                // what is on screen right now
  phase: 'wait',                  // wait, out (signed out), stranger, lost, ready
  today: realToday(), uid: '', email: '',
  plans: new Map(), items: new Map(),               // id -> {id, space, ...}
  trees: new Map(), plan: '', T: build([], realToday()), all: {goal: {}, sub: {}, task: {}},
  offline: false, waiting: 0, refresh() {}, warn() {}
};
export const spaceOf = shared => shared ? 'shared' : S.uid;
export const other = () => Object.keys(people).find(u => u !== S.uid);
export const nameOf = uid => people[uid] || 'Someone';
export const locate = id => S.items.has(id) ? {col: 'items', d: S.items.get(id)} : S.plans.has(id) ? {col: 'plans', d: S.plans.get(id)} : null;
export const livePlans = () => [...S.plans.values()].filter(p => !p.gone).sort((a, b) => a.order - b.order || a.made - b.made);
export const openPlan = () => { const p = S.plans.get(S.plan); return p && !p.gone ? p : null; };
export const itemsOf = plan => [...S.items.values()].filter(d => d.plan === plan);
export const keep = {             // small settings of this phone
  get: (k, or = '') => { try { return localStorage.getItem('planner-' + k) ?? or; } catch { return or; } },
  set: (k, v) => { try { localStorage.setItem('planner-' + k, v); } catch {} }
};

export function trees() {         // one tree for each plan, and one index over all of them
  if (!openPlan()) { const l = livePlans(); S.plan = (l.find(p => p.id === keep.get('plan')) || l.find(p => !p.archived) || l[0])?.id || ''; }
  const by = new Map(livePlans().map(p => [p.id, []]));
  for (const d of S.items.values()) if (!d.gone) by.get(d.plan)?.push(d);
  S.trees = new Map([...by].map(([id, l]) => [id, build(l, S.today)]));
  S.T = S.trees.get(S.plan) || build([], S.today);
  S.all = {goal: {}, sub: {}, task: {}};
  for (const T of S.trees.values()) for (const k of ['goal', 'sub', 'task']) Object.assign(S.all[k], T[k]);
}

/* ---------- Changing things. Only the fields that changed are written, never a whole item again ---------- */
const NOW = Symbol('server time');
class Add { constructor(n) { this.n = n; } }
export const trail = [];          // how to take back each change made since the app was opened
let back = null;                  // the version underneath

// An operation is {id, set, space, col} for something new, {id, up, inc} for changed fields, or {id, del: 1}.
export function send(ops, did = '') {
  const out = [], at = Date.now();
  for (const o of ops) {
    const was = locate(o.id), col = o.col || was?.col || 'items', space = o.space || was?.d.space, map = S[col];
    if (!space || (!was && !o.set)) continue;
    const mark = col === 'items' ? {by: S.uid, did: did || (o.set ? 'added' : o.up?.gone ? 'deleted' : 'changed')} : {}, now = col === 'items' ? {at: NOW} : {};
    if (o.del) { map.delete(o.id); out.push({space, col, id: o.id, del: 1}); continue; }
    if (o.set) { const {id, space: s, ...d} = o.set; map.set(o.id, {...d, ...mark, ...(col === 'items' && {at}), id: o.id, space}); out.push({space, col, id: o.id, set: {...d, ...mark, ...now}}); continue; }
    const inc = Object.entries(o.inc || {}), up = {...o.up};
    map.set(o.id, {...was.d, ...up, ...Object.fromEntries(inc.map(([k, n]) => [k, Math.round(((was.d[k] || 0) + n) * 1e4) / 1e4])), ...mark, ...(col === 'items' && {at})});
    out.push({space, col, id: o.id, up: {...up, ...Object.fromEntries(inc.map(([k, n]) => [k, new Add(n)])), ...mark, ...now}});
  }
  S.refresh();
  return out.length ? push(() => back.batch(out)) : Promise.resolve();
}
export function commit(ops, what, did = '') {   // every change goes through here, so every change can be taken back
  if (!ops.length) return;
  const undo = ops.map(o => {
    const was = locate(o.id); if (!was) return {id: o.id, added: 1};
    return {id: o.id, up: Object.fromEntries(Object.keys(o.up || {}).map(k => [k, was.d[k]])), inc: Object.fromEntries(Object.entries(o.inc || {}).map(([k, n]) => [k, -n]))};
  });
  remember(what, () => {          // only the fields this change touched go back
    const added = new Set(undo.filter(o => o.added).map(o => o.id)), t = Date.now(), list = [...S.items.values()], out = [];
    for (const o of undo) {
      if (!locate(o.id)) continue;
      if (!o.added) { out.push(o); continue; }
      const more = inside(o.id, list).filter(d => !d.gone && !added.has(d.id));   // someone put things in it since: keep them in the trash
      if (more.length) out.push(...[o.id, ...more.map(d => d.id)].map(id => ({id, up: {gone: t}}))); else out.push({id: o.id, del: 1});
    }
    send([...new Map(out.map(o => [o.id, o])).values()]); movePictures(undo);
  });
  const done = send(ops, did); movePictures(ops);
  return done;
}
export function remember(what, undo) { trail.push({what, undo}); if (trail.length > 50) trail.shift(); }
export const undo = () => trail.pop()?.undo();
export function erase(ids) {      // moves these and everything inside them to the trash, all with the same time
  const list = [...S.items.values()], all = new Set(ids); for (const id of ids) for (const d of inside(id, list)) if (!d.gone) all.add(d.id);
  const t = Date.now(); return [...all].map(id => ({id, up: {gone: t}}));
}
export function putBack(id) {     // with everything that was deleted along with it, and whatever it needs to stand in
  const d = locate(id).d, ids = new Set([id, ...inside(id, S.items.values()).filter(x => x.gone === d.gone).map(x => x.id)]);
  for (let up = d; up;) { const p = locate(up.kind === 'sub' ? up.goal : up.kind === 'task' ? up.sub : up.kind ? up.plan : '')?.d; if (p?.gone) ids.add(p.id); up = p; }
  commit([...ids].map(id => ({id, up: {gone: 0}})), `put back “${d.title}”`);
}
async function movePictures(ops) {  // a goal that moves to another plan takes its photos along
  const l = ops.filter(o => o.up?.plan && locate(o.id)?.d.pics > 0);
  for (const o of l) { const {space} = locate(o.id).d; for (const m of await mediaOf(space, o.id).catch(() => [])) push(() => back.batch([{space, col: 'media', id: m.id, up: {plan: o.up.plan}}])); }
}

/* ---------- What isn't sent yet ---------- */
let slow = 0;
async function push(job) {
  S.waiting++; if (!slow) slow = setTimeout(S.refresh, 4000);
  try { await job(); }
  catch (e) { console.error(e); S.warn(e?.code === 'resource-exhausted' ? 'Today’s free limit is used up. Changes are sent tomorrow.' : 'A change couldn’t be saved and was taken back.'); throw e; }
  finally { if (!--S.waiting) { clearTimeout(slow); slow = 0; S.refresh(); } }
}
export const quiet = p => p?.catch?.(() => {});
export const unsent = () => (S.waiting > 0 || back?.pending?.()) && (S.offline || !navigator.onLine);

/* ---------- Photos and videos. Never listened to, only fetched when they are shown ---------- */
const shelf = new Map();          // item id -> its photos, as last fetched
export const forget = item => shelf.delete(item);
const tidy = l => l.map(m => ({...cleanMedia(m.data), id: m.id, space: m.space}));
export function mediaOf(space, item) {
  if (!shelf.has(item)) { const p = back.list(space, 'media', {where: [['item', '==', item]]}).then(l => tidy(l).filter(m => !m.gone).sort((a, b) => a.made - b.made)); shelf.set(item, p); p.catch(() => shelf.delete(item)); }
  return shelf.get(item);
}
export const mediaPage = (space, plan, after) => back.list(space, 'media', {where: [['plan', '==', plan]], order: ['made', 'desc'], limit: 60, after}).then(tidy);
export const mediaGone = async () => (await Promise.all(['shared', S.uid].map(s => back.list(s, 'media', {where: [['gone', '>', 0]]})))).flatMap(tidy).sort((a, b) => b.gone - a.gone);
export const used = async () => (await Promise.all(['shared', S.uid].map(s => back.sum(s, 'media', 'size')))).reduce((a, b) => a + b, 0);
const CHUNK = 900000;
export function addMedia(item, meta, file) {     // the chunks first and the media document last, so that nobody ever sees half a file
  const {space, plan, title} = S.items.get(item), id = newMediaId(), n = file ? Math.ceil(file.length / CHUNK) : 0;
  const m = {plan, item, type: meta.type, thumb: meta.thumb || null, size: (file?.length || 0) + (meta.thumb?.length || 0), n, secs: meta.secs || 0, url: meta.url || '', caption: meta.caption || '', made: Date.now(), gone: 0, by: S.uid};
  const jobs = []; for (let i = 0; i < n; i++) jobs.push(push(() => back.batch([{space, col: 'chunks', id: `${id}_${i}`, set: {data: file.slice(i * CHUNK, (i + 1) * CHUNK)}}])));
  jobs.push(push(() => back.batch([{space, col: 'media', id, set: m}])));
  forget(item); jobs.push(send([{id: item, inc: {pics: 1}}]));
  const photo = {...m, id, space}; remember(`added a ${m.type} to “${title}”`, () => dropMedia(photo));
  return Promise.all(jobs);
}
const newMediaId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
function flip(m, gone) {
  forget(m.item); const had = !!m.gone; m.gone = gone;
  quiet(push(() => back.batch([{space: m.space, col: 'media', id: m.id, up: {gone}}])));
  if (had !== !!gone && S.items.has(m.item)) quiet(send([{id: m.item, inc: {pics: gone ? -1 : 1}}])); else S.refresh();
}
export const dropMedia = m => flip(m, Date.now());
export const backMedia = m => flip(m, 0);
export const caption = (m, text) => { m.caption = text; forget(m.item); quiet(push(() => back.batch([{space: m.space, col: 'media', id: m.id, up: {caption: text}}]))); };
export async function loadFile(m) {               // from the copy on this phone if it is there
  const parts = await Promise.all(Array.from({length: m.n}, (_, i) => back.get(m.space, 'chunks', `${m.id}_${i}`)));
  if (parts.some(p => !p?.data)) throw new Error('A part of the file is missing');
  return new Blob(parts.map(p => p.data), {type: m.type === 'video' ? 'video/mp4' : 'image/jpeg'});
}

/* ---------- Deleting for good ---------- */
const chunksOf = m => Array.from({length: m.n}, (_, i) => ({space: m.space, col: 'chunks', id: `${m.id}_${i}`, del: 1}));
export async function wipeMedia(l) { for (const m of l) { await back.batch([...chunksOf(m), {space: m.space, col: 'media', id: m.id, del: 1}]); forget(m.item); } }
export async function wipe(before) {              // everything that was put in the trash before this time
  const late = d => d.gone && d.gone < before, plans = [...S.plans.values()].filter(late), dead = new Set(plans.map(p => p.id)), items = [...S.items.values()].filter(d => late(d) || dead.has(d.plan));
  const media = (await mediaGone()).filter(late);
  for (const p of plans) media.push(...tidy(await back.list(p.space, 'media', {where: [['plan', '==', p.id]]})));
  for (const d of items) if (d.pics > 0 && !dead.has(d.plan)) media.push(...tidy(await back.list(d.space, 'media', {where: [['item', '==', d.id]]})));
  await wipeMedia([...new Map(media.map(m => [m.id, m])).values()]);
  if (plans.length + items.length) { trail.length = 0; await send([...items, ...plans].map(d => ({id: d.id, del: 1}))); }
}

/* ---------- Moving a plan between shared and only me: copy, check, and only then delete ---------- */
export async function movePlan(id, shared, say = () => {}) {
  const p = S.plans.get(id), from = p.space, to = spaceOf(shared), look = () => JSON.stringify([S.plans.get(id), itemsOf(id)].flat().map(d => ({...d, at: 0})).sort((a, b) => a.id < b.id ? -1 : 1));
  if (S.offline || !navigator.onLine) throw new Error('This needs a connection. Try again when the phone is online.');
  const before = look(), items = itemsOf(id), next = 'p' + newMediaId(), copy = remap(items, next), ids = new Map(copy.map(c => [c.old, c.id]));
  const media = (await back.list(from, 'media', {where: [['plan', '==', id]], server: true})), made = [];
  try {
    for (const [k, m] of media.entries()) {
      say(`Copying photos and videos: ${k + 1} of ${media.length}`);
      const nid = newMediaId(), n = m.data.n || 0;
      for (let i = 0; i < n; i++) { const c = await back.get(from, 'chunks', `${m.id}_${i}`); if (!c?.data) throw new Error('A photo or video couldn’t be read, so nothing was moved.'); made.push({space: to, col: 'chunks', id: `${nid}_${i}`}); await back.batch([{...made.at(-1), set: {data: c.data}}]); }
      made.push({space: to, col: 'media', id: nid}); await back.batch([{...made.at(-1), set: {...m.data, plan: next, item: ids.get(m.data.item) ?? m.data.item}}]);
      if (await back.countChunks(to, nid) !== n) throw new Error('A photo or video didn’t arrive, so nothing was moved.');
    }
    say('Copying the plan');
    const {id: _, space: __, ...plan} = p; made.push({space: to, col: 'plans', id: next}, ...copy.map(c => ({space: to, col: 'items', id: c.id})));
    await send([...copy.map(c => ({id: c.id, space: to, set: c.set})), {id: next, col: 'plans', space: to, set: plan}]);
    say('Checking that everything arrived');
    const [a, b] = await Promise.all(['items', 'media'].map(c => back.list(to, c, {where: [['plan', '==', next]], server: true})));
    if (a.length !== items.length || b.length !== media.length) throw new Error('Not everything arrived, so nothing was moved.');
    if (look() !== before) throw new Error('The plan was changed while it was being copied. Nothing was moved, so try again.');
  } catch (e) {
    for (const m of made) { S[m.col]?.delete?.(m.id); } S.refresh();
    for (let i = 0; i < made.length; i += 400) await back.batch(made.slice(i, i + 400).map(m => ({...m, del: 1}))).catch(() => {});
    throw e;
  }
  if (S.plan === id) { S.plan = next; keep.set('plan', next); }
  trail.length = 0; shelf.clear();
  await send([...items.map(d => ({id: d.id, del: 1})), {id, del: 1}]);
  await wipeMedia(tidy(media));
  return next;
}

/* ---------- What both versions hand over ---------- */
function take(space, col, list) { // [{id, data}] to put in, [{id}] without data to take out
  for (const {id, data} of list) {
    const c = data && (col === 'items' ? clean(data, S.today) : cleanPlan(data));
    if (c) S[col].set(id, {...c, id, space}); else if (S[col].get(id)?.space === space) S[col].delete(id);
  }
}

/* ---------- The demo: the sample in memory, without Firebase or sign-in ---------- */
async function startDemo() {
  const box = new Map(), key = (s, c, id) => `${s}/${c}/${id}`; S.uid = Object.keys(people)[0]; S.email = 'demo';
  back = {
    async batch(ops) {
      for (const o of ops) {
        const k = key(o.space, o.col, o.id); if (o.del) { box.delete(k); continue; }
        const was = o.set ? {} : box.get(k); if (!was) throw new Error('not-found ' + k);
        const d = {...was}; for (const [f, v] of Object.entries(o.set || o.up)) d[f] = v === NOW ? Date.now() : v instanceof Add ? (d[f] || 0) + v.n : v; box.set(k, d);
      }
    },
    async list(space, col, q) {
      let l = [...box].filter(([k]) => k.startsWith(`${space}/${col}/`)).map(([k, data]) => ({id: k.split('/')[2], space, data})).filter(({data}) => (q.where || []).every(([f, op, v]) => op === '==' ? data[f] === v : data[f] > v));
      if (q.order) l.sort((a, b) => b.data[q.order[0]] - a.data[q.order[0]]); if (q.after != null) l = l.filter(m => m.data.made < q.after); return q.limit ? l.slice(0, q.limit) : l;
    },
    get: async (s, c, id) => box.get(key(s, c, id)), sum: async (s, c, f) => [...box].filter(([k]) => k.startsWith(`${s}/${c}/`)).reduce((a, [, d]) => a + (d[f] || 0), 0),
    countChunks: async (s, id) => [...box.keys()].filter(k => k.startsWith(`${s}/chunks/${id}_`)).length
  };
  S.phase = 'ready';
  if (query0.get('demo') === 'empty') return S.refresh();
  const [p] = readBackup(await (await fetch('tests/sample-backup.json')).text(), S.today);
  await send([{id: 'demo', col: 'plans', space: 'shared', set: {title: 'My life', order: 0, archived: false, made: 1, gone: 0}}, ...p.items.map(({id, ...d}) => ({id, space: 'shared', set: {...d, plan: 'demo'}}))]);
}

/* ---------- Firestore ---------- */
let F, auth, db, stops = [];
async function startFire(onUser) {
  F = await import('../vendor/firebase.js');
  const app = F.initializeApp(emulator ? {...firebaseConfig, projectId: 'demo-planner', apiKey: 'demo'} : firebaseConfig);
  auth = F.initializeAuth(app, {persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence]});
  db = F.initializeFirestore(app, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager(), cacheSizeBytes: 200 * 1024 * 1024})});
  if (emulator) { F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true}); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  const col = (s, c) => F.collection(db, 'spaces', s, c), ref = (s, c, id) => F.doc(db, 'spaces', s, c, id);
  const plain = d => { const o = {}; for (const [k, v] of Object.entries(d)) o[k] = v instanceof F.Bytes ? v.toUint8Array() : v instanceof F.Timestamp ? v.toMillis() : v; return o; };
  const wire = d => { const o = {}; for (const [k, v] of Object.entries(d)) if (v !== undefined) o[k] = v === NOW ? F.serverTimestamp() : v instanceof Add ? F.increment(v.n) : v instanceof Uint8Array ? F.Bytes.fromUint8Array(v) : v; return o; };
  const flags = new Map(), again = async (f, n = 4) => { try { return await f(); } catch (e) { if (e.code !== 'unavailable' || n < 2) throw e; await new Promise(r => setTimeout(r, 1500)); return again(f, n - 1); } };   // a mobile connection drops now and then
  back = {
    pending: () => [...flags.values()].some(f => f.pending),
    async batch(ops) {
      const jobs = [];
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(db);
        for (const o of ops.slice(i, i + 400)) { const r = ref(o.space, o.col, o.id); o.del ? b.delete(r) : o.set ? b.set(r, wire(o.set)) : b.update(r, wire(o.up)); }
        jobs.push(b.commit());
      }
      await Promise.all(jobs);
    },
    async list(space, c, q) {
      const parts = (q.where || []).map(w => F.where(...w)); if (q.order) parts.push(F.orderBy(...q.order)); if (q.after != null) parts.push(F.startAfter(q.after)); if (q.limit) parts.push(F.limit(q.limit));
      const ask = F.query(col(space, c), ...parts), s = await (q.server ? again(() => F.getDocsFromServer(ask)) : !navigator.onLine ? F.getDocsFromCache(ask) : F.getDocs(ask));
      return s.docs.map(d => ({id: d.id, space, data: plain(d.data())}));
    },
    async get(space, c, id) {
      const r = ref(space, c, id); try { const d = await F.getDocFromCache(r); if (d.exists()) return plain(d.data()); } catch {}
      const d = await again(() => F.getDoc(r)); return d.exists() ? plain(d.data()) : null;
    },
    sum: async (space, c, f) => (await F.getAggregateFromServer(col(space, c), {n: F.sum(f)})).data().n,
    countChunks: async (space, id) => (await again(() => F.getAggregateFromServer(F.query(col(space, 'chunks'), F.where(F.documentId(), '>=', id + '_'), F.where(F.documentId(), '<', id + '`')), {n: F.count()}))).data().n
  };
  F.onAuthStateChanged(auth, user => {
    for (const s of stops.splice(0)) s(); S.plans.clear(); S.items.clear(); flags.clear(); trail.length = 0; shelf.clear();
    S.uid = user?.uid || ''; S.email = user?.email || '';
    if (!user) { S.phase = 'out'; return S.refresh(); }
    if (!people[user.uid]) { S.phase = 'stranger'; return S.refresh(); }
    S.phase = 'wait'; S.refresh();
    const known = keep.get('synced-' + S.uid) === '1';   // this phone has had the whole plan before, so its own copy can be trusted
    const check = late => {
      const all = [...flags.values()]; S.offline = all.length > 0 && all.some(f => f.cache);
      if (all.length === 4 && all.every(f => !f.cache)) { keep.set('synced-' + S.uid, '1'); if (S.phase !== 'ready') { S.phase = 'ready'; onUser(); } }
      else if (all.length === 4 && known && S.phase === 'wait') { S.phase = 'ready'; onUser(); }
      else if (late && S.phase === 'wait') S.phase = 'lost';
      if (S.phase === 'lost' && all.length === 4 && all.every(f => !f.cache)) S.phase = 'ready';
      soon();
    };
    const timer = setTimeout(() => check(true), 12000); stops.push(() => clearTimeout(timer));
    for (const space of ['shared', S.uid]) for (const c of ['plans', 'items'])
      stops.push(F.onSnapshot(col(space, c), {includeMetadataChanges: true}, s => {
        take(space, c, s.docChanges().map(x => ({id: x.doc.id, data: x.type === 'removed' ? null : plain(x.doc.data({serverTimestamps: 'estimate'}))})));
        flags.set(space + c, {cache: s.metadata.fromCache, pending: s.metadata.hasPendingWrites}); check();
      }, e => { console.error(e); if (S.phase === 'wait') { S.phase = 'lost'; S.refresh(); } S.warn(e.code === 'permission-denied' ? 'The database refused this account. Its access rules may not be in place yet.' : 'Lost the connection to your plans. Close and reopen the app to carry on.'); }));
  });
}
let tick = 0; const soon = () => { tick ||= setTimeout(() => { tick = 0; S.refresh(); }, 0); };

export const signIn = (email, password) => F.signInWithEmailAndPassword(auth, email, password);
export const reset = email => F.sendPasswordResetEmail(auth, email);
export async function leave() {   // the copy on this phone goes too, but never with changes that weren't sent
  if (demo) return;
  if (S.waiting || back.pending()) { const ok = await Promise.race([F.waitForPendingWrites(db).then(() => true), new Promise(r => setTimeout(r, 5000))]); if (!ok) throw new Error('Some changes aren’t sent yet. Connect to the internet first, so that they aren’t lost.'); }
  for (const s of stops.splice(0)) s(); const uid = S.uid;
  await F.signOut(auth); await F.terminate(db); await F.clearIndexedDbPersistence(db).catch(() => {}); try { for (const k of ['synced-', 'chat-set-', 'chat-talk-']) localStorage.removeItem('planner-' + k + uid); } catch {}
  location.hash = ''; location.reload();
}
export function clearOld() { if (!demo && (S.offline || !navigator.onLine)) return; quiet(wipe(new Date(addDays(iso(new Date()), -30) + 'T00:00').getTime())); }
export const start = onReady => demo ? startDemo().then(onReady) : startFire(onReady);
