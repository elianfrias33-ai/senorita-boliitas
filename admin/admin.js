import { createClient } from '@supabase/supabase-js';
import cfg from '../sb.config.json';

const CATS = [
  { key: 'pulseras', label: 'Pulseras' },
  { key: 'rosarios', label: 'Rosarios' },
  { key: 'chokers', label: 'Chokers y Cadenas' },
  { key: 'regalitos', label: 'Regalitos' }
];
const BUCKET = 'productos';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const catLabel = (k) => (CATS.find((c) => c.key === k) || {}).label || k;
const fmtPrice = (p) => (p == null ? 'Consultar precio' : 'RD$' + Number(p).toLocaleString('es-DO'));
// photos of the first products live in the site's own /img folder
const src = (u) => (!u ? '' : /^https?:\/\//.test(u) ? u : '/' + u.replace(/^\//, ''));
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'producto';

/* ─── data: Supabase, or an in-memory copy while developing without a project ─── */
function supabaseApi() {
  const sb = createClient(cfg.url, cfg.key);
  const ok = ({ data, error }) => { if (error) throw error; return data };
  const inBucket = (u) => typeof u === 'string' && u.includes(`/storage/v1/object/public/${BUCKET}/`);
  return {
    onAuth: (fn) => sb.auth.onAuthStateChange((ev, s) => fn(ev, s && s.user)),
    user: async () => (await sb.auth.getSession()).data.session?.user || null,
    signIn: async (email, password) => ok(await sb.auth.signInWithPassword({ email, password })),
    signOut: () => sb.auth.signOut(),
    sendReset: async (email) => ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/admin/' })),
    setPassword: async (password) => ok(await sb.auth.updateUser({ password })),
    isAdmin: async (uid) => ok(await sb.from('admins').select('user_id').eq('user_id', uid).maybeSingle()) != null,
    list: async () => ok(await sb.from('products').select('*').order('sort').order('id')),
    insert: async (row) => ok(await sb.from('products').insert(row).select().single()),
    update: async (id, row) => ok(await sb.from('products').update(row).eq('id', id).select().single()),
    remove: async (id) => ok(await sb.from('products').delete().eq('id', id)),
    upload: async (name, blob) => {
      ok(await sb.storage.from(BUCKET).upload(name, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
      return sb.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
    },
    dropFiles: async (urls) => {
      const names = urls.filter(inBucket).map((u) => decodeURIComponent(u.split(`/public/${BUCKET}/`)[1]));
      if (names.length) await sb.storage.from(BUCKET).remove(names);
    }
  };
}

function devApi() {
  let user = null, rows = [], n = 100;
  const subs = [];
  const emit = (ev) => subs.forEach((f) => f(ev, user));
  const seed = fetch('/').then((r) => r.text()).then((html) => {
    const list = new Function('return ' + html.match(/var PRODUCTS = (\[[\s\S]*?\n\]);/)[1])();
    rows = list.map((p, i) => ({ id: p.id, slug: p.img.replace(/^.*\//, '').replace(/\.\w+$/, ''), name: p.name, cat: p.cat, price: p.price, descr: p.desc, img: p.img, wa_img: null, tag: p.tag || null, sold_out: false, visible: true, sort: (i + 1) * 10 }));
  });
  const wait = () => new Promise((r) => setTimeout(r, 150));
  return {
    dev: true,
    onAuth: (fn) => subs.push(fn),
    user: async () => user,
    signIn: async (email, password) => { await wait(); if (!email || !password) throw new Error('Invalid login credentials'); user = { id: 'dev', email }; emit('SIGNED_IN') },
    signOut: async () => { user = null; emit('SIGNED_OUT') },
    sendReset: async () => wait(),
    setPassword: async () => wait(),
    isAdmin: async () => true,
    list: async () => { await seed; return rows.map((r) => ({ ...r })) },
    insert: async (row) => { await wait(); const r = { ...row, id: ++n }; rows.push(r); return { ...r } },
    update: async (id, row) => { await wait(); const r = rows.find((x) => x.id === id); Object.assign(r, row); return { ...r } },
    remove: async (id) => { await wait(); rows = rows.filter((x) => x.id !== id) },
    upload: async (name, blob) => URL.createObjectURL(blob),
    dropFiles: async () => {}
  };
}

const ready = /^https:\/\//.test(cfg.url || '') && !!cfg.key;
const api = ready ? supabaseApi() : import.meta.env.DEV ? devApi() : null;

/* ─── views ─── */
const VIEWS = ['v-setup', 'v-login', 'v-reset', 'v-denied', 'v-list'];
function show(id) {
  VIEWS.forEach((v) => { $(v).hidden = v !== id });
  $('top-r').hidden = id !== 'v-list';
}

let toastT;
function toast(msg, bad) {
  const t = $('toast');
  t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), bad ? 4200 : 2400);
}

function humanError(e) {
  const m = String((e && (e.message || e.error_description)) || e || '');
  if (/invalid login credentials/i.test(m)) return 'El correo o la contraseña no son correctos.';
  if (/email not confirmed/i.test(m)) return 'Esta cuenta todavía no está confirmada. Revisa el correo de confirmación.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera un minuto y vuelve a probar.';
  if (/row-level security|permission|not authorized|403/i.test(m)) return 'Esta cuenta no tiene permiso para hacer cambios.';
  if (/duplicate key|unique/i.test(m)) return 'Ya existe un producto con ese nombre. Cámbialo un poco.';
  if (/failed to fetch|network|load failed/i.test(m)) return 'No hay conexión. Revisa el internet y vuelve a intentar.';
  if (/password should be|weak/i.test(m)) return 'La contraseña es muy corta o muy fácil. Usa al menos 8 caracteres.';
  return 'No se pudo completar. ' + m;
}

/* ─── session ─── */
let me = null, recovering = false;
async function route() {
  if (!api) { show('v-setup'); return }
  if (recovering) { show('v-reset'); return }
  me = await api.user();
  if (!me) { show('v-login'); return }
  let allowed = false;
  try { allowed = await api.isAdmin(me.id) } catch (e) { toast(humanError(e), true) }
  if (!allowed) { $('denied-mail').textContent = me.email; show('v-denied'); return }
  show('v-list');
  await load();
}

$('f-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button[type=submit]'), err = $('login-err');
  const email = f.email.value.trim(), password = f.password.value;
  err.textContent = '';
  if (!email || !password) { err.textContent = 'Escribe tu correo y tu contraseña.'; (email ? f.password : f.email).focus(); return }
  b.disabled = true; b.textContent = 'Entrando…';
  try { await api.signIn(email, password); f.password.value = ''; await route() }
  catch (x) { err.textContent = humanError(x); f.password.focus() }
  finally { b.disabled = false; b.textContent = 'Entrar' }
});

$('forgot').addEventListener('click', async () => {
  const f = $('f-login'), email = f.email.value.trim(), err = $('login-err');
  if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Escribe tu correo arriba y vuelve a tocar “Olvidé mi contraseña”.'; f.email.focus(); return }
  try { await api.sendReset(email); err.textContent = ''; toast('Te enviamos un correo para crear una contraseña nueva.') }
  catch (x) { err.textContent = humanError(x) }
});

$('f-reset').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = $('reset-err'), b = f.querySelector('button[type=submit]');
  if (f.password.value.length < 8) { err.textContent = 'La contraseña necesita al menos 8 caracteres.'; f.password.focus(); return }
  b.disabled = true;
  try { await api.setPassword(f.password.value); recovering = false; f.password.value = ''; toast('Contraseña guardada'); history.replaceState(null, '', location.pathname); await route() }
  catch (x) { err.textContent = humanError(x) }
  finally { b.disabled = false }
});

$('logout').addEventListener('click', async () => { await api.signOut(); show('v-login') });
$('denied-out').addEventListener('click', async () => { await api.signOut(); show('v-login') });

/* ─── list ─── */
let rows = [], cat = 'all', q = '';

$('chips').innerHTML = [{ key: 'all', label: 'Todos' }].concat(CATS).map((c) => `<button type="button" class="chip" data-chip="${c.key}" aria-pressed="${c.key === 'all'}">${esc(c.label)}</button>`).join('');
$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-chip]'); if (!b) return;
  cat = b.dataset.chip;
  $('chips').querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', x === b));
  render();
});
$('q').addEventListener('input', (e) => { q = e.target.value; render() });
$('f-cat').innerHTML = CATS.map((c) => `<option value="${c.key}">${esc(c.label)}</option>`).join('');

async function load() {
  try { rows = await api.list(); render() }
  catch (e) { toast(humanError(e), true) }
}

const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function visibleRows() {
  const t = norm(q.trim());
  return rows.filter((r) => (cat === 'all' || r.cat === cat) && (!t || norm(r.name + ' ' + r.descr).includes(t)));
}

const I = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>'
};

function render() {
  const list = visibleRows();
  $('count').textContent = rows.length ? `(${rows.length})` : '';
  $('rows').innerHTML = list.map((r, i) => `
    <li class="row${r.visible ? '' : ' off'}">
      ${r.img ? `<img src="${esc(src(r.img))}" alt="" loading="lazy" decoding="async">` : '<span class="noimg"></span>'}
      <div class="row-t">
        <div class="row-n">${esc(r.name)}</div>
        <div class="row-m">${esc(catLabel(r.cat))} · ${esc(fmtPrice(r.price))}</div>
        <div class="badges">${r.sold_out ? '<span class="b b-out">Agotado</span>' : ''}${r.visible ? '' : '<span class="b b-hid">Escondido</span>'}${r.tag ? `<span class="b">${esc(r.tag)}</span>` : ''}</div>
      </div>
      <div class="row-a">
        <button class="ic" type="button" data-move="-1" data-id="${r.id}" aria-label="Subir ${esc(r.name)}"${i === 0 ? ' disabled' : ''}>${I.up}</button>
        <button class="ic" type="button" data-move="1" data-id="${r.id}" aria-label="Bajar ${esc(r.name)}"${i === list.length - 1 ? ' disabled' : ''}>${I.down}</button>
        <button class="btn btn-line btn-sm" type="button" data-edit="${r.id}">${I.edit.replace('<svg', '<svg width="15" height="15"')} Editar</button>
      </div>
    </li>`).join('');
  const none = !list.length;
  $('empty').hidden = !none;
  if (none) $('empty').textContent = rows.length ? 'Ningún producto coincide con la búsqueda.' : 'Todavía no hay productos. Toca “+ Nuevo producto” para agregar el primero.';
}

$('rows').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  if (ed) { openSheet(rows.find((r) => r.id === Number(ed.dataset.edit))); return }
  const mv = e.target.closest('[data-move]');
  if (mv && !mv.disabled) await move(Number(mv.dataset.id), Number(mv.dataset.move));
});

// swap places with the neighbour shown on screen (works inside a filtered list too)
let moving = false;
async function move(id, dir) {
  if (moving) return;
  const list = visibleRows(), i = list.findIndex((r) => r.id === id), other = list[i + dir];
  if (!other) return;
  const a = list[i], sa = a.sort, sb = other.sort === sa ? sa + dir : other.sort;
  moving = true;
  try {
    await api.update(a.id, { sort: sb });
    await api.update(other.id, { sort: sa });
    a.sort = sb; other.sort = sa;
    rows.sort((x, y) => x.sort - y.sort || x.id - y.id);
    render();
    const btn = $('rows').querySelector(`[data-move="${dir}"][data-id="${id}"]`) || $('rows').querySelector(`[data-edit="${id}"]`);
    if (btn) btn.focus();
  } catch (x) { toast(humanError(x), true); await load() }
  finally { moving = false }
}

/* ─── edit sheet ─── */
let editing = null, photo = null, lastFocus = null;
const F = $('f-prod');

function openSheet(row) {
  editing = row || null; photo = null; lastFocus = document.activeElement;
  F.reset();
  $('prod-err').textContent = ''; $('confirm').hidden = true;
  $('sheet-title').textContent = row ? 'Editar producto' : 'Nuevo producto';
  $('del').hidden = !row;
  const r = row || { name: '', cat: cat === 'all' ? 'pulseras' : cat, price: null, descr: '', tag: '', sold_out: false, visible: true, img: '' };
  F.name.value = r.name; F.cat.value = r.cat;
  F.price.value = r.price == null ? '' : r.price;
  F.ask.checked = !!row && r.price == null;
  F.descr.value = r.descr || ''; F.tag.value = r.tag || '';
  F.sold_out.checked = !!r.sold_out; F.visible.checked = r.visible !== false;
  syncPrice();
  setPhoto(r.img ? src(r.img) : '');
  $('veil').hidden = false; $('sheet').hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => F.name.focus(), 30);
}
function closeSheet() {
  $('veil').hidden = true; $('sheet').hidden = true;
  document.body.style.overflow = '';
  if (photo && photo.preview) URL.revokeObjectURL(photo.preview);
  photo = null;
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
}
function setPhoto(url) {
  $('photo-box').innerHTML = url ? `<img src="${esc(url)}" alt="Foto del producto">` : '<span>Sin foto</span>';
}
function syncPrice() { F.price.disabled = F.ask.checked; if (F.ask.checked) F.price.value = '' }

$('new').addEventListener('click', () => openSheet(null));
$('close').addEventListener('click', closeSheet);
$('veil').addEventListener('click', closeSheet);
F.ask.addEventListener('change', syncPrice);
document.addEventListener('keydown', (e) => {
  if ($('sheet').hidden) return;
  if (e.key === 'Escape') { closeSheet(); return }
  if (e.key === 'Tab') { // keep focus inside the sheet
    const f = [...$('sheet').querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]):not(.sr-only), select, textarea, label[for]')].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  }
});

// square crop from the centre, resized: a sharp shop photo plus a light JPG for WhatsApp previews
function loadImage(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => res({ im, u }); im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('No se pudo abrir esa imagen. Prueba con una foto JPG o PNG.')) };
    im.src = u;
  });
}
function square(im, size, type, q) {
  const s = Math.min(im.naturalWidth, im.naturalHeight), out = Math.min(size, s);
  const c = document.createElement('canvas'); c.width = c.height = out;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, out, out);
  return new Promise((res) => c.toBlob(res, type, q));
}

$('file').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  $('prod-err').textContent = '';
  if (!/^image\//.test(file.type)) { $('prod-err').textContent = 'Ese archivo no es una foto.'; return }
  try {
    const { im, u } = await loadImage(file);
    let main = await square(im, 1200, 'image/webp', 0.84);
    if (!main || main.type !== 'image/webp') main = await square(im, 1200, 'image/jpeg', 0.86);
    const wa = await square(im, 600, 'image/jpeg', 0.82);
    URL.revokeObjectURL(u);
    if (photo && photo.preview) URL.revokeObjectURL(photo.preview);
    photo = { main, wa, preview: URL.createObjectURL(main) };
    setPhoto(photo.preview);
  } catch (x) { $('prod-err').textContent = x.message }
});

function uniqueSlug(name) {
  const base = slugify(name), taken = new Set(rows.map((r) => r.slug));
  let s = base, n = 2;
  while (taken.has(s)) s = `${base}-${n++}`;
  return s;
}

F.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('prod-err'), b = $('save');
  err.textContent = '';
  const name = F.name.value.trim();
  if (!name) { err.textContent = 'Escribe el nombre del producto.'; F.name.focus(); return }
  const ask = F.ask.checked, raw = F.price.value.trim();
  if (!ask && raw === '') { err.textContent = 'Pon el precio, o marca “Consultar precio”.'; F.price.focus(); return }
  const price = ask ? null : Math.round(Number(raw));
  if (!ask && (!isFinite(price) || price < 0)) { err.textContent = 'El precio tiene que ser un número.'; F.price.focus(); return }
  if (!editing && !photo) { err.textContent = 'Elige una foto del producto.'; return }

  const row = { name, cat: F.cat.value, price, descr: F.descr.value.trim(), tag: F.tag.value || null, sold_out: F.sold_out.checked, visible: F.visible.checked };
  b.disabled = true; b.textContent = photo ? 'Subiendo foto…' : 'Guardando…';
  const slug = editing ? editing.slug : uniqueSlug(name);
  const old = editing ? [editing.img, editing.wa_img] : [];
  try {
    if (photo) {
      const stamp = Date.now().toString(36), ext = photo.main.type === 'image/webp' ? 'webp' : 'jpg';
      row.img = await api.upload(`${slug}-${stamp}.${ext}`, photo.main);
      row.wa_img = await api.upload(`${slug}-${stamp}-wa.jpg`, photo.wa);
    }
    b.textContent = 'Guardando…';
    let saved;
    if (editing) saved = await api.update(editing.id, row);
    else saved = await api.insert({ ...row, slug, sort: rows.reduce((m, r) => Math.max(m, r.sort), 0) + 10 });
    if (photo && editing) api.dropFiles(old).catch(() => {});
    const i = rows.findIndex((r) => r.id === saved.id);
    if (i === -1) rows.push(saved); else rows[i] = saved;
    render();
    closeSheet();
    toast(editing ? 'Cambios guardados. Ya se ven en la tienda.' : 'Producto agregado. Ya se ve en la tienda.');
  } catch (x) {
    err.textContent = humanError(x);
  } finally { b.disabled = false; b.textContent = 'Guardar' }
});

$('del').addEventListener('click', () => { $('confirm').hidden = false; $('del-no').focus() });
$('del-no').addEventListener('click', () => { $('confirm').hidden = true; $('del').focus() });
$('del-yes').addEventListener('click', async () => {
  if (!editing) return;
  const b = $('del-yes'), gone = editing;
  b.disabled = true;
  try {
    await api.remove(gone.id);
    api.dropFiles([gone.img, gone.wa_img]).catch(() => {});
    rows = rows.filter((r) => r.id !== gone.id);
    render(); closeSheet(); toast('Producto borrado');
  } catch (x) { $('prod-err').textContent = humanError(x) }
  finally { b.disabled = false }
});

/* ─── start ─── */
if (api) {
  api.onAuth((ev) => {
    if (ev === 'PASSWORD_RECOVERY') { recovering = true; show('v-reset') }
  });
}
// link from the reset or invitation email: the account first sets its password
if (/type=(recovery|invite)/.test(location.hash)) recovering = true;
route();
