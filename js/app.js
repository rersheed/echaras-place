import { sb, naira, esc, store, toast } from './config.js';

const $ = (s) => document.querySelector(s);
const EMOJI = [
  [/rice|yam/i, '🍛'], [/noodle/i, '🍜'], [/spag|pasta/i, '🍝'], [/shawarma|wrap/i, '🌯'],
  [/chicken|protein|meat/i, '🍗'], [/local|soup|swallow|delica/i, '🥘'], [/drink|bever|tea|juice/i, '🥤'],
  [/pizza/i, '🍕'], [/burger|sandwich/i, '🍔'], [/starter|extra|snack/i, '🍟'],
];
const emojiFor = (name) => (EMOJI.find(([r]) => r.test(name)) || [, '🍽️'])[1];

let menu = store.get('ep_menu', null);      // {cats, items, settings}
let cart = store.get('ep_cart', []);        // [{key,id,name,option,price,qty}]
let mode = 'pickup';
let settings = {};

/* ---------------- Load ---------------- */
async function load() {
  if (menu) render(menu);
  try {
    const [c, i, s] = await Promise.all([
      sb.from('categories').select('*').eq('active', true).order('sort').order('id'),
      sb.from('items').select('*').order('sort').order('id'),
      sb.from('settings').select('*'),
    ]);
    if (c.error || i.error || s.error) throw (c.error || i.error || s.error);
    menu = { cats: c.data, items: i.data, settings: Object.fromEntries(s.data.map((r) => [r.key, r.value])) };
    store.set('ep_menu', menu);
    render(menu);
  } catch (e) {
    console.error(e);
    if (!menu) $('#menu').innerHTML = '<div class="loading">Could not load the menu. Check your network and refresh.</div>';
  }
}

/* ---------------- Render ---------------- */
function priceLabel(it) {
  const opts = it.options || [];
  if (opts.length) {
    const min = Math.min(...opts.map((o) => +o.price));
    const max = Math.max(...opts.map((o) => +o.price));
    return min === max ? naira(min) : `${naira(min)} <small>– ${naira(max)}</small>`;
  }
  return naira(it.price);
}

function render(m) {
  settings = m.settings || {};
  if (settings.notice) { $('#notice').textContent = settings.notice; $('#notice').hidden = false; } else $('#notice').hidden = true;
  if (settings.location) $('#loc').textContent = '📍 ' + settings.location;
  if (settings.phone_display) $('#phones').textContent = 'Call / WhatsApp: ' + settings.phone_display;
  if (settings.account_number) $('#accNo').textContent = settings.account_number;
  $('#accName').textContent = [settings.account_name, settings.bank_name].filter(Boolean).join(' · ');

  const cats = m.cats.filter((c) => m.items.some((i) => i.category_id === c.id));
  $('#chips').innerHTML = cats.map((c, n) => `<button class="chip${n ? '' : ' on'}" data-go="c${c.id}">${esc(c.name)}</button>`).join('');
  $('#menu').innerHTML = cats.map((c) => `
    <section class="cat" id="c${c.id}">
      <h2>${esc(c.name)}</h2>
      ${m.items.filter((i) => i.category_id === c.id).map((it) => `
        <div class="item${it.available ? '' : ' off'}" data-id="${it.id}">
          ${it.image_url ? `<img class="ph" src="${esc(it.image_url)}" alt="" loading="lazy">` : `<div class="ph">${emojiFor(c.name + ' ' + it.name)}</div>`}
          <div class="info">
            <h3>${esc(it.name)}<span class="qtybadge" data-badge="${it.id}" hidden></span></h3>
            ${it.description ? `<p>${esc(it.description)}</p>` : ''}
            <div class="price">${priceLabel(it)}</div>
          </div>
          <button class="add" ${it.available ? '' : 'disabled'}>${it.available ? 'Add' : 'Sold out'}</button>
        </div>`).join('')}
    </section>`).join('') || '<div class="loading">Menu is being updated. Please check back soon.</div>';
  updateCart();
  spy();
}

/* ---------------- Chips + scroll spy ---------------- */
$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  document.getElementById(b.dataset.go).scrollIntoView({ behavior: 'smooth' });
});
let io;
function spy() {
  io?.disconnect();
  io = new IntersectionObserver((ents) => {
    ents.forEach((en) => {
      if (!en.isIntersecting) return;
      document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.go === en.target.id));
      document.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('.cat').forEach((s) => io.observe(s));
}

/* ---------------- Sheets ---------------- */
function open(id) { $('#backdrop').classList.add('show'); $(id).classList.add('show'); }
function closeAll() { $('#backdrop').classList.remove('show'); document.querySelectorAll('.sheet').forEach((s) => s.classList.remove('show')); }
$('#backdrop').onclick = closeAll;

/* ---------------- Item sheet ---------------- */
$('#menu').addEventListener('click', (e) => {
  const card = e.target.closest('.item'); if (!card || card.classList.contains('off')) return;
  const it = menu.items.find((i) => i.id == card.dataset.id);
  showItem(it);
});

function showItem(it) {
  const opts = it.options || [];
  let sel = 0, qty = 1;
  const cat = menu.cats.find((c) => c.id === it.category_id);
  const unit = () => (opts.length ? +opts[sel].price : +it.price);
  const draw = () => {
    $('#itemBody').innerHTML = `
      ${it.image_url ? `<img class="bigimg" src="${esc(it.image_url)}" alt="">` : ''}
      <h3>${esc(it.name)}</h3>
      <p class="sub">${esc(it.description || cat?.name || '')}</p>
      ${opts.length ? `<label class="label">Choose one</label>` + opts.map((o, n) => `
        <label class="opt${n === sel ? ' on' : ''}" data-o="${n}">
          <span><input type="radio" name="opt" ${n === sel ? 'checked' : ''}>${esc(o.name)}</span><b>${naira(o.price)}</b>
        </label>`).join('') : ''}
      <div class="stepper"><button data-q="-1" aria-label="Less">−</button><span>${qty}</span><button data-q="1" aria-label="More">+</button></div>
      <button class="btn primary" id="addIt">Add to order · ${naira(unit() * qty)}</button>`;
  };
  draw();
  $('#itemBody').onclick = (e) => {
    const o = e.target.closest('[data-o]'); if (o) { sel = +o.dataset.o; draw(); return; }
    const q = e.target.closest('[data-q]'); if (q) { qty = Math.max(1, qty + +q.dataset.q); draw(); return; }
    if (e.target.closest('#addIt')) {
      const option = opts.length ? opts[sel].name : '';
      const key = it.id + '|' + option;
      const ex = cart.find((l) => l.key === key);
      if (ex) ex.qty += qty; else cart.push({ key, id: it.id, name: it.name, option, price: unit(), qty });
      saveCart(); closeAll(); toast(`Added ${qty} × ${it.name}`);
    }
  };
  open('#itemSheet');
}

/* ---------------- Cart ---------------- */
function saveCart() { store.set('ep_cart', cart); updateCart(); }
const subtotal = () => cart.reduce((s, l) => s + l.price * l.qty, 0);
const count = () => cart.reduce((s, l) => s + l.qty, 0);
const deliveryFee = () => (mode === 'delivery' ? +(settings.delivery_fee || 0) : 0);

function updateCart() {
  // drop items that no longer exist / are sold out; refresh prices
  if (menu) cart = cart.filter((l) => {
    const it = menu.items.find((i) => i.id === l.id);
    if (!it || !it.available) return false;
    if (l.option) { const o = (it.options || []).find((x) => x.name === l.option); if (!o) return false; l.price = +o.price; }
    else l.price = +it.price;
    l.name = it.name; return true;
  });
  store.set('ep_cart', cart);
  $('#cartCount').textContent = count();
  $('#cartTotal').textContent = naira(subtotal());
  $('#cartbar').classList.toggle('show', cart.length > 0);
  document.querySelectorAll('[data-badge]').forEach((b) => {
    const n = cart.filter((l) => l.id == b.dataset.badge).reduce((s, l) => s + l.qty, 0);
    b.hidden = !n; b.textContent = n;
  });
  drawCart();
}

function drawCart() {
  $('#cartLines').innerHTML = cart.map((l, n) => `
    <div class="line">
      <div class="nm">${esc(l.name)}${l.option ? `<small>${esc(l.option)}</small>` : ''}<small>${naira(l.price)} each</small></div>
      <div class="mini"><button data-l="${n}" data-d="-1">−</button><b>${l.qty}</b><button data-l="${n}" data-d="1">+</button></div>
      <b style="min-width:70px;text-align:right">${naira(l.price * l.qty)}</b>
    </div>`).join('') || '<p class="sub">Your order is empty.</p>';
  const fee = deliveryFee();
  $('#sums').innerHTML = `
    <div class="sum"><span>Subtotal</span><span>${naira(subtotal())}</span></div>
    ${mode === 'delivery' ? `<div class="sum"><span>Delivery</span><span>${fee ? naira(fee) : 'Confirmed on WhatsApp'}</span></div>` : ''}
    <div class="sum total"><span>Total</span><span>${naira(subtotal() + fee)}${mode === 'delivery' && !fee ? ' + delivery' : ''}</span></div>`;
}

$('#cartLines').addEventListener('click', (e) => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  const l = cart[+b.dataset.l]; l.qty += +b.dataset.d;
  if (l.qty <= 0) cart.splice(+b.dataset.l, 1);
  saveCart(); if (!cart.length) closeAll();
});

$('#openCart').onclick = () => { drawCart(); open('#cartSheet'); };
$('#closeCart').onclick = closeAll;
$('#mode').addEventListener('click', (e) => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  mode = b.dataset.m;
  document.querySelectorAll('#mode button').forEach((x) => x.classList.toggle('on', x === b));
  $('#addrWrap').hidden = mode !== 'delivery';
  drawCart();
});

// remember customer details
const cust = store.get('ep_cust', {});
$('#cName').value = cust.name || ''; $('#cPhone').value = cust.phone || ''; $('#cAddr').value = cust.addr || '';

$('#copyAcc').onclick = async () => {
  const n = $('#accNo').textContent;
  try { await navigator.clipboard.writeText(n); toast('Account number copied'); }
  catch { toast(n); }
};

/* ---------------- WhatsApp ---------------- */
$('#sendWa').onclick = () => {
  const name = $('#cName').value.trim(), phone = $('#cPhone').value.trim(),
        addr = $('#cAddr').value.trim(), note = $('#cNote').value.trim();
  const err = !cart.length ? 'Your order is empty.' : !name ? 'Please enter your name.' : !phone ? 'Please enter your phone number.'
            : mode === 'delivery' && !addr ? 'Please enter your delivery address.' : '';
  $('#formErr').textContent = err; if (err) return;
  store.set('ep_cust', { name, phone, addr });

  const id = 'EP-' + Date.now().toString(36).slice(-5).toUpperCase();
  const fee = deliveryFee();
  const lines = cart.map((l) => `• ${l.qty} × ${l.name}${l.option ? ` (${l.option})` : ''} — ${naira(l.price * l.qty)}`);
  const msg = [
    `🧾 *NEW ORDER — Echara's Place*`,
    `Order: *#${id}*`,
    ``,
    `*Name:* ${name}`,
    `*Phone:* ${phone}`,
    `*Type:* ${mode === 'delivery' ? '🛵 Delivery' : '🏃 Pickup'}`,
    mode === 'delivery' ? `*Address:* ${addr}` : null,
    ``,
    `*Items:*`,
    ...lines,
    ``,
    `Subtotal: ${naira(subtotal())}`,
    mode === 'delivery' ? `Delivery: ${fee ? naira(fee) : 'please confirm'}` : null,
    `*TOTAL: ${naira(subtotal() + fee)}${mode === 'delivery' && !fee ? ' + delivery' : ''}*`,
    note ? `\n*Note:* ${note}` : null,
    ``,
    `💳 I will pay to ${settings.bank_name || 'OPAY'} ${settings.account_number || ''} (${settings.account_name || ''}) and send my receipt here to confirm.`,
  ].filter((x) => x !== null).join('\n');

  const wa = (settings.whatsapp || '2348067744116').replace(/\D/g, '');
  sentOrder = true;
  window.location.href = `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`;
};

// When the customer comes back from WhatsApp, offer to clear the order
let sentOrder = false;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !sentOrder) return;
  sentOrder = false;
  setTimeout(() => {
    if (confirm('Did you send your order on WhatsApp? Tap OK to start a new order.')) {
      cart = []; $('#cNote').value = ''; saveCart(); closeAll();
    }
  }, 400);
});

load();
