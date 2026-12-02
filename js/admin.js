import { sb, naira, esc, toast } from './config.js';

const $ = (s) => document.querySelector(s);
let cats = [], items = [], settings = {};

const SETTINGS = [
  ['whatsapp', 'WhatsApp number for orders', 'International format, e.g. 2348067744116'],
  ['phone_display', 'Phone numbers shown on the menu', ''],
  ['bank_name', 'Bank / wallet name', 'e.g. OPAY'],
  ['account_number', 'Account number', ''],
  ['account_name', 'Account name', ''],
  ['delivery_fee', 'Delivery fee (₦)', 'Put 0 to confirm the fee on WhatsApp'],
  ['location', 'Location', 'e.g. KASU, Kaduna'],
  ['notice', 'Notice banner (optional)', 'e.g. "Closed today" — leave empty to hide'],
];

/* ---------------- Auth ---------------- */
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  const { data: ok, error } = await sb.rpc('is_admin');
  if (error || !ok) {
    await sb.auth.signOut();
    return showLogin('This account is not allowed to edit the menu.');
  }
  $('#loginView').hidden = true; $('#appView').hidden = false;
  await loadAll();
}
function showLogin(msg = '') { $('#appView').hidden = true; $('#loginView').hidden = false; $('#lErr').textContent = msg; }

let signUpMode = false;
$('#lSwitch').onclick = () => {
  signUpMode = !signUpMode;
  $('#lTitle').textContent = signUpMode ? 'Create admin account' : 'Log in';
  $('#lBtn').textContent = signUpMode ? 'Create account' : 'Log in';
  $('#lSwitch').textContent = signUpMode ? 'Already have an account? Log in' : 'New admin? Create your account';
  $('#lHelp').hidden = !signUpMode;
  $('#lPass').autocomplete = signUpMode ? 'new-password' : 'current-password';
  $('#lErr').textContent = ''; $('#lOk').textContent = '';
};

$('#lBtn').onclick = async () => {
  $('#lErr').textContent = ''; $('#lOk').textContent = '';
  const email = $('#lEmail').value.trim().toLowerCase(), password = $('#lPass').value;
  if (!email || !password) return ($('#lErr').textContent = 'Enter your email and password.');
  $('#lBtn').disabled = true;
  if (signUpMode) {
    if (password.length < 6) { $('#lBtn').disabled = false; return ($('#lErr').textContent = 'Password must be at least 6 characters.'); }
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
    $('#lBtn').disabled = false;
    if (error) return ($('#lErr').textContent = error.message);
    if (data.session) return boot();
    $('#lSwitch').click(); $('#lOk').textContent = 'Account created. Check your email and tap the confirm link, then log in here.';
    return;
  }
  const { error } = await sb.auth.signInWithPassword({ email, password });
  $('#lBtn').disabled = false;
  if (error) return ($('#lErr').textContent = /confirm/i.test(error.message) ? 'Please confirm your email first (check your inbox), then log in.' : error.message);
  boot();
};
$('#lPass').addEventListener('keydown', (e) => e.key === 'Enter' && $('#lBtn').click());
$('#logout').onclick = async () => { await sb.auth.signOut(); showLogin(); };

/* ---------------- Tabs ---------------- */
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('#menuTab').hidden = b.dataset.t !== 'menuTab';
  $('#setTab').hidden = b.dataset.t !== 'setTab';
});

/* ---------------- Data ---------------- */
async function loadAll() {
  const [c, i, s] = await Promise.all([
    sb.from('categories').select('*').order('sort').order('id'),
    sb.from('items').select('*').order('sort').order('id'),
    sb.from('settings').select('*'),
  ]);
  if (c.error || i.error || s.error) return toast('Could not load: ' + (c.error || i.error || s.error).message);
  cats = c.data; items = i.data; settings = Object.fromEntries(s.data.map((r) => [r.key, r.value]));
  drawMenu(); drawSettings(); loadAdmins();
}

/* ---------------- Admins ---------------- */
let myEmail = '';
async function loadAdmins() {
  const { data: { user } } = await sb.auth.getUser();
  myEmail = (user?.email || '').toLowerCase();
  const { data, error } = await sb.rpc('admin_list');
  if (error) {
    $('#adminList').innerHTML = `<p class="err">Admin list not set up yet. Run the update SQL in Supabase first.</p>`;
    return;
  }
  $('#adminList').innerHTML = data.map((a) => `
    <div class="adm">
      <div class="t"><b>${esc(a.email)}${a.email === myEmail ? ' (you)' : ''}</b>
        <span class="pill ${a.has_account ? 'y' : 'n'}">${a.has_account ? 'Active' : 'Waiting to create account'}</span>
        ${a.last_sign_in ? `<small> · last login ${new Date(a.last_sign_in).toLocaleDateString('en-GB')}</small>` : ''}
      </div>
      ${a.email === myEmail ? '' : `<button class="ib" data-rm="${esc(a.email)}" style="color:var(--red)">Remove</button>`}
    </div>`).join('');
}
$('#addAdmin').onclick = async () => {
  const email = $('#newAdmin').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Enter a valid email');
  const { error } = await sb.from('admins').insert({ email });
  if (error) return toast(/duplicate/i.test(error.message) ? 'Already an admin' : error.message);
  $('#newAdmin').value = ''; toast('Admin added'); loadAdmins();
};
$('#adminList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  if (!confirm(`Remove ${b.dataset.rm} as admin? They will no longer be able to edit the menu.`)) return;
  const { error } = await sb.from('admins').delete().eq('email', b.dataset.rm);
  if (error) return toast(error.message);
  toast('Admin removed'); loadAdmins();
});
$('#shareAdmin').onclick = () => {
  const link = location.href.split('#')[0].split('?')[0];
  const msg = `You've been added as an admin for Echara's Place menu.\n\n1. Open: ${link}\n2. Tap "New admin? Create your account"\n3. Use the email I added for you and choose a password\n4. Confirm your email, then log in.`;
  window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
};

function drawMenu() {
  const q = $('#search').value.trim().toLowerCase();
  $('#cats').innerHTML = cats.map((c) => {
    const its = items.filter((i) => i.category_id === c.id && (!q || i.name.toLowerCase().includes(q)));
    if (q && !its.length) return '';
    return `
    <div class="acat">
      <div class="acat-h">
        <b>${esc(c.name)}</b>${c.active ? '' : '<span class="hid">hidden</span>'}
        <button class="ib" data-ec="${c.id}">Edit</button>
        <button class="ib" data-ni="${c.id}">+ Item</button>
      </div>
      ${its.map((it) => `
        <div class="arow${it.available ? '' : ' off'}">
          ${it.image_url ? `<img src="${esc(it.image_url)}" alt="">` : '<div class="noimg">🍽️</div>'}
          <div class="t" data-ei="${it.id}">
            <b>${esc(it.name)}</b>
            <small>${(it.options || []).length ? it.options.map((o) => `${esc(o.name)} ${naira(o.price)}`).join(' · ') : naira(it.price)}${it.available ? '' : ' · SOLD OUT'}</small>
          </div>
          <label class="sw" title="Available"><input type="checkbox" data-av="${it.id}" ${it.available ? 'checked' : ''}><span></span></label>
        </div>`).join('') || '<div class="arow"><small class="t">No items yet</small></div>'}
    </div>`;
  }).join('');
}
$('#search').addEventListener('input', drawMenu);

$('#cats').addEventListener('click', (e) => {
  const ec = e.target.closest('[data-ec]'); if (ec) return editCat(cats.find((c) => c.id == ec.dataset.ec));
  const ni = e.target.closest('[data-ni]'); if (ni) return editItem({ category_id: +ni.dataset.ni, available: true, options: [] });
  const ei = e.target.closest('[data-ei]'); if (ei) return editItem(items.find((i) => i.id == ei.dataset.ei));
});
$('#cats').addEventListener('change', async (e) => {
  const av = e.target.closest('[data-av]'); if (!av) return;
  const { error } = await sb.from('items').update({ available: av.checked }).eq('id', av.dataset.av);
  if (error) { av.checked = !av.checked; return toast(error.message); }
  items.find((i) => i.id == av.dataset.av).available = av.checked;
  drawMenu(); toast(av.checked ? 'Now available' : 'Marked sold out');
});
$('#addCat').onclick = () => editCat({ active: true, sort: (cats.at(-1)?.sort || 0) + 1 });

/* ---------------- Sheet ---------------- */
const openSheet = () => { $('#backdrop').classList.add('show'); $('#editSheet').classList.add('show'); };
const closeSheet = () => { $('#backdrop').classList.remove('show'); $('#editSheet').classList.remove('show'); };
$('#backdrop').onclick = closeSheet;

/* ---------------- Category editor ---------------- */
function editCat(c) {
  $('#editBody').innerHTML = `
    <h3>${c.id ? 'Edit section' : 'New section'}</h3>
    <label class="label">Section name</label>
    <input class="field" id="cName" value="${esc(c.name || '')}" placeholder="e.g. Pizza">
    <label class="label">Position (smaller shows first)</label>
    <input class="field" id="cSort" type="number" value="${c.sort ?? 0}">
    <label class="check"><input type="checkbox" id="cActive" ${c.active ? 'checked' : ''}> Show on menu</label>
    <div class="actions">
      <button class="btn primary" id="cSave">Save</button>
      ${c.id ? '<button class="btn danger" id="cDel">Delete section and its items</button>' : ''}
      <button class="btn ghost" id="cCancel">Cancel</button>
    </div>`;
  $('#cCancel').onclick = closeSheet;
  $('#cSave').onclick = async () => {
    const row = { name: $('#cName').value.trim(), sort: +$('#cSort').value || 0, active: $('#cActive').checked };
    if (!row.name) return toast('Enter a name');
    const { error } = c.id ? await sb.from('categories').update(row).eq('id', c.id) : await sb.from('categories').insert(row);
    if (error) return toast(error.message);
    closeSheet(); toast('Saved'); loadAll();
  };
  if (c.id) $('#cDel').onclick = async () => {
    if (!confirm(`Delete "${c.name}" and ALL its items? This cannot be undone.`)) return;
    const { error } = await sb.from('categories').delete().eq('id', c.id);
    if (error) return toast(error.message);
    closeSheet(); toast('Deleted'); loadAll();
  };
  openSheet();
}

/* ---------------- Item editor ---------------- */
function editItem(it) {
  let opts = JSON.parse(JSON.stringify(it.options || []));
  let imageUrl = it.image_url || '';
  const optRows = () => opts.map((o, n) => `
    <div class="orow">
      <input class="field" data-on="${n}" value="${esc(o.name)}" placeholder="e.g. Premium">
      <input class="field" data-op="${n}" type="number" inputmode="numeric" value="${o.price ?? ''}" placeholder="₦" style="max-width:110px">
      <button class="x" data-ox="${n}">×</button>
    </div>`).join('');

  $('#editBody').innerHTML = `
    <h3>${it.id ? 'Edit item' : 'New item'}</h3>
    <img class="imgprev" id="iPrev" ${imageUrl ? `src="${esc(imageUrl)}"` : 'hidden'} alt="">
    <div class="row2">
      <div><label class="btn ghost" style="display:block;text-align:center">📷 ${imageUrl ? 'Change' : 'Add'} photo<input type="file" id="iFile" accept="image/*" hidden></label></div>
      ${imageUrl ? '<div><button class="btn danger" id="iNoImg">Remove photo</button></div>' : ''}
    </div>
    <label class="label">Name</label>
    <input class="field" id="iName" value="${esc(it.name || '')}">
    <label class="label">Description (optional)</label>
    <input class="field" id="iDesc" value="${esc(it.description || '')}" placeholder="e.g. with Ewedu and Gbegiri">
    <label class="label">Section</label>
    <select class="field" id="iCat">${cats.map((c) => `<option value="${c.id}" ${c.id === it.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="row2">
      <div><label class="label">Price (₦)</label><input class="field" id="iPrice" type="number" inputmode="numeric" value="${it.price ?? ''}"></div>
      <div><label class="label">Position</label><input class="field" id="iSort" type="number" value="${it.sort ?? 0}"></div>
    </div>
    <label class="label">Options / sizes (optional)</label>
    <div class="small" style="margin-bottom:8px">If you add options, customers must pick one and its price is used instead.</div>
    <div id="opts">${optRows()}</div>
    <button class="btn ghost" id="addOpt">+ Add option</button>
    <label class="check"><input type="checkbox" id="iAv" ${it.available ? 'checked' : ''}> Available (untick = sold out)</label>
    <div class="actions">
      <button class="btn primary" id="iSave">Save</button>
      ${it.id ? '<button class="btn danger" id="iDel">Delete item</button>' : ''}
      <button class="btn ghost" id="iCancel">Cancel</button>
    </div>`;

  const syncOpts = () => document.querySelectorAll('[data-on]').forEach((el) => {
    const n = +el.dataset.on; opts[n].name = el.value; opts[n].price = document.querySelector(`[data-op="${n}"]`).value;
  });
  $('#addOpt').onclick = () => { syncOpts(); opts.push({ name: '', price: '' }); $('#opts').innerHTML = optRows(); };
  $('#opts').onclick = (e) => { const x = e.target.closest('[data-ox]'); if (!x) return; syncOpts(); opts.splice(+x.dataset.ox, 1); $('#opts').innerHTML = optRows(); };
  $('#iCancel').onclick = closeSheet;
  if ($('#iNoImg')) $('#iNoImg').onclick = () => { imageUrl = ''; $('#iPrev').hidden = true; $('#iNoImg').remove(); };

  $('#iFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    toast('Uploading photo…');
    try {
      const blob = await shrink(f);
      const path = `items/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error } = await sb.storage.from('menu-images').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      imageUrl = sb.storage.from('menu-images').getPublicUrl(path).data.publicUrl;
      $('#iPrev').src = imageUrl; $('#iPrev').hidden = false; toast('Photo ready — tap Save');
    } catch (err) { toast('Upload failed: ' + err.message); }
  };

  $('#iSave').onclick = async () => {
    syncOpts();
    const cleanOpts = opts.filter((o) => o.name.trim() && o.price !== '').map((o) => ({ name: o.name.trim(), price: +o.price }));
    const row = {
      name: $('#iName').value.trim(), description: $('#iDesc').value.trim() || null,
      category_id: +$('#iCat').value, price: +$('#iPrice').value || (cleanOpts[0]?.price ?? 0),
      sort: +$('#iSort').value || 0, options: cleanOpts, available: $('#iAv').checked, image_url: imageUrl || null,
    };
    if (!row.name) return toast('Enter a name');
    if (!row.price && !cleanOpts.length) return toast('Enter a price');
    $('#iSave').disabled = true;
    const { error } = it.id ? await sb.from('items').update(row).eq('id', it.id) : await sb.from('items').insert(row);
    $('#iSave').disabled = false;
    if (error) return toast(error.message);
    closeSheet(); toast('Saved'); loadAll();
  };
  if (it.id) $('#iDel').onclick = async () => {
    if (!confirm(`Delete "${it.name}"? This cannot be undone.`)) return;
    const { error } = await sb.from('items').delete().eq('id', it.id);
    if (error) return toast(error.message);
    closeSheet(); toast('Deleted'); loadAll();
  };
  openSheet();
}

// Resize photos on the phone before upload (max 900px, JPEG) so the menu stays fast
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read image'))), 'image/jpeg', 0.82);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => rej(new Error('Could not read image'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------------- Settings ---------------- */
function drawSettings() {
  $('#setForm').innerHTML = `<h2>Shop settings</h2>` + SETTINGS.map(([k, label, hint]) => `
    <label class="label" for="s_${k}">${label}</label>
    <input class="field" id="s_${k}" value="${esc(settings[k] || '')}">
    ${hint ? `<div class="small">${hint}</div>` : ''}`).join('') +
    `<button class="btn primary" id="sSave" style="margin-top:16px">Save settings</button>`;
  $('#sSave').onclick = async () => {
    const rows = SETTINGS.map(([k]) => ({ key: k, value: $('#s_' + k).value.trim() }));
    const { error } = await sb.from('settings').upsert(rows);
    if (error) return toast(error.message);
    toast('Settings saved'); loadAll();
  };
}

boot();
