// Photos, videos and links: making them smaller, storing them, and showing them.
import { many, link } from './rules.js';
import { S, addMedia, mediaOf, mediaPage, mediaGone, dropMedia, backMedia, caption, loadFile, used, forget, quiet } from './store.js';
import { $, esc, ic, paint } from './screens.js';
import { ask } from './forms.js';

const MB = 1024 * 1024, WARN = 700 * MB, FULL = 850 * MB;
const mb = n => n < MB / 10 ? 'less than 0.1 MB' : (n / MB).toLocaleString('en-GB', {maximumFractionDigits: n < 10 * MB ? 1 : 0}) + ' MB';

/* ---------- Showing ---------- */
const got = new Map();            // item id -> {n, l}: its photos, and how many it had when they were fetched
const urls = new WeakMap(), src = m => { if (!m.thumb) return ''; if (!urls.has(m)) { let s = ''; for (let i = 0; i < m.thumb.length; i += 8192) s += String.fromCharCode(...m.thumb.subarray(i, i + 8192)); urls.set(m, 'data:image/jpeg;base64,' + btoa(s)); } return urls.get(m); };
const known = new Map();          // media id -> media, for everything on screen
const long = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function tile(m) {
  known.set(m.id, m); const name = m.caption || (m.type === 'link' ? host(m.url) : m.type === 'video' ? 'Video' : 'Photo');
  return `<button data-do="view" data-id="${m.id}" aria-label="${esc(`${m.type === 'link' ? 'Link' : m.type === 'video' ? 'Video' : 'Photo'}: ${name}`)}">${m.thumb ? `<img src="${src(m)}" alt="">` : `<span>${esc(name)}</span>`}${m.type === 'video' ? `<i>${long(m.secs)}</i>` : m.type === 'link' ? '<i>Link</i>' : ''}</button>`;
}
export function strip(d) {        // the photos of one goal, sub-goal or task, fetched the first time they are shown
  const g = got.get(d.id);
  if (d.pics < 1) return '';
  if (!g || g.n !== d.pics) { const e = {n: d.pics, l: g?.l || null}; got.set(d.id, e); if (g) forget(d.id); mediaOf(d.space, d.id).then(l => { e.l = l; }, () => { e.l ||= []; e.bad = true; }).then(() => S.refresh()); }
  const e = got.get(d.id);
  return !e.l ? '<p class="note">Loading photos</p>' : e.bad ? '<p class="note">The photos can’t be loaded right now.</p>' : `<div class="strip">${e.l.filter(m => !m.gone).map(tile).join('')}</div>`;
}
export const mediaWords = d => `<button class="w dim" id="am${d.id}" data-do="addmedia" data-id="${d.id}">Add photo or video</button><button class="w dim" id="al${d.id}" data-do="addlink" data-id="${d.id}">Add a link</button>`;

const G = {plan: '', space: '', l: null, more: false, busy: false, bad: false};
export function openGallery() { Object.assign(G, {plan: S.plan, space: S.plans.get(S.plan)?.space, l: null, more: false, bad: false}); if (G.plan) nextPage(); }
function nextPage() {
  if (G.busy) return; G.busy = true; const plan = G.plan;
  mediaPage(G.space, plan, G.l?.at(-1)?.made).then(l => { if (plan === G.plan) { G.l = [...(G.l || []), ...l]; G.more = l.length === 60; } }, e => { console.error(e); G.bad = true; }).finally(() => { G.busy = false; S.refresh(); });
}
export function gallery() {
  if (!S.plan) return '<p class="none">There is no plan yet.</p>'; if (G.plan !== S.plan) { openGallery(); }
  if (G.bad) return '<p class="none">The photos can’t be loaded right now. Check the connection.</p>'; if (!G.l) return '<p class="none">Loading</p>';
  const all = {...S.all.goal, ...S.all.sub, ...S.all.task}, l = G.l.filter(m => !m.gone && all[m.item]);
  return (l.length ? `<div class="strip">${l.map(tile).join('')}</div>` : '<p class="none">No photos or videos in this plan yet. Add them on a goal, sub-goal or task.</p>') + (G.more ? '<div class="r"><button class="w" id="ph-more" data-do="morephotos">Show more</button></div>' : '');
}
let gone = null;
export const openTrash = () => { gone = null; mediaGone().then(l => { gone = l; }, () => { gone = []; }).then(() => S.refresh()); };
export const goneMedia = () => (gone || []).some(m => m.gone) ? `<div class="tg"><h3>Photos and videos</h3></div><div class="strip">${gone.filter(m => m.gone).map(m => { known.set(m.id, m); return tile(m).replace('data-do="view"', 'data-do="putphoto"').replace('aria-label="', 'aria-label="Put back '); }).join('')}</div><p class="note">Tap one to put it back.</p>` : '';

let size = null, asked = false;   // how much of the free gigabyte is used
export function measure() { asked = true; return used().then(n => { size = n; }, () => {}).then(() => S.refresh()); }
export function storage() { if (!asked) measure(); return size === null ? 'Not known while offline.' : `Photos and videos take ${mb(size)} of the ${mb(FULL)} this app allows itself.${size > WARN ? ' It is nearly full, so delete some videos and empty the trash.' : ''}`; }

const box = $('viewer'); let shown = null, address = '';
async function view(id) {
  const m = known.get(id); if (!m) return; shown = m;
  const d = S.items.get(m.item);
  $('vw-t').textContent = m.type === 'link' ? 'Link' : m.type === 'video' ? 'Video' : 'Photo';
  $('vw-b').innerHTML = `<div class="pic" id="vw-p">${m.type === 'link' ? `<a class="btn" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Open ${esc(host(m.url))}</a>` : m.thumb ? `<img src="${src(m)}" alt="">` : ''}</div><p class="sm" id="vw-s" role="status">${m.type === 'link' ? esc(m.url) : 'Loading'}</p><div class="fld"><label for="vw-c">Caption</label><input id="vw-c" maxlength="300" autocomplete="off" value="${esc(m.caption)}"></div><div class="r">${d ? `<button class="w" data-do="whose">Go to “${esc(d.title.length > 24 ? d.title.slice(0, 24) + '…' : d.title)}”</button>` : ''}<button class="w dim" data-do="dropphoto">Delete</button></div>`;
  if (!box.open) box.showModal();
  if (m.type === 'link') return;
  try {
    const file = await loadFile(m); if (shown !== m) return; address = URL.createObjectURL(file);
    $('vw-p').innerHTML = m.type === 'video' ? `<video playsinline controls src="${address}"></video>` : `<img src="${address}" alt="${esc(m.caption || 'Photo')}">`; $('vw-s').textContent = mb(m.size);
  } catch (e) { console.error(e); if (shown === m) $('vw-s').textContent = 'The full file isn’t on this phone yet. Connect to the internet to see it.'; }
}
function unview() { if (box.open) box.close(); }
box.addEventListener('close', () => { const m = shown, c = $('vw-c')?.value.trim(); if (m && c !== undefined && c !== m.caption) caption(m, c); shown = null; $('vw-b').innerHTML = ''; if (address) URL.revokeObjectURL(address); address = ''; S.refresh(); });

/* ---------- Making smaller ---------- */
function say(text, share = null, stop = false) { $('busy').hidden = !text; $('busy-t').textContent = text; $('busy-f').style.width = (share || 0) * 100 + '%'; $('busy-b').hidden = !stop; }
export { say };
class Told extends Error {}       // a message for the person, not a bug
const fit = (w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
function draw(img, w, h, max) { const c = document.createElement('canvas'); [c.width, c.height] = fit(w, h, max); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c; }
const jpeg = async (c, q) => { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (!b) throw new Error('no picture'); return new Uint8Array(await b.arrayBuffer()); };
async function preview(img, w, h) { for (const max of [320, 240, 160]) { const c = draw(img, w, h, max); for (const q of [.75, .6, .45]) { const b = await jpeg(c, q); if (b.length <= 40000) return b; } } return null; }
async function photo(file) {
  let img; try { img = await createImageBitmap(file, {imageOrientation: 'from-image'}); }
  catch { const u = URL.createObjectURL(file); try { img = new Image(); img.src = u; await img.decode(); } catch { throw new Told('This phone can’t open that picture.'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } }
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = draw(img, w, h, 1600);
  const out = {type: 'photo', data: await jpeg(c, .8), thumb: await preview(c, c.width, c.height)}; img.close?.(); return out;
}
let running = null;
async function video(file) {
  const B = await import('../vendor/mediabunny.js'), input = new B.Input({source: new B.BlobSource(file), formats: B.ALL_FORMATS}), CANT = 'This phone can’t shrink that video. Pick a shorter one or add a link.';
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null); if (!track) throw new Told(CANT);
    let secs = await input.computeDuration(), trim; const start = Math.max(0, await input.getFirstTimestamp());
    if (secs - start > 60.5) { const a = await ask('This video is too long', `It lasts ${long(secs - start)}, and the longest is 60 seconds.`, [['first', 'Keep the first 60 seconds'], ['link', 'Add a link']]); if (a === 'link') return 'link'; if (a !== 'first') return null; trim = {start, end: start + 60}; }
    const codec = await track.getCodec(), w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), stats = await track.computePacketStats(120).catch(() => ({averagePacketRate: 30, averageBitrate: 1e9}));
    const [tw, th] = fit(w, h, 1280).map(n => Math.max(2, Math.round(n / 2) * 2)), small = codec === 'avc' && Math.max(w, h) <= 1280 && stats.averageBitrate <= 1.8e6 && stats.averagePacketRate <= 31;
    let thumb = null; try { const [cw, ch] = fit(w, h, 640), k = await new B.CanvasSink(track, {width: cw, height: ch, fit: 'contain'}).getCanvas(start + Math.min(.5, (secs - start) / 2)); if (k) thumb = await preview(k.canvas, k.canvas.width, k.canvas.height); } catch (e) { console.warn(e); }
    let data = null, mute = false;
    try {
      const output = new B.Output({format: new B.Mp4OutputFormat({fastStart: 'in-memory'}), target: new B.BufferTarget()});
      const conv = await B.Conversion.init({input, output, tracks: 'primary', trim, tags: () => ({}), showWarnings: false,
        video: small ? {codec: 'avc'} : {width: tw, height: th, fit: 'contain', codec: 'avc', quality: new B.Quality({bitrate: 1_500_000}), ...(stats.averagePacketRate > 31 && {frameRate: 30})},
        audio: async a => await a.getCodec() === 'aac' ? {codec: 'aac'} : {codec: 'aac', quality: new B.Quality({bitrate: 128_000})}});
      if (conv.isValid && conv.utilizedTracks.some(t => t.isVideoTrack())) {
        mute = conv.discardedTracks.some(d => d.track.isAudioTrack()); running = conv; conv.onProgress = p => say(`Making the video smaller: ${Math.round(p * 100)}%`, p, true);
        say('Making the video smaller', 0, true); await conv.execute(); data = new Uint8Array(output.target.buffer);
      }
    } catch (e) { if (running?.state === 'canceled') return null; console.error(e); } finally { running = null; }
    if (!data) { if (codec === 'avc' && !trim && file.size < 15 * MB) data = new Uint8Array(await file.arrayBuffer()); else throw new Told(CANT); }
    secs = trim ? 60 : secs - start;
    return {type: 'video', data, thumb, secs: Math.round(secs * 10) / 10, note: mute ? 'The video was added without its sound, which this phone can’t convert.' : ''};
  } finally { input.dispose(); }
}

/* ---------- Adding ---------- */
let target = '', working = false;
function choose(id) { if (working) return S.warn('Wait until the last one is added.'); target = id; $('pick').value = ''; $('pick').click(); }
$('pick').addEventListener('change', async e => {
  const files = [...e.target.files], id = target; if (!files.length || working) return; working = true;
  try {
    for (const [i, f] of files.entries()) {
      const nth = files.length > 1 ? `${i + 1} of ${files.length}` : '';
      try {
        say(`Checking the space left ${nth}`.trim());
        const n = navigator.onLine ? await Promise.race([used().catch(() => null), new Promise(r => setTimeout(() => r(null), 6000))]) : null; if (n !== null) size = n;
        if (size !== null && size >= FULL) throw new Told('The free space is used up. Delete some videos, then empty the trash.');
        const isVideo = f.type ? f.type.startsWith('video/') : /\.(mov|mp4|m4v|webm|3gp|mkv)$/i.test(f.name); if (!isVideo && f.type && !f.type.startsWith('image/')) throw new Told('Only photos and videos can be added.');
        say(`Making ${isVideo ? 'the video' : 'the photo'} smaller ${nth}`.trim());
        const m = await (isVideo ? video(f) : photo(f)); if (m === 'link') { say(''); addLink(id); break; } if (!m) continue;
        if (!S.items.has(id)) throw new Told('What you were adding to isn’t there any more.');
        if (size !== null && size + m.data.length > FULL) throw new Told('There isn’t enough free space for this one. Delete some videos, then empty the trash.');
        say(`Saving ${mb(m.data.length)}`); const sent = addMedia(id, m, m.data); if (size !== null) size += m.data.length; quiet(sent);
        if (navigator.onLine && !S.offline) await Promise.race([sent, new Promise(r => setTimeout(r, 90000))]).catch(() => {});
        if (m.note) S.warn(m.note); else if (size !== null && size > WARN) S.warn(`Photos and videos take ${mb(size)}. At ${mb(FULL)} no more can be added, so delete some videos and empty the trash.`);
      } catch (err) { if (!(err instanceof Told)) console.error(err); S.warn(err instanceof Told ? err.message : 'That one couldn’t be added.'); }
    }
  } finally { working = false; say(''); }
});
async function addLink(id) {
  const a = await ask('Add a link', 'For anything longer, such as a video on YouTube or in a shared album.', [['ok', 'Add']], {url: 'Address', cap: 'Caption'}, v => link(v.url) ? '' : 'Enter a web address, such as youtube.com/watch?v=…');
  if (a?.url && S.items.has(id)) quiet(addMedia(id, {type: 'link', url: link(a.url), caption: a.cap.trim()}, null));
}
export const mediaDo = {
  addmedia: d => choose(d.id), addlink: d => addLink(d.id), view: d => view(d.id), unview, morephotos: nextPage, stop: () => running?.cancel(),
  dropphoto: () => { const m = shown; if (!m) return; shown = null; unview(); dropMedia(m); },
  putphoto: d => { const m = known.get(d.id); if (m) backMedia(m); },
  whose: () => { const d = S.items.get(shown.item); unview(); document.getElementById('sheet').close(); if (!d) return; const s = d.kind === 'task' ? S.all.sub[d.sub] : d.kind === 'sub' ? d : null; mediaDo.unfold?.(s?.id); location.hash = 'goal-' + (s ? s.goal : d.id); }
};
