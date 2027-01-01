'use strict';
const $ = s => document.querySelector(s), audio = $('#audio');
const VIEWS = ['Overview','My Library','Playlists','History','Favourites','Settings'];
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('sd_' + k)) ?? d } catch { return d } };
const save = (k, v) => localStorage.setItem('sd_' + k, JSON.stringify(v));
let db, items = [], lists = load('lists', []), hist = load('hist', []);
let view = 'Overview', open = null, q = '', filter = 'all', sort = 'new', sel = new Set();
let queue = [], current = null, blobUrl = null, shuffle = false, repeat = 'off';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const byId = id => items.find(i => i.id === id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const size = n => n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const time = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
let toastTimer;
function toast(m) { $('#toast').textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').textContent = '', 3500) }

function tx(mode, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction('items', mode), r = fn(t.objectStore('items'));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const put = i => tx('readwrite', s => s.put(i));
function log(action, title) { hist.unshift({ action, title, at: Date.now() }); hist = hist.slice(0, 200); save('hist', hist) }

function parse(raw) {
  let u; try { u = new URL(raw.trim()) } catch { return null }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtube.com' || host === 'youtu.be') {
    const list = u.searchParams.get('list');
    const v = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    const ok = x => /^[\w-]{6,}$/.test(x || '');
    if (u.pathname === '/playlist' && ok(list)) return { type: 'playlist', key: 'p:' + list, ref: list, url: u.href };
    return ok(v) ? { type: 'video', key: 'v:' + v, ref: v, url: u.href } : null;
  }
  return /\.(mp3|wav|m4a|aac|flac|ogg|opus|webm)$/i.test(u.pathname) ? { type: 'url', key: u.href, url: u.href } : null;
}
async function addLink() {
  const p = parse($('#link').value);
  if (!p) return toast('Enter a YouTube video, playlist or direct audio file link.');
  if (items.some(i => i.key === p.key)) return toast('That link is already in your library.');
  const item = { ...p, id: uid(), added: Date.now(), title: $('#name').value.trim() || p.url };
  await put(item); items.push(item); log('Saved link', item.title); toast('Link saved'); render();
}
async function upload(files) {
  let n = 0;
  for (const f of files) {
    if (!f.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(f.name)) { toast(f.name + ' is not an audio file.'); continue }
    const item = { id: uid(), type: 'audio', title: f.name.replace(/\.[^.]+$/, ''), name: f.name, size: f.size, blob: f, added: Date.now() };
    try { await put(item); items.push(item); n++ } catch { toast('Could not store ' + f.name + '. Storage may be full.') }
  }
  if (n) toast(`${n} file(s) uploaded`);
  render();
}

function play(id, ids) {
  const i = byId(id); if (!i) return;
  if (i.type === 'video' || i.type === 'playlist') {
    audio.pause();
    const src = i.type === 'video' ? i.ref + '?autoplay=1' : 'videoseries?autoplay=1&list=' + i.ref;
    $('#frame').innerHTML = `<iframe src="https://www.youtube.com/embed/${src}" allow="autoplay; encrypted-media; fullscreen" title="YouTube player"></iframe>`;
    $('#yt').hidden = false; log('Opened link', i.title); return render();
  }
  closeYt();
  if (ids) queue = ids.filter(x => !['video', 'playlist'].includes(byId(x)?.type));
  current = id;
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = i.blob ? URL.createObjectURL(i.blob) : null;
  audio.src = blobUrl || i.url;
  audio.play().catch(() => toast('This browser could not play that file.'));
  $('#now').textContent = i.title; log('Played', i.title); render();
}
function closeYt() { $('#frame').innerHTML = ''; $('#yt').hidden = true }
function step(d) {
  if (!queue.length) return;
  let n = queue.indexOf(current) + d;
  if (shuffle && queue.length > 1) do n = Math.floor(Math.random() * queue.length); while (queue[n] === current);
  else if (n >= queue.length || n < 0) n = (n + queue.length) % queue.length;
  play(queue[n]);
}
audio.onended = () => {
  if (repeat === 'one') return play(current);
  if (!shuffle && repeat === 'off' && queue.indexOf(current) === queue.length - 1) return;
  step(1);
};
audio.onplay = audio.onpause = () => $('#toggle').textContent = audio.paused ? 'Play' : 'Pause';
audio.ontimeupdate = () => { $('#cur').textContent = time(audio.currentTime); $('#seek').value = audio.currentTime / audio.duration * 100 || 0 };
audio.onloadedmetadata = () => $('#dur').textContent = time(audio.duration);
$('#seek').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 100 * audio.duration };
$('#vol').oninput = e => audio.volume = e.target.value;

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000); log('Downloaded', name);
}
async function zip(files) {
  if (!files.length) return toast('No uploaded files to download.');
  if (!window.JSZip) return toast('ZIP library did not load. Check your connection.');
  const z = new JSZip(), used = new Set();
  for (const f of files) {
    let name = f.name, n = 1;
    while (used.has(name)) name = `${n++}-${f.name}`;
    used.add(name); z.file(name, f.blob);
  }
  toast('Preparing ZIP…');
  try { download(await z.generateAsync({ type: 'blob' }), 'songdrop.zip') } catch { toast('ZIP failed. Try fewer files.') }
}

const btn = (a, label, id = '', cls = '') => `<button data-a="${a}" data-id="${id}" class="${cls}">${label}</button>`;
const empty = m => `<p class="empty">${m}</p>`;
function row(i, inList) {
  const meta = i.type === 'audio' ? `${esc(i.name.split('.').pop().toUpperCase())}, ${size(i.size)}` : { video: 'YouTube video', playlist: 'YouTube playlist', url: 'Audio link' }[i.type];
  return `<div class="row">${i.blob ? `<input type="checkbox" data-sel="${i.id}" ${sel.has(i.id) ? 'checked' : ''} aria-label="Select">` : ''}
  <div class="info">${esc(i.title)}<small>${meta}</small></div>${btn('play', 'Play', i.id, i.id === current ? 'on' : '')}${btn('fav', i.fav ? '★' : '☆', i.id)}
  ${i.blob ? btn('dl', 'Download', i.id) : ''}
  ${inList ? btn('up', '↑', i.id) + btn('down', '↓', i.id) + btn('unlist', 'Remove', i.id)
    : (lists.length ? `<select data-add="${i.id}"><option value="">Add to…</option>${lists.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select>` : '') + btn('del', 'Delete', i.id)}</div>`;
}
function shown() {
  return items.filter(i => (view !== 'Favourites' || i.fav) && i.title.toLowerCase().includes(q) && (filter === 'all' || i.type === filter))
    .sort((a, b) => sort === 'az' ? a.title.localeCompare(b.title) : sort === 'old' ? a.added - b.added : b.added - a.added);
}
function list() { const s = shown(); return s.map(i => row(i)).join('') || empty(view === 'Favourites' ? 'No matching favourites. Tap ☆ on a song to add one.' : 'No songs found. Add a link or upload audio from Overview.') }

function render() {
  $('#nav').innerHTML = VIEWS.map(v => btn('nav', v, v, v === view ? 'on' : '')).join('');
  $('#title').textContent = view;
  let tools = '', html = '';
  if (view === 'Overview') {
    tools = `<div class="stats">${[['Songs', items.length], ['Playlists', lists.length], ['Favourites', items.filter(i => i.fav).length]].map(([k, v]) => `<span><b>${v}</b>${k}</span>`).join('')}</div>
    <input id="link" type="url" placeholder="Paste a YouTube or audio link" aria-label="Link"><input id="name" placeholder="Title (optional)" aria-label="Title">${btn('add', 'Save link', '', 'pri')}
    <label class="file">Upload audio<input type="file" id="files" accept="audio/*,.flac,.m4a" multiple hidden></label>`;
    html = '<h3>Recently added</h3>' + ([...items].sort((a, b) => b.added - a.added).slice(0, 5).map(i => row(i)).join('') || empty('Your library is empty. Save a link or upload audio to start.'));
  } else if (view === 'My Library' || view === 'Favourites') {
    const opts = (o, v) => o.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
    tools = `<input id="search" type="search" placeholder="Search by title" value="${esc(q)}" aria-label="Search">
    <select id="filter">${opts([['all','All types'],['audio','Audio files'],['video','YouTube videos'],['playlist','YouTube playlists'],['url','Audio links']], filter)}</select>
    <select id="sort">${opts([['new','Recently added'],['old','Oldest'],['az','Alphabetical']], sort)}</select>
    ${btn('selall', 'Select all')}${btn('zipsel', 'ZIP selected')}${btn('zipall', 'ZIP all audio')}`;
    html = list();
  } else if (view === 'Playlists') {
    const l = lists.find(x => x.id === open);
    if (l) {
      tools = btn('back', 'All playlists') + btn('playlist', 'Play all', l.id, 'pri') + btn('rename', 'Rename', l.id) + btn('rmlist', 'Delete playlist', l.id);
      html = `<h3>${esc(l.name)}</h3>` + (l.songs.map(id => row(byId(id), true)).join('') || empty('Empty playlist. Use “Add to…” in My Library.'));
    } else {
      tools = btn('newlist', 'New playlist', '', 'pri');
      html = lists.map(l => `<div class="row"><div class="info">${esc(l.name)}<small>${l.songs.length} song(s)</small></div>${btn('open', 'Open', l.id)}</div>`).join('') || empty('No playlists yet.');
    }
  } else if (view === 'History') {
    tools = btn('clearhist', 'Clear history');
    html = hist.map(h => `<div class="row"><div class="info">${esc(h.title)}<small>${esc(h.action)}, ${new Date(h.at).toLocaleString()}</small></div></div>`).join('') || empty('Nothing here yet.');
  } else {
    tools = btn('export', 'Export backup') + '<label class="file">Import backup<input type="file" id="import" accept=".json" hidden></label>';
    html = empty('Local mode: everything stays in this browser. A backup holds links and playlists of links, not audio files. Download audio as a ZIP and upload it on your other device.');
  }
  $('#tools').innerHTML = tools; $('#view').innerHTML = html;
}

async function act(a, id) {
  const i = byId(id), l = lists.find(x => x.id === (a === 'playlist' || a === 'rename' || a === 'rmlist' ? id : open));
  if (a === 'nav') { view = id; open = null; q = ''; filter = 'all'; sel.clear() }
  else if (a === 'add') return addLink();
  else if (a === 'play') return play(id, view === 'Playlists' && l ? l.songs : shown().map(x => x.id));
  else if (a === 'fav') { i.fav = !i.fav; await put(i) }
  else if (a === 'dl') download(i.blob, i.name);
  else if (a === 'del') {
    if (!confirm(`Delete “${i.title}”?`)) return;
    await tx('readwrite', s => s.delete(id));
    items = items.filter(x => x.id !== id); sel.delete(id); queue = queue.filter(x => x !== id);
    lists.forEach(x => x.songs = x.songs.filter(s => s !== id));
    if (current === id) { audio.pause(); audio.removeAttribute('src'); current = null; $('#now').textContent = 'Nothing playing' }
    toast('Deleted');
  }
  else if (a === 'selall') shown().filter(x => x.blob).forEach(x => sel.add(x.id));
  else if (a === 'zipsel') await zip(items.filter(x => sel.has(x.id)));
  else if (a === 'zipall') await zip(items.filter(x => x.blob));
  else if (a === 'newlist') { const n = prompt('Playlist name')?.trim(); if (n) lists.push({ id: uid(), name: n, songs: [] }) }
  else if (a === 'open') open = id;
  else if (a === 'back') open = null;
  else if (a === 'rename') { const n = prompt('New name', l.name)?.trim(); if (n) l.name = n }
  else if (a === 'rmlist') { if (confirm(`Delete playlist “${l.name}”?`)) { lists = lists.filter(x => x !== l); open = null } }
  else if (a === 'playlist') {
    const first = l.songs.find(s => !['video', 'playlist'].includes(byId(s).type));
    return first ? play(first, l.songs) : toast('No audio in this playlist. Play YouTube items one by one.');
  }
  else if (a === 'unlist') { if (!confirm('Remove from playlist?')) return; l.songs = l.songs.filter(x => x !== id) }
  else if (a === 'up' || a === 'down') {
    const n = l.songs.indexOf(id), m = n + (a === 'up' ? -1 : 1);
    if (m >= 0 && m < l.songs.length) [l.songs[n], l.songs[m]] = [l.songs[m], l.songs[n]];
  }
  else if (a === 'clearhist') { if (!confirm('Clear all history?')) return; hist = []; save('hist', hist) }
  else if (a === 'export') download(new Blob([JSON.stringify({ links: items.filter(x => !x.blob), lists })], { type: 'application/json' }), 'songdrop-backup.json');
  else if (a === 'closeyt') return closeYt();
  else if (a === 'toggle') return current ? (audio.paused ? audio.play() : audio.pause()) : toast('Choose a song first.');
  else if (a === 'prev') return step(-1);
  else if (a === 'next') return step(1);
  else if (a === 'shuffle') { shuffle = !shuffle; return $('#shuffle').classList.toggle('on', shuffle) }
  else if (a === 'repeat') { repeat = { off: 'all', all: 'one', one: 'off' }[repeat]; return $('#repeat').textContent = 'Repeat ' + repeat }
  save('lists', lists); render();
}
async function restore(file) {
  try {
    const data = JSON.parse(await file.text()), map = {};
    for (const x of data.links) {
      const p = parse(x.url); if (!p) continue;
      let item = items.find(i => i.key === p.key);
      if (!item) { item = { ...p, id: uid(), title: String(x.title || p.url), added: +x.added || Date.now(), fav: !!x.fav }; await put(item); items.push(item) }
      map[x.id] = item.id;
    }
    for (const l of data.lists) if (!lists.some(x => x.id === l.id))
      lists.push({ id: String(l.id).replace(/\W/g, ''), name: String(l.name), songs: l.songs.map(s => map[s]).filter(Boolean) });
    save('lists', lists); toast('Backup imported'); render();
  } catch { toast('That is not a valid SongDrop backup.') }
}
document.onclick = e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a, b.dataset.id).catch(() => toast('That did not work. Please try again.')) };
document.onchange = e => {
  const t = e.target;
  if (t.id === 'files') upload(t.files);
  else if (t.id === 'import' && t.files[0]) restore(t.files[0]);
  else if (t.id === 'filter' || t.id === 'sort') { t.id === 'sort' ? sort = t.value : filter = t.value; $('#view').innerHTML = list() }
  else if (t.dataset.sel) t.checked ? sel.add(t.dataset.sel) : sel.delete(t.dataset.sel);
  else if (t.dataset.add && t.value) {
    const l = lists.find(x => x.id === t.value);
    if (l.songs.includes(t.dataset.add)) toast('Already in that playlist.');
    else { l.songs.push(t.dataset.add); save('lists', lists); toast('Added to ' + l.name) }
    t.value = '';
  }
};
document.oninput = e => { if (e.target.id === 'search') { q = e.target.value.toLowerCase(); $('#view').innerHTML = list() } };

const req = indexedDB.open('songdrop-v2', 1);
req.onupgradeneeded = () => req.result.createObjectStore('items', { keyPath: 'id' });
req.onsuccess = async () => { db = req.result; items = await tx('readonly', s => s.getAll()); render() };
req.onerror = () => toast('Browser storage is unavailable. Try a normal (not private) window.');
