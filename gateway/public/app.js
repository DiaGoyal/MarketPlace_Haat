// Frontend for Haat — plain JavaScript SPA, no build step required.

function safeParse(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

const PRESET_IMAGES = [
  { label: 'Phulkari dupatta', url: '/images/products/phulkari-dupatta.jpg' },
  { label: 'Cotton kurta', url: '/images/products/cotton-kurta.jpg' },
  { label: 'Punjabi jutti', url: '/images/products/punjabi-jutti.jpg' },
  { label: 'Handloom shawl', url: '/images/products/handloom-shawl.jpg' },
  { label: 'Whole spice jars', url: '/images/products/mango-pickle.jpg' },
  { label: 'Desi ghee', url: '/images/products/desi-ghee.jpg' },
  { label: 'Wild honey', url: '/images/products/wild-honey.jpg' },
  { label: 'Wireless earbuds', url: '/images/products/wireless-earbuds.jpg' },
  { label: 'Phone charger', url: '/images/products/power-bank.jpg' },
  { label: 'Plug-in repeater', url: '/images/products/smart-plug.jpg' },
  { label: 'Charging cables', url: '/images/products/usbc-cable.jpg' },
];

const state = {
  token: localStorage.getItem('token'),
  user: safeParse('user', null),
  cart: [],
  epoch: 0,
  wish: safeParse('wish', []),
  q: '',
  category: '',
  vendorFilter: '',
  sort: 'new',
  showSaved: false,
  products: [],
  vendorProducts: [],
  stores: [],
  cats: [],
  checkoutKey: null,
  poll: null,
  modalStar: 5,
  storeStar: 5,
  adminTab: 'overview',
  adminStockFilter: 'all',
  adminStockSearch: '',
  adminUserRole: 'customer',
  adminUserSearch: '',
};

const cartKey = (user = state.user) => 'cart:' + (user ? user.id : 'guest');
function loadCart(user = state.user) {
  return safeParse(cartKey(user), []);
}
state.cart = loadCart();

function saveCart() { localStorage.setItem(cartKey(), JSON.stringify(state.cart)); }
function saveWish() { localStorage.setItem('wish', JSON.stringify(state.wish)); }
function cartCount() { return state.cart.reduce((n, i) => n + i.qty, 0); }

function mergeGuestCartOnLogin(user) {
  if (!user || user.role !== 'customer') {
    state.cart = loadCart(user);
    return;
  }
  const guest = loadCart(null);
  const mine = loadCart(user);
  if (guest.length) {
    for (const g of guest) {
      const existing = mine.find((m) => m.productId === g.productId);
      if (existing) {
        existing.qty = Math.min(existing.stock || g.stock || 99, existing.qty + g.qty);
      } else {
        mine.push(g);
      }
    }
    localStorage.removeItem('cart:guest');
  }
  state.cart = mine;
  localStorage.setItem(cartKey(user), JSON.stringify(state.cart));
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

const $ = (s) => document.querySelector(s);
const view = $('#view');
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (state.token) h.Authorization = 'Bearer ' + state.token;
  const res = await fetch('/api' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && state.token) {
    logout(true);
    throw new Error(data.error || 'Please log in again');
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

let toastTimer;
let toastUndo = null;
function toast(msg, isError, action) {
  const t = $('#toast');
  t.textContent = msg;
  toastUndo = action ? action.run : null;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.dataset.act = 'toastaction';
    b.textContent = action.label;
    t.append(b);
  }
  t.className = 'show' + (isError ? ' err' : '') + (action ? ' has-action' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; toastUndo = null; }, action ? 6000 : 3400);
}

async function attempt(fn) {
  try { return await fn(); } catch (e) { toast(e.message, true); }
}

function logout(expired) {
  state.token = null;
  state.user = null;
  state.checkoutKey = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  state.cart = loadCart(null);
  go('#/login');
  if (expired) toast('Your session expired, please log in again', true);
}

// ---------- UI Helpers ----------
const emojiFor = { Clothing: '👕', Food: '🍯', Home: '🏺', Electronics: '🎧', Books: '📚', Beauty: '🌿', Toys: '🪁', Jewellery: '📿' };
const colours = ['#fde7b0', '#cfe8e4', '#f6d3d9', '#d9e4f5', '#e4dcf3', '#dcefd2'];

function thumb(p, showBadge = false) {
  const bg = colours[(p.title || '').length % colours.length];
  const emoji = emojiFor[p.category] || '🛍️';
  const url = (p.imageUrl || '').trim();
  const badge = showBadge && p.category ? `<span class="cat-badge">${esc(p.category)}</span>` : '';
  if (url) {
    return `<div class="thumb" style="background:${bg}">${badge}
      <img src="${esc(url)}" alt="${esc(p.title)}" referrerpolicy="no-referrer" loading="lazy"
        onload="this.nextElementSibling && this.nextElementSibling.remove()" onerror="this.remove()"><span>${emoji}</span></div>`;
  }
  return `<div class="thumb" style="background:${bg}">${badge}<span>${emoji}</span></div>`;
}

function miniThumb(item) {
  const bg = colours[(item.title || '').length % colours.length];
  const url = (item.imageUrl || '').trim();
  if (url) {
    return `<div class="mini-thumb" style="background:${bg}"><img src="${esc(url)}" alt="${esc(item.title)}" onerror="this.remove()"></div>`;
  }
  return `<div class="mini-thumb" style="background:${bg}">🛍️</div>`;
}

function starsHtml(avg, count) {
  const r = Number(avg || 0);
  const c = Number(count || 0);
  if (!c) return `<span class="rating-row"><span class="stars stars-muted">☆☆☆☆☆</span> <span>No ratings yet</span></span>`;
  const full = Math.round(r);
  const stars = '★'.repeat(full) + '☆'.repeat(Math.max(0, 5 - full));
  return `<span class="rating-row" title="${r.toFixed(1)} out of 5"><span class="stars">${stars}</span> <b>${r.toFixed(1)}</b> <span>(${c})</span></span>`;
}

function starPickerHtml(selected, actName = 'pickstar') {
  return `<div class="star-picker" role="radiogroup" aria-label="Star rating">
    ${[1, 2, 3, 4, 5].map((n) => `
      <button type="button" class="star-btn ${n <= selected ? 'on' : ''}" data-act="${actName}" data-val="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>
    `).join('')}
    <span class="muted" style="margin-left:6px;font-size:.88rem">${selected} / 5</span>
  </div>`;
}

function statusTag(s) {
  const kind = {
    confirmed: 'good', completed: 'good', delivered: 'good', shipped: 'good', verified: 'good', paid: 'good', active: 'good',
    failed: 'bad', cancelled: 'bad', suspended: 'bad', returned: 'bad', blocked: 'bad', hidden: 'bad',
    pending_payment: 'warn', payment_received: 'warn', pending: 'warn', processing: 'warn',
  }[s] || '';
  return `<span class="tag ${kind}">${esc(String(s).replace('_', ' '))}</span>`;
}

function stepper(status) {
  if (status === 'cancelled' || status === 'returned') return '';
  const order = ['pending', 'processing', 'shipped', 'delivered'];
  const labels = ['Placed', 'Packing', 'Shipped', 'Delivered'];
  const at = order.indexOf(status);
  return `<div class="steps">${labels.map((l, i) => `<div class="step ${i < at || status === 'delivered' ? 'done' : i === at ? 'now' : ''}">${l}</div>`).join('')}</div>`;
}

function barChart(rows, label) {
  const max = Math.max(...rows.map((r) => r.amount), 1);
  return `<div class="chart" role="img" aria-label="${esc(label)}">${rows.map((r) => `
    <div class="bar-col" title="${r.day}: ${money(r.amount)} (${r.orders} sale${r.orders === 1 ? '' : 's'})">
      <div class="bar-val">${r.amount ? '₹' + Math.round(r.amount) : ''}</div>
      <div class="cbar" style="height:${Math.max((r.amount / max) * 100, 3)}%"></div>
      <div class="bar-lab">${r.day.slice(8)}/${r.day.slice(5, 7)}</div>
    </div>`).join('')}</div>`;
}

function clearPoll() { clearTimeout(state.poll); state.poll = null; state.epoch++; }
function later(fn, ms) {
  const e = state.epoch;
  state.poll = setTimeout(() => { if (e === state.epoch) fn(); }, ms);
}

// ---------- Navigation ----------
async function renderNav() {
  const u = state.user;
  const here = (location.hash || '#/').split('?')[0];
  const link = (href, text) => `<a href="${href}" class="${here === href ? 'on' : ''}">${text}</a>`;
  let html = link('#/', 'Shop') + link('#/stores', 'Stores');
  if (!u || u.role === 'customer') html += link('#/cart', `Cart${cartCount() ? `<span class="pill">${cartCount()}</span>` : ''}`);
  if (u && u.role === 'customer') html += link('#/orders', 'My orders');
  if (u && u.role === 'vendor') html += link('#/vendor', 'Seller dashboard');
  if (u && u.role === 'admin') html += link('#/admin', 'Admin');
  if (u) html += `<a href="#/alerts" id="bell" class="${here === '#/alerts' ? 'on' : ''}">Alerts</a><button type="button" data-act="logout">Log out (${esc(u.name.split(' ')[0])})</button>`;
  else html += link('#/login', 'Log in') + link('#/signup', 'Sign up');
  $('#nav').innerHTML = html;

  if (u) {
    const e = state.epoch;
    try {
      const list = await api('/notifications');
      if (e !== state.epoch || !state.user) return;
      const unread = list.filter((n) => !n.read).length;
      if (unread && $('#bell') && !$('#bell .pill')) {
        $('#bell').insertAdjacentHTML('beforeend', `<span class="pill">${unread}</span>`);
      }
    } catch (err) { /* ignore nav notification errors */ }
  }
}

// ---------- Shop ----------
function renderChips() {
  const el = $('#chips');
  if (!el) return;
  el.innerHTML =
    ['', ...state.cats].map((c) => `<button type="button" class="chip ${!state.showSaved && state.category === c ? 'on' : ''}" data-act="category" data-c="${esc(c)}">${c || 'All items'}</button>`).join('') +
    `<button type="button" class="chip ${state.showSaved ? 'on' : ''}" data-act="saved">♥ Saved (${state.wish.length})</button>`;
}

async function shopView() {
  const showHero = !state.q && !state.category && !state.vendorFilter && !state.showSaved;
  view.innerHTML = `
    ${showHero ? `
      <section class="hero">
        <div>
          <span class="hero-kicker">✦ Independent makers, one shared cart</span>
          <h1>Handmade goods from Punjab's independent sellers</h1>
          <p>Fill one cart from several small stores and pay once. Each seller ships their own parcel, and your money is held safely until it arrives.</p>
          <div class="hero-badges">
            <span class="hero-badge">★ Verified store &amp; item ratings</span>
            <span class="hero-badge">📦 Live parcel tracking</span>
            <span class="hero-badge">🛡️ Escrow-backed returns</span>
          </div>
          <div class="hero-actions">
            <a class="btn" href="#/stores">Browse stores</a>
            ${!state.user ? '<a class="btn ghost-light" href="#/signup">Create an account</a>' : ''}
          </div>
        </div>
        <div class="hero-mosaic" aria-hidden="true">
          <img class="m1" src="/images/products/phulkari-dupatta.jpg" alt="">
          <img class="m2" src="/images/products/handloom-shawl.jpg" alt="">
          <img class="m3" src="/images/products/wild-honey.jpg" alt="">
        </div>
      </section>
    ` : `
      <div class="order-head" style="margin-bottom:14px">
        <div>
          <h1 style="margin:0">Marketplace</h1>
          <p class="muted" style="margin:2px 0 0">Browse products from verified independent sellers.</p>
        </div>
        <a class="btn ghost small" href="#/stores">View all stores</a>
      </div>
    `}
    <div class="toolbar">
      <div class="search-wrap">
        <span class="search-ico">🔍</span>
        <input id="q" placeholder="Search for honey, dupatta, spices, a store..." value="${esc(state.q)}" aria-label="Search products" autocomplete="off">
      </div>
      <select id="storeFilter" aria-label="Filter by store">
        <option value="">All stores</option>
      </select>
      <select id="sort" aria-label="Sort products">
        <option value="new" ${state.sort === 'new' ? 'selected' : ''}>Newest first</option>
        <option value="top" ${state.sort === 'top' ? 'selected' : ''}>Top rated ★</option>
        <option value="low" ${state.sort === 'low' ? 'selected' : ''}>Price: low to high</option>
        <option value="high" ${state.sort === 'high' ? 'selected' : ''}>Price: high to low</option>
      </select>
    </div>
    <div class="chips" id="chips"></div>
    <div class="grid" id="grid">${'<div class="skeleton"></div>'.repeat(4)}</div>`;

  const e = state.epoch;
  await attempt(async () => {
    try {
      const [cats, stores] = await Promise.all([api('/catalogue/categories'), api('/catalogue/stores')]);
      if (e !== state.epoch) return;
      state.cats = cats;
      state.stores = stores;
      const sf = $('#storeFilter');
      if (sf) {
        sf.innerHTML = `<option value="">All stores (${stores.length})</option>` +
          stores.map((s) => `<option value="${esc(s.userId)}" ${state.vendorFilter === s.userId ? 'selected' : ''}>${esc(s.storeName)}${s.ratingCount ? ` (★ ${Number(s.ratingAvg).toFixed(1)})` : ''}</option>`).join('');
      }
      renderChips();
      await loadProducts();
    } catch (err) {
      if ($('#grid')) $('#grid').innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Could not load products</h3><p>${esc(err.message)}</p></div>`;
      throw err;
    }
  });
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category) params.set('category', state.category);
  if (state.vendorFilter) params.set('vendor', state.vendorFilter);
  state.products = await api('/catalogue/products?' + params);
  paintProducts();
}

function paintProducts(targetEl = $('#grid'), sourceList = state.products) {
  const grid = targetEl;
  if (!grid) return;
  let list = sourceList.slice();
  if (grid.id === 'grid' && state.showSaved) list = list.filter((p) => state.wish.includes(p._id));
  if (state.sort === 'low') list.sort((a, b) => a.price - b.price);
  if (state.sort === 'high') list.sort((a, b) => b.price - a.price);
  if (state.sort === 'top') list.sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0) || (b.ratingCount || 0) - (a.ratingCount || 0));

  if (!list.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>Nothing found</h3>
      <p>${state.showSaved ? 'Tap the heart on a product to save it here.' : 'Try another search or filter. If this is a fresh install, log in as Admin and click "Load demo data".'}</p></div>`;
    return;
  }
  const canBuy = !state.user || state.user.role === 'customer';
  grid.innerHTML = list.map((p) => `
    <article class="product" data-act="open" data-id="${p._id}">
      ${thumb(p, true)}
      <button type="button" class="heart ${state.wish.includes(p._id) ? 'on' : ''}" data-act="wish" data-id="${p._id}" aria-label="Save ${esc(p.title)}">♥</button>
      <div class="body">
        <h3>${esc(p.title)}</h3>
        ${starsHtml(p.ratingAvg, p.ratingCount)}
        <button type="button" class="store-link" data-act="gotostore" data-v="${esc(p.vendorId)}">
          <span>by ${esc(p.storeName)}</span>
          ${p.storeRatingCount ? `<span class="rating-pill">★ ${Number(p.storeRatingAvg).toFixed(1)}</span>` : ''}
        </button>
        <span class="prod-desc">${esc(p.description || '')}</span>
        ${p.stock <= 5 ? `<span class="low">Only ${p.stock} left in stock</span>` : ''}
        <div class="row">
          <span class="price">${money(p.price)}</span>
          ${canBuy ? `<button type="button" class="btn small" data-act="add" data-id="${p._id}">Add to cart</button>` : ''}
        </div>
      </div>
    </article>`).join('');
}

function addToCart(p, qty) {
  if (!p) return false;
  if (state.user && state.user.role !== 'customer') {
    toast('Switch to a customer account to buy items', true);
    return false;
  }
  const found = state.cart.find((i) => i.productId === p._id);
  const have = found ? found.qty : 0;
  if (have + qty > p.stock) { toast(`Only ${p.stock} in stock`, true); return false; }
  if (found) {
    found.qty += qty;
    found.stock = p.stock;
    found.imageUrl = p.imageUrl || found.imageUrl;
  } else {
    state.cart.push({
      productId: p._id,
      title: p.title,
      price: p.price,
      storeName: p.storeName,
      vendorId: p.vendorId,
      stock: p.stock,
      imageUrl: p.imageUrl || '',
      qty,
    });
  }
  state.checkoutKey = null;
  saveCart();
  renderNav();
  toast(`${p.title} added to cart`);
  return true;
}

// ---------- Product Modal + Item Reviews ----------
async function openModal(p) {
  if (!p) return;
  state.modalStar = 5;
  const canBuy = !state.user || state.user.role === 'customer';
  const isCustomer = state.user && state.user.role === 'customer';
  const m = $('#modal');
  m.hidden = false;
  m.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(p.title)}">
      <button type="button" class="x" data-act="closemodal" aria-label="Close">×</button>
      ${thumb(p, true)}
      <div class="dbody">
        <h2 style="margin-bottom:4px">${esc(p.title)}</h2>
        <div id="m-rating" style="margin-bottom:8px">${starsHtml(p.ratingAvg, p.ratingCount)}</div>
        <p style="margin:0 0 10px">
          <button type="button" class="store-link" data-act="gotostore" data-v="${esc(p.vendorId)}">
            Sold by <b>${esc(p.storeName)}</b>
            ${p.storeRatingCount ? `<span class="rating-pill">★ ${Number(p.storeRatingAvg).toFixed(1)} (${p.storeRatingCount})</span>` : '<span class="muted">· Visit store</span>'}
          </button>
        </p>
        <p style="margin:0 0 10px">${esc(p.description || 'The seller has not added a description yet.')}</p>
        <div style="display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <span class="price" style="font-size:1.45rem">${money(p.price)}</span>
          <span class="${p.stock <= 5 ? 'low' : 'muted'}">${p.stock <= 5 ? `Hurry, only ${p.stock} left` : `${p.stock} in stock`}</span>
        </div>
        ${canBuy ? `<div class="buyrow">
          <input id="mqty" type="number" min="1" max="${p.stock}" value="1" aria-label="Quantity">
          <button type="button" class="btn" data-act="modaladd" data-id="${p._id}" style="flex:1">Add to cart</button>
        </div>` : '<p class="muted" style="margin-top:12px">Log in with a customer account to buy.</p>'}

        <div class="review-box">
          <h3 style="margin-bottom:6px">Customer Reviews</h3>
          ${isCustomer ? `
            <form data-form="product-review" data-id="${p._id}" style="margin-bottom:12px">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
                <span style="font-weight:600;font-size:.9rem">Rate this item:</span>
                <span id="modal-stars">${starPickerHtml(state.modalStar, 'pickmodalstar')}</span>
              </div>
              <textarea name="comment" rows="2" placeholder="Share your experience with this item..." style="margin-top:8px"></textarea>
              <button class="btn small dark" style="margin-top:8px">Submit rating</button>
            </form>
          ` : `<p class="muted" style="font-size:.86rem;margin:4px 0 10px">${state.user ? 'Only customer accounts can submit product reviews.' : '<a href="#/login" data-act="closemodal">Log in as a customer</a> to rate this item.'}</p>`}
          <div id="m-reviews"><p class="muted" style="font-size:.88rem">Loading reviews...</p></div>
        </div>
      </div>
    </div>`;

  try {
    const res = await api(`/catalogue/products/${p._id}/reviews`);
    if ($('#m-rating')) $('#m-rating').innerHTML = starsHtml(res.ratingAvg, res.ratingCount);
    if ($('#m-reviews')) $('#m-reviews').innerHTML = renderReviewList(res.reviews);
  } catch (e) {
    if ($('#m-reviews')) $('#m-reviews').innerHTML = '<p class="muted">Could not load reviews.</p>';
  }
}

function renderReviewList(reviews) {
  if (!reviews || !reviews.length) return '<p class="muted" style="margin:0;font-size:.88rem">No reviews yet. Be the first to rate!</p>';
  return reviews.map((r) => `
    <div class="review-item">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
        <b>${esc(r.userName || 'Customer')}</b>
        <span class="stars" style="font-size:.85rem">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
      </div>
      ${r.comment ? `<p style="margin:3px 0 2px;font-size:.9rem">${esc(r.comment)}</p>` : ''}
      <span class="muted" style="font-size:.76rem">${fmtDate(r.updatedAt || r.createdAt)}</span>
    </div>`).join('');
}

function closeModal() { $('#modal').hidden = true; }

// ---------- Stores Directory & Storefront ----------
async function storesView() {
  view.innerHTML = `
    <div class="order-head" style="margin-bottom:18px">
      <div>
        <h1>Independent Stores</h1>
        <p class="muted" style="margin:0">Explore verified sellers, check their store star ratings, and leave a review.</p>
      </div>
      <a class="btn ghost small" href="#/">Back to Shop</a>
    </div>
    <div class="grid" id="store-grid">${'<div class="skeleton" style="height:200px"></div>'.repeat(3)}</div>`;
  const e = state.epoch;
  await attempt(async () => {
    const stores = await api('/catalogue/stores');
    if (e !== state.epoch) return;
    state.stores = stores;
    if (!stores.length) {
      $('#store-grid').innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>No verified stores yet</h3><p>Log in as Admin to approve sellers or load demo data.</p></div>`;
      return;
    }
    $('#store-grid').innerHTML = stores.map((s) => `
      <div class="panel" style="margin-bottom:0;display:flex;flex-direction:column;gap:8px">
        <div class="order-head" style="margin:0">
          <h2 style="margin:0;font-size:1.2rem">${esc(s.storeName)}</h2>
          <span class="tag good">Verified</span>
        </div>
        ${starsHtml(s.ratingAvg, s.ratingCount)}
        <p class="muted" style="margin:0;flex:1">${esc(s.description || 'Independent Haat seller')}</p>
        <div class="order-head" style="margin:8px 0 0;padding-top:10px;border-top:1px solid var(--line)">
          <span class="muted" style="font-size:.86rem">${s.productCount} active item${s.productCount === 1 ? '' : 's'}</span>
          <a class="btn small" href="#/store/${esc(s.userId)}">Visit &amp; Rate Store</a>
        </div>
      </div>`).join('');
  });
}

async function storeDetailView(vendorId) {
  state.storeStar = 5;
  view.innerHTML = '<p class="muted">Loading store...</p>';
  const e = state.epoch;
  await attempt(async () => {
    const data = await api(`/catalogue/stores/${vendorId}`);
    if (e !== state.epoch) return;
    const { store, products, reviews } = data;
    state.products = products;
    const isCustomer = state.user && state.user.role === 'customer';

    view.innerHTML = `
      <div style="margin-bottom:14px"><a href="#/stores" class="muted">← All stores</a></div>
      <div class="panel">
        <div class="order-head">
          <div>
            <h1 style="margin:0">${esc(store.storeName)}</h1>
            <p class="muted" style="margin:4px 0 8px">${esc(store.description || 'Verified independent store on Haat')}</p>
            <div id="s-rating">${starsHtml(store.ratingAvg, store.ratingCount)}</div>
          </div>
          <span class="tag good">Verified Store</span>
        </div>

        <div class="review-box">
          <h3 style="margin-bottom:6px">Store Ratings &amp; Reviews</h3>
          ${isCustomer ? `
            <form data-form="store-review" data-id="${esc(store.userId)}" style="margin-bottom:12px">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
                <span style="font-weight:600;font-size:.9rem">Rate ${esc(store.storeName)}:</span>
                <span id="store-stars">${starPickerHtml(state.storeStar, 'pickstorestar')}</span>
              </div>
              <textarea name="comment" rows="2" placeholder="How was packaging, shipping speed, and seller communication?" style="margin-top:8px"></textarea>
              <button class="btn small dark" style="margin-top:8px">Submit Store Rating</button>
            </form>
          ` : `<p class="muted" style="font-size:.88rem;margin:4px 0 10px">${state.user ? 'Only customer accounts can rate stores.' : '<a href="#/login">Log in as a customer</a> to rate this store.'}</p>`}
          <div id="s-reviews">${renderReviewList(reviews)}</div>
        </div>
      </div>

      <h2>Products from ${esc(store.storeName)} (${products.length})</h2>
      <div class="grid" id="store-products"></div>`;
    paintProducts($('#store-products'), products);
  });
}

// ---------- Cart + Checkout ----------
// Prices and stock in localStorage go stale, so refresh them from the catalogue whenever the cart opens.
async function syncCart() {
  if (!state.cart.length) return;
  try {
    const list = await api('/catalogue/products');
    const byId = new Map(list.map((p) => [p._id, p]));
    const complete = list.length < 100; // the list endpoint caps at 100, so only trust "missing" below that
    for (const item of state.cart) {
      const p = byId.get(item.productId);
      if (p) {
        item.title = p.title; item.price = p.price; item.stock = p.stock;
        item.imageUrl = p.imageUrl || item.imageUrl; item.storeName = p.storeName;
        item.gone = p.stock < 1;
        if (p.stock > 0 && item.qty > p.stock) item.qty = p.stock;
      } else if (complete) {
        item.gone = true;
      }
    }
    saveCart();
  } catch (e) { /* offline or API down: show the cart as saved */ }
}

function removeFromCart(ids, label) {
  const removed = state.cart.filter((i) => ids.includes(i.productId));
  if (!removed.length) return;
  state.cart = state.cart.filter((i) => !ids.includes(i.productId));
  state.checkoutKey = null;
  saveCart(); cartView(); renderNav();
  toast(label || `Removed ${removed[0].title}`, false, {
    label: 'Undo',
    run: () => { state.cart.push(...removed); saveCart(); cartView(); renderNav(); },
  });
}

function cartView() {
  if (!state.cart.length) {
    view.innerHTML = `<div class="empty"><h2>Your cart is empty</h2><p>Add something from a local store and it will show up here.</p><a class="btn" href="#/">Start shopping</a></div>`;
    return;
  }
  const groups = {};
  state.cart.forEach((i) => (groups[i.storeName] = groups[i.storeName] || []).push(i));
  const gone = state.cart.filter((i) => i.gone);
  const total = state.cart.filter((i) => !i.gone).reduce((s, i) => s + i.price * i.qty, 0);
  const n = Object.keys(groups).length;
  const count = cartCount();

  view.innerHTML = `
    <div class="order-head" style="margin-bottom:14px">
      <h1 style="margin:0">Your cart <span class="muted" style="font-size:1rem;font-weight:500">${count} item${count === 1 ? '' : 's'}</span></h1>
      <button type="button" class="btn ghost small remove-btn" data-act="clearcart">Empty cart</button>
    </div>
    ${gone.length ? `<div class="notice bad"><span>${gone.length === 1 ? `<b>${esc(gone[0].title)}</b> is` : `${gone.length} items are`} no longer available.</span>
      <button type="button" class="btn small danger" data-act="removegone">Remove unavailable</button></div>` : ''}
    <div class="cart-layout">
      <div>
        ${Object.entries(groups).map(([store, items]) => `
          <section class="panel">
            <div class="order-head" style="margin-bottom:6px">
              <h3 style="margin:0">${esc(store)}</h3>
              <span class="tag">Ships as its own parcel</span>
            </div>
            ${items.map((i) => `
              <div class="line ${i.gone ? 'is-gone' : ''}">
                <div class="cart-item-left">
                  ${miniThumb(i)}
                  <div>
                    <b>${esc(i.title)}</b><br>
                    ${i.gone ? '<span class="low">Out of stock or removed by the seller</span>' : `<span class="muted">${money(i.price)} each</span>`}
                  </div>
                </div>
                <div class="cart-controls">
                  ${i.gone ? '' : `<div class="qty">
                    <button type="button" class="qty-btn" data-act="dec" data-id="${i.productId}" aria-label="Decrease quantity of ${esc(i.title)}">−</button>
                    <span aria-live="polite">${i.qty}</span>
                    <button type="button" class="qty-btn" data-act="inc" data-id="${i.productId}" aria-label="Increase quantity of ${esc(i.title)}">+</button>
                  </div>
                  <b class="line-total">${money(i.price * i.qty)}</b>`}
                  <button type="button" class="remove-link" data-act="remove" data-id="${i.productId}" aria-label="Remove ${esc(i.title)} from cart">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>
                    Remove
                  </button>
                </div>
              </div>`).join('')}
            <p class="muted" style="margin:10px 0 0;text-align:right">Subtotal from this seller: <b>${money(items.filter((i) => !i.gone).reduce((s, i) => s + i.price * i.qty, 0))}</b></p>
          </section>`).join('')}
      </div>
      <form class="panel summary" data-form="checkout">
        <h2>Order summary</h2>
        <div class="sum-row"><span>${count} item${count === 1 ? '' : 's'}</span><span>${money(total)}</span></div>
        <div class="sum-row muted"><span>Delivery</span><span>Free</span></div>
        <div class="sum-row total"><span>Total</span><span>${money(total)}</span></div>
        <p class="muted" style="margin:2px 0 0;font-size:.86rem">${n} seller${n > 1 ? 's' : ''}, so ${n} separate parcel${n > 1 ? 's' : ''}.</p>
        ${state.user ? '' : `<div class="review-box" style="margin:12px 0"><p style="margin:0 0 8px;font-size:.9rem">Log in to place your order. Your cart will be kept.</p><a class="btn small dark" href="#/login">Log in to continue</a></div>`}
        <label for="address">Delivery address</label>
        <textarea id="address" name="address" rows="3" required placeholder="House no, street, city, PIN"></textarea>
        <label for="method">Payment method</label>
        <select id="method" name="method">
          <option value="card">Card ending 4242 (approved)</option>
          <option value="test-fail">Test card (declined)</option>
        </select>
        <button class="btn" style="width:100%;margin-top:16px" ${gone.length ? 'disabled' : ''}>Pay ${money(total)}</button>
        <p class="muted" style="margin:10px 0 0;font-size:.8rem">This is a demo store. No real money is charged.</p>
      </form>
    </div>`;
}

// ---------- Customer Orders ----------
function orderCards(orders) {
  return orders.map((o) => `
    <div class="order-card">
      <div class="order-head">
        <div><b>Order #${o._id.slice(-6).toUpperCase()}</b> <span class="muted">${new Date(o.createdAt).toLocaleString('en-IN')}</span></div>
        <div>${statusTag(o.status)} <b>${money(o.totalAmount)}</b></div>
      </div>
      ${o.failureReason ? `<p class="low">${esc(o.failureReason)}</p>` : ''}
      ${o.subOrders.map((s) => `
        <div class="sub">
          <div class="order-head" style="margin:0">
            <a href="#/store/${esc(s.vendorId)}"><b>${esc(s.vendorName)}</b></a>
            <span>${statusTag(s.status)} <b>${money(s.amount)}</b></span>
          </div>
          <div class="muted" style="margin-top:4px">${s.items.map((i) => `${esc(i.title)} × ${i.qty}`).join(', ')}</div>
          ${stepper(s.status)}
          ${s.trackingNo ? `<div class="muted" style="margin-top:4px">Tracking: <b>${esc(s.trackingNo)}</b></div>` : ''}
          ${s.status === 'delivered' ? `
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
              <a class="btn small" href="#/store/${esc(s.vendorId)}">★ Rate ${esc(s.vendorName)}</a>
              ${s.items.map((i) => `<button type="button" class="btn ghost small" data-act="rateitem" data-id="${i.productId}">★ Rate ${esc(i.title)}</button>`).join('')}
              <button type="button" class="btn ghost small remove-btn" data-act="return" data-o="${o._id}" data-v="${s.vendorId}">Return parcel</button>
            </div>` : ''}
        </div>`).join('')}
    </div>`).join('');
}

async function ordersView(first = true) {
  if (first) view.innerHTML = '<h1>My orders</h1><p class="muted">Loading...</p>';
  const e = state.epoch;
  await attempt(async () => {
    const orders = await api('/orders');
    if (e !== state.epoch) return;
    if (!orders.length) {
      view.innerHTML = `<h1>My orders</h1><div class="empty"><p>You have not ordered anything yet.</p><a class="btn" href="#/">Start shopping</a></div>`;
      return;
    }
    view.innerHTML = `<h1>My orders</h1><p class="muted">Live status updates automatically while sellers pack and ship your parcels.</p>` + orderCards(orders);
    later(() => ordersView(false), 3000);
  });
}

// ---------- Login / Signup ----------
function authView(mode) {
  const signup = mode === 'signup';
  view.innerHTML = `
    <form class="panel narrow" data-form="${mode}">
      <h1>${signup ? 'Create your account' : 'Welcome back'}</h1>
      <p class="muted" style="margin-top:0">${signup ? 'Join Haat as a shopper or independent seller.' : 'Sign in to track orders, rate stores, or manage your shop.'}</p>
      ${signup ? `<label for="name">Your name</label><input id="name" name="name" required placeholder="Priya Sharma">` : ''}
      <label for="email">Email</label><input id="email" name="email" type="email" required placeholder="you@example.com">
      <label for="password">Password</label><input id="password" name="password" type="password" minlength="6" required placeholder="At least 6 characters">
      ${signup ? `<label for="role">I want to</label>
        <select id="role" name="role"><option value="customer">Buy things (Customer)</option><option value="vendor">Sell things (Vendor)</option></select>` : ''}
      <button class="btn" style="width:100%;margin-top:18px">${signup ? 'Create account' : 'Log in'}</button>
      <p class="muted" style="text-align:center;margin-bottom:0">${signup ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/signup">Sign up</a>'}</p>
      ${signup ? '' : `
        <div class="demo-box">
          <div class="muted" style="font-size:.84rem;font-weight:600">Quick demo logins (after demo data is loaded):</div>
          <div class="demo-pills">
            <button type="button" class="btn ghost small" data-act="demologin" data-e="admin@haat.local" data-p="admin123">Admin</button>
            <button type="button" class="btn ghost small" data-act="demologin" data-e="customer@haat.demo" data-p="demo123">Customer</button>
            <button type="button" class="btn ghost small" data-act="demologin" data-e="seller1@haat.demo" data-p="demo123">Seller 1</button>
            <button type="button" class="btn ghost small" data-act="demologin" data-e="seller2@haat.demo" data-p="demo123">Seller 2</button>
            <button type="button" class="btn ghost small" data-act="demologin" data-e="seller3@haat.demo" data-p="demo123">Seller 3</button>
          </div>
        </div>`}
    </form>`;
}

// ---------- Seller Dashboard ----------
function vendorOrdersHtml(orders) {
  if (!orders.length) return '<p class="muted">No orders yet. Paid orders appear here automatically.</p>';
  return orders.map((o) => `
    <div class="order-card">
      <div class="order-head">
        <div><b>Order #${String(o.orderId).slice(-6).toUpperCase()}</b> for ${esc(o.customerName)}</div>
        ${statusTag(o.subOrder.status)}
      </div>
      <div>${o.subOrder.items.map((i) => `${esc(i.title)} × ${i.qty}`).join(', ')} <b>· ${money(o.subOrder.amount)}</b></div>
      <div class="muted">Ship to: ${esc(o.address)}</div>
      ${stepper(o.subOrder.status)}
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        ${o.subOrder.status === 'processing' ? `
          <input id="trk-${o.orderId}" placeholder="Tracking # (optional)" style="width:190px;padding:6px 10px;font-size:.88rem">
          <button type="button" class="btn small" data-act="ship" data-o="${o.orderId}">Mark shipped</button>
          <button type="button" class="btn danger small" data-act="cancelsub" data-o="${o.orderId}">Cancel my part</button>` : ''}
        ${o.subOrder.status === 'shipped' ? `<button type="button" class="btn small" data-act="deliver" data-o="${o.orderId}">Mark delivered</button>` : ''}
      </div>
    </div>`).join('');
}

function vendorProductsTable(products) {
  if (!products.length) return '<p class="muted">You have not listed any products yet.</p>';
  return `<div class="scroll"><table>
    <tr><th>Item</th><th>Category</th><th>Price</th><th>Stock</th><th>Rating</th><th>Status</th><th>Actions</th></tr>
    ${products.map((p) => `<tr>
      <td><div style="display:flex;align-items:center;gap:10px">${miniThumb(p)}<b>${esc(p.title)}</b></div></td>
      <td>${esc(p.category)}</td>
      <td>${money(p.price)}</td>
      <td>${p.stock <= 5 ? `<span class="tag ${p.stock === 0 ? 'bad' : 'warn'}">${p.stock} left</span>` : p.stock}</td>
      <td>${starsHtml(p.ratingAvg, p.ratingCount)}</td>
      <td>${statusTag(p.status)}</td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn ghost small" data-act="editprod" data-id="${p._id}">Edit</button>
          ${p.status === 'active'
            ? `<button type="button" class="btn ghost small" data-act="hide" data-id="${p._id}">Hide</button>`
            : `<button type="button" class="btn small" data-act="show" data-id="${p._id}">Show</button>`}
        </div>
      </td>
    </tr>`).join('')}</table></div>`;
}

function earningsHtml(earn) {
  return `<div class="stats">
    <div class="stat"><b>${money(earn.held)}</b><span>Held in escrow</span></div>
    <div class="stat"><b>${money(earn.available)}</b><span>Ready for next payout</span></div>
    <div class="stat"><b>${money(earn.paid)}</b><span>Paid to your account</span></div>
  </div>`;
}

async function refreshVendorLive() {
  if (!$('#vorders')) return;
  const e = state.epoch;
  try {
    const [earn, orders, products] = await Promise.all([
      api('/payouts/me'), api('/orders/vendor/list'), api('/catalogue/my-products')]);
    if (e !== state.epoch) return;
    state.vendorProducts = products;
    if ($('#vstats')) $('#vstats').innerHTML = earningsHtml(earn);
    if ($('#vchart')) $('#vchart').innerHTML = barChart(earn.daily, 'Your earnings in the last 7 days');
    $('#vorders').innerHTML = vendorOrdersHtml(orders);
    if ($('#vproducts')) $('#vproducts').innerHTML = vendorProductsTable(products);
  } catch (err) { /* try again next tick */ }
  later(refreshVendorLive, 4500);
}

async function vendorView() {
  view.innerHTML = '<h1>Seller dashboard</h1><p class="muted">Loading...</p>';
  const e = state.epoch;
  await attempt(async () => {
    const vendor = await api('/vendors/me');
    if (e !== state.epoch) return;

    if (!vendor) {
      view.innerHTML = `
        <h1>Open your store</h1>
        <p class="muted">Tell us about your shop. The admin verifies your store before your products go live.</p>
        <form class="panel" data-form="onboard" style="max-width:560px">
          <label for="storeName">Store name</label><input id="storeName" name="storeName" required>
          <label for="description">What do you sell?</label><textarea id="description" name="description" rows="2"></textarea>
          <label for="kyc">KYC documents (comma separated)</label>
          <input id="kyc" name="kyc" placeholder="PAN card, GST certificate, Cancelled cheque">
          <label for="acct">Payout account id</label>
          <input id="acct" name="acct" placeholder="Leave empty to use a demo account">
          <button class="btn" style="margin-top:16px">Send for verification</button>
        </form>`;
      return;
    }
    if (vendor.status !== 'verified') {
      view.innerHTML = `<h1>${esc(vendor.storeName)}</h1>
        <div class="panel">${statusTag(vendor.status)}
        <p>${vendor.status === 'pending'
          ? 'Your documents are with the admin. You can start listing products as soon as they verify your store. Checking automatically...'
          : 'Your store is suspended. Contact the platform admin.'}</p></div>`;
      if (vendor.status === 'pending') later(vendorView, 4000);
      return;
    }

    const [earn, products, orders, storeRev] = await Promise.all([
      api('/payouts/me'),
      api('/catalogue/my-products'),
      api('/orders/vendor/list'),
      api(`/catalogue/stores/${vendor.userId}/reviews`).catch(() => ({ reviews: [] })),
    ]);
    if (e !== state.epoch) return;
    state.vendorProducts = products;

    view.innerHTML = `
      <div class="order-head" style="margin-bottom:14px">
        <div>
          <h1 style="margin:0">${esc(vendor.storeName)}</h1>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px">
            ${starsHtml(vendor.ratingAvg, vendor.ratingCount)}
            <span class="muted">· Platform commission: ${vendor.commissionPct}%</span>
          </div>
        </div>
        <a class="btn ghost small" href="#/store/${esc(vendor.userId)}">View public store</a>
      </div>

      <div id="vstats">${earningsHtml(earn)}</div>

      <div class="cols">
        <div class="panel"><h2>Your earnings, last 7 days</h2><div id="vchart">${barChart(earn.daily, 'Your earnings in the last 7 days')}</div></div>
        <div class="panel"><h2>Store reviews</h2>${renderReviewList(storeRev.reviews)}</div>
      </div>

      <div class="panel"><h2>Orders to fulfil</h2><div id="vorders">${vendorOrdersHtml(orders)}</div></div>

      <div class="cols">
        <form class="panel" data-form="product">
          <h2>Add a product</h2>
          <label for="title">Title</label><input id="title" name="title" required placeholder="Handcrafted ceramic bowl">
          <label for="pdesc">Description</label><input id="pdesc" name="description" placeholder="Short description for shoppers">
          <label for="category">Category</label>
          <select id="category" name="category">${Object.keys(emojiFor).map((c) => `<option>${c}</option>`).join('')}</select>
          <div class="cols" style="gap:12px">
            <div><label for="price">Price (₹)</label><input id="price" name="price" type="number" min="1" step="0.01" required></div>
            <div><label for="stock">Stock</label><input id="stock" name="stock" type="number" min="0" required></div>
          </div>
          <label for="img">Product image URL (or pick a sample below)</label>
          <input id="img" name="imageUrl" placeholder="/images/products/phulkari-dupatta.jpg or https://...">
          <div class="preset-grid">
            ${PRESET_IMAGES.slice(0, 6).map((pi) => `
              <button type="button" class="preset-img" title="${esc(pi.label)}" data-act="pickpreset" data-target="#img" data-url="${pi.url}">
                <img src="${pi.url}" alt="${esc(pi.label)}">
              </button>`).join('')}
          </div>
          <button class="btn" style="margin-top:16px">List product</button>
        </form>

        <div class="panel"><h2>Payout history</h2>
          ${earn.payouts.length ? earn.payouts.map((p) => `
            <div class="line"><div><b>${money(p.netAmount)}</b><br><span class="muted">Sales ${money(p.grossAmount)} − commission ${money(p.commission)} − refunds ${money(p.refunds)}</span></div>
            <span class="muted">${new Date(p.createdAt).toLocaleDateString('en-IN')}</span></div>`).join('')
            : '<p class="muted">No payouts yet. Admin settles delivered orders.</p>'}
        </div>
      </div>

      <div class="panel"><h2>Your products</h2><div id="vproducts">${vendorProductsTable(products)}</div></div>`;
    later(refreshVendorLive, 4500);
  });
}

function openEditProductModal(p) {
  if (!p) return;
  const m = $('#modal');
  m.hidden = false;
  m.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Edit ${esc(p.title)}">
      <button type="button" class="x" data-act="closemodal" aria-label="Close">×</button>
      <div class="dbody">
        <h2>Edit product</h2>
        <form data-form="editproduct" data-id="${p._id}">
          <label for="ep-title">Title</label><input id="ep-title" name="title" value="${esc(p.title)}" required>
          <label for="ep-desc">Description</label><input id="ep-desc" name="description" value="${esc(p.description || '')}">
          <label for="ep-cat">Category</label>
          <select id="ep-cat" name="category">${Object.keys(emojiFor).map((c) => `<option ${p.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <div class="cols" style="gap:12px">
            <div><label for="ep-price">Price (₹)</label><input id="ep-price" name="price" type="number" min="1" step="0.01" value="${p.price}" required></div>
            <div><label for="ep-stock">Stock</label><input id="ep-stock" name="stock" type="number" min="0" value="${p.stock}" required></div>
          </div>
          <label for="ep-img">Image URL</label><input id="ep-img" name="imageUrl" value="${esc(p.imageUrl || '')}" placeholder="https://... or /images/products/...">
          <div class="preset-grid">
            ${PRESET_IMAGES.map((pi) => `
              <button type="button" class="preset-img ${p.imageUrl === pi.url ? 'on' : ''}" title="${esc(pi.label)}" data-act="pickpreset" data-target="#ep-img" data-url="${pi.url}">
                <img src="${pi.url}" alt="${esc(pi.label)}">
              </button>`).join('')}
          </div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="btn" style="flex:1">Save changes</button>
            <button type="button" class="btn ghost" data-act="closemodal">Cancel</button>
          </div>
        </form>
      </div>
    </div>`;
}

// ---------- Admin Dashboard ----------
function healthHtml(h) {
  const names = { gateway: h.gateway, ...h.services };
  const dots = Object.entries(names).map(([n, v]) => `<div class="svc"><span class="dot ${v === 'up' ? '' : 'down'}"></span>${esc(n)}</div>`).join('');
  const queues = (h.queues || []).filter((q) => !q.name.startsWith('amq.')).map((q) =>
    `<span class="tag ${q.waiting ? 'warn' : ''}">${esc(q.name.replace('.events', ''))}: ${q.waiting} waiting</span>`).join('');
  return `<div class="health">${dots}</div><div class="queues">${queues}</div>`;
}

async function refreshHealth() {
  const box = $('#health');
  if (!box) return;
  const e = state.epoch;
  try {
    const h = await api('/system/health');
    if (e !== state.epoch) return;
    box.innerHTML = healthHtml(h);
  } catch (err) { /* ignore */ }
  later(refreshHealth, 3500);
}

async function adminView() {
  view.innerHTML = '<h1>Admin Control Center</h1><p class="muted">Loading platform data...</p>';
  const e = state.epoch;
  await attempt(async () => {
    const [vendors, summary, payouts, daily, allProducts, usersData, allOrders] = await Promise.all([
      api('/admin/vendors'),
      api('/payments/summary'),
      api('/payouts'),
      api('/payments/daily'),
      api('/admin/products'),
      api('/auth/admin/users'),
      api('/orders/admin/all'),
    ]);
    if (e !== state.epoch) return;

    const lowCount = allProducts.filter((p) => p.stock <= 5 && p.stock > 0).length;
    const outCount = allProducts.filter((p) => p.stock === 0).length;
    const uStats = usersData.stats || {};

    const tabBtn = (id, label) => `<button type="button" class="tab-btn ${state.adminTab === id ? 'on' : ''}" data-act="admintab" data-tab="${id}">${label}</button>`;

    let bodyHtml = '';
    if (state.adminTab === 'overview') {
      bodyHtml = `
        <div class="stats">
          <div class="stat"><b>${summary.orders}</b><span>Paid orders</span></div>
          <div class="stat"><b>${money(summary.grossSales)}</b><span>Gross sales</span></div>
          <div class="stat"><b>${money(summary.platformCommission)}</b><span>Commission</span></div>
          <div class="stat"><b>${money(summary.held)}</b><span>Held in escrow</span></div>
          <div class="stat"><b>${uStats.loggedInCustomers ?? 0} / ${uStats.customers ?? 0}</b><span>Customers logged in</span></div>
          <div class="stat"><b>${allProducts.length} (${lowCount + outCount} low/out)</b><span>Total SKUs</span></div>
        </div>
        <div class="cols">
          <div class="panel"><h2>Sales, last 7 days</h2>${barChart(daily, 'Gross sales in the last 7 days')}</div>
          <div class="panel"><h2>System health &amp; RabbitMQ queues</h2>
            <div id="health"><p class="muted">Checking services...</p></div>
            <p class="muted" style="font-size:.85rem;margin-bottom:0">Stop a service (e.g. <code>docker compose stop payments</code>) to watch events buffer and drain on restart.</p>
          </div>
        </div>`;
    } else if (state.adminTab === 'stock') {
      let filtered = allProducts.slice();
      if (state.adminStockFilter === 'low') filtered = filtered.filter((p) => p.stock > 0 && p.stock <= 5);
      if (state.adminStockFilter === 'out') filtered = filtered.filter((p) => p.stock === 0);
      if (state.adminStockFilter === 'hidden') filtered = filtered.filter((p) => p.status === 'hidden');
      if (state.adminStockSearch) {
        const q = state.adminStockSearch.toLowerCase();
        filtered = filtered.filter((p) => (p.title || '').toLowerCase().includes(q) || (p.storeName || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
      }
      bodyHtml = `
        <div class="stats">
          <div class="stat"><b>${allProducts.length}</b><span>Total items</span></div>
          <div class="stat"><b>${allProducts.reduce((s, p) => s + (p.stock || 0), 0)}</b><span>Total units in stock</span></div>
          <div class="stat"><b>${lowCount}</b><span>Low stock (≤ 5)</span></div>
          <div class="stat"><b>${outCount}</b><span>Out of stock (0)</span></div>
        </div>
        <div class="panel">
          <div class="order-head">
            <h2 style="margin:0">Platform Stock &amp; Inventory Access</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="admin-stock-q" placeholder="Filter item or seller..." value="${esc(state.adminStockSearch)}" style="width:210px">
              <select id="admin-stock-f" style="width:auto">
                <option value="all" ${state.adminStockFilter === 'all' ? 'selected' : ''}>All items (${allProducts.length})</option>
                <option value="low" ${state.adminStockFilter === 'low' ? 'selected' : ''}>Low stock (${lowCount})</option>
                <option value="out" ${state.adminStockFilter === 'out' ? 'selected' : ''}>Out of stock (${outCount})</option>
                <option value="hidden" ${state.adminStockFilter === 'hidden' ? 'selected' : ''}>Hidden</option>
              </select>
            </div>
          </div>
          ${filtered.length ? `<div class="scroll"><table>
            <tr><th>Product</th><th>Seller</th><th>Price</th><th>Rating</th><th>Status</th><th>Stock Control</th><th>Visibility</th></tr>
            ${filtered.map((p) => `<tr>
              <td><div style="display:flex;align-items:center;gap:10px">${miniThumb(p)}<div><b>${esc(p.title)}</b><br><span class="muted" style="font-size:.8rem">${esc(p.category)}</span></div></div></td>
              <td>${esc(p.storeName)}<br>${statusTag(p.vendorStatus)}</td>
              <td>${money(p.price)}</td>
              <td>${starsHtml(p.ratingAvg, p.ratingCount)}</td>
              <td>${statusTag(p.status)} ${p.stock === 0 ? '<span class="tag bad">Out</span>' : p.stock <= 5 ? '<span class="tag warn">Low</span>' : ''}</td>
              <td>
                <div style="display:flex;gap:6px;align-items:center">
                  <input id="astock-${p._id}" type="number" min="0" value="${p.stock}" style="width:82px;padding:6px 8px">
                  <button type="button" class="btn small" data-act="adminstock" data-id="${p._id}">Save</button>
                </div>
              </td>
              <td>
                ${p.status === 'active'
                  ? `<button type="button" class="btn ghost small" data-act="adminprodstatus" data-id="${p._id}" data-s="hidden">Hide</button>`
                  : `<button type="button" class="btn dark small" data-act="adminprodstatus" data-id="${p._id}" data-s="active">Activate</button>`}
              </td>
            </tr>`).join('')}
          </table></div>` : '<p class="muted">No matching products found.</p>'}
        </div>`;
    } else if (state.adminTab === 'customers') {
      let users = usersData.users || [];
      if (state.adminUserRole !== 'all') users = users.filter((u) => u.role === state.adminUserRole);
      if (state.adminUserSearch) {
        const q = state.adminUserSearch.toLowerCase();
        users = users.filter((u) => (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q));
      }
      const orderCounts = {};
      const orderSpend = {};
      for (const o of allOrders) {
        orderCounts[o.customerId] = (orderCounts[o.customerId] || 0) + 1;
        if (['confirmed', 'completed'].includes(o.status)) orderSpend[o.customerId] = (orderSpend[o.customerId] || 0) + (o.totalAmount || 0);
      }
      const logins = usersData.recentLogins || [];

      bodyHtml = `
        <div class="stats">
          <div class="stat"><b>${uStats.customers ?? 0}</b><span>Registered customers</span></div>
          <div class="stat"><b>${uStats.loggedInCustomers ?? 0}</b><span>Customers who logged in</span></div>
          <div class="stat"><b>${uStats.activeToday ?? 0}</b><span>Active in last 24h</span></div>
          <div class="stat"><b>${uStats.vendors ?? 0}</b><span>Seller accounts</span></div>
        </div>
        <div class="panel">
          <div class="order-head">
            <h2 style="margin:0">Customer Accounts &amp; Login History</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="admin-user-q" placeholder="Search name or email..." value="${esc(state.adminUserSearch)}" style="width:210px">
              <select id="admin-user-r" style="width:auto">
                <option value="customer" ${state.adminUserRole === 'customer' ? 'selected' : ''}>Customers only</option>
                <option value="vendor" ${state.adminUserRole === 'vendor' ? 'selected' : ''}>Sellers only</option>
                <option value="all" ${state.adminUserRole === 'all' ? 'selected' : ''}>All accounts</option>
              </select>
            </div>
          </div>
          ${users.length ? `<div class="scroll"><table>
            <tr><th>User</th><th>Role</th><th>Status</th><th>Logins</th><th>Last Login</th><th>Orders</th><th>Spend</th><th>Action</th></tr>
            ${users.map((u) => `<tr>
              <td><b>${esc(u.name)}</b><br><span class="muted" style="font-size:.82rem">${esc(u.email)}</span></td>
              <td><span class="tag">${esc(u.role)}</span></td>
              <td>${statusTag(u.status || 'active')}</td>
              <td><b>${u.loginCount || 0}</b></td>
              <td>${fmtDate(u.lastLoginAt)}</td>
              <td>${orderCounts[u.id] || 0}</td>
              <td>${money(orderSpend[u.id] || 0)}</td>
              <td>
                ${u.role === 'admin' ? '<span class="muted">—</span>' : (
                  (u.status || 'active') === 'active'
                    ? `<button type="button" class="btn danger small" data-act="userstatus" data-id="${u.id}" data-s="blocked">Suspend</button>`
                    : `<button type="button" class="btn small" data-act="userstatus" data-id="${u.id}" data-s="active">Activate</button>`
                )}
              </td>
            </tr>`).join('')}
          </table></div>` : '<p class="muted">No users match this filter.</p>'}
        </div>

        <div class="panel">
          <h2>Recent Login Activity</h2>
          ${logins.length ? `<div class="scroll"><table>
            <tr><th>User</th><th>Email</th><th>Role</th><th>When</th><th>IP</th></tr>
            ${logins.slice(0, 30).map((l) => `<tr>
              <td><b>${esc(l.name)}</b></td>
              <td>${esc(l.email)}</td>
              <td><span class="tag">${esc(l.role)}</span></td>
              <td>${fmtDate(l.createdAt)}</td>
              <td class="muted">${esc(l.ip || '—')}</td>
            </tr>`).join('')}
          </table></div>` : '<p class="muted">No login events recorded yet.</p>'}
        </div>`;
    } else if (state.adminTab === 'sellers') {
      bodyHtml = `
        <div class="panel"><h2>Sellers &amp; Store Approvals (${vendors.length})</h2>
          ${vendors.length ? vendors.map((v) => `
            <div class="order-card">
              <div class="order-head">
                <div><b>${esc(v.storeName)}</b> <span class="muted">${esc(v.description || '')}</span></div>
                <div style="display:flex;align-items:center;gap:10px">${starsHtml(v.ratingAvg, v.ratingCount)} ${statusTag(v.status)}</div>
              </div>
              <div class="muted">Documents: ${v.kycDocs.length ? v.kycDocs.map((d) => esc(d.name)).join(', ') : 'none sent'} · Payout account: ${esc(v.payoutAccountId)}</div>
              <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">
                <label style="margin:0" for="c-${v._id}">Commission %</label>
                <input id="c-${v._id}" type="number" min="0" max="50" value="${v.commissionPct}" style="width:80px">
                ${v.status !== 'verified' ? `<button type="button" class="btn small" data-act="verify" data-id="${v._id}" data-s="verified">Approve</button>` : ''}
                ${v.status === 'verified' ? `<button type="button" class="btn small ghost" data-act="verify" data-id="${v._id}" data-s="verified">Save commission</button>` : ''}
                ${v.status !== 'suspended' ? `<button type="button" class="btn danger small" data-act="verify" data-id="${v._id}" data-s="suspended">Suspend</button>` : ''}
                ${v.status === 'suspended' ? `<button type="button" class="btn danger small" data-act="delvendor" data-id="${v._id}" data-n="${esc(v.storeName)}">Delete store</button>` : ''}
              </div>
            </div>`).join('') : '<p class="muted">No seller has applied yet. Click "Load demo data" above.</p>'}
        </div>`;
    } else if (state.adminTab === 'orders') {
      bodyHtml = `
        <div class="panel"><h2>All Platform Orders (${allOrders.length})</h2>
          ${allOrders.length ? `<div class="scroll"><table>
            <tr><th>Order</th><th>Customer</th><th>Parcels</th><th>Total</th><th>Status</th><th>Placed</th></tr>
            ${allOrders.map((o) => `<tr>
              <td><b>#${o._id.slice(-6).toUpperCase()}</b></td>
              <td>${esc(o.customerName)}<br><span class="muted" style="font-size:.8rem">${esc(o.address)}</span></td>
              <td>${o.subOrders.map((s) => `${esc(s.vendorName)} (${statusTag(s.status)})`).join('<br>')}</td>
              <td><b>${money(o.totalAmount)}</b></td>
              <td>${statusTag(o.status)}</td>
              <td class="muted">${fmtDate(o.createdAt)}</td>
            </tr>`).join('')}
          </table></div>` : '<p class="muted">No orders placed yet.</p>'}
        </div>`;
    } else if (state.adminTab === 'payouts') {
      bodyHtml = `
        <div class="panel">
          <div class="order-head"><h2 style="margin:0">Settlement &amp; Payouts</h2><button type="button" class="btn dark" data-act="runpayouts">Run payouts now</button></div>
          <p class="muted">Pays every seller for delivered orders after commission and refunds. Idempotent: running it twice never pays twice.</p>
          ${payouts.length ? `<div class="scroll"><table>
            <tr><th>Seller</th><th>Sales</th><th>Commission</th><th>Refunds</th><th>Paid out</th><th>Transfer</th></tr>
            ${payouts.map((p) => `<tr><td>${esc(p.vendorName)}</td><td>${money(p.grossAmount)}</td><td>${money(p.commission)}</td><td>${money(p.refunds)}</td><td><b>${money(p.netAmount)}</b></td><td class="muted">${esc(p.transferId)}</td></tr>`).join('')}
          </table></div>` : '<p class="muted">No payouts settled yet.</p>'}
        </div>`;
    }

    view.innerHTML = `
      <div class="order-head" style="margin-bottom:14px">
        <h1 style="margin:0">Admin Control Center</h1>
        <button type="button" class="btn" data-act="seed">Load demo data</button>
      </div>
      <div class="tabs">
        ${tabBtn('overview', 'Overview & Health')}
        ${tabBtn('stock', `Stock Access (${allProducts.length})`)}
        ${tabBtn('customers', `Customers & Logins (${uStats.customers ?? 0})`)}
        ${tabBtn('sellers', `Sellers (${vendors.length})`)}
        ${tabBtn('orders', `Orders (${allOrders.length})`)}
        ${tabBtn('payouts', `Payouts (${payouts.length})`)}
      </div>
      ${bodyHtml}`;
    if (state.adminTab === 'overview') refreshHealth();
  });
}

// ---------- Demo Data Seeder ----------
const DEMO_SELLERS = [
  {
    name: 'Gurleen Kaur', email: 'seller1@haat.demo', store: 'Phulkari House', desc: 'Handmade Punjabi textiles & artisanal footwear', commission: 12,
    storeRating: 5, storeReview: 'Vibrant craftsmanship and careful fabric packaging!',
    products: [
      { title: 'Phulkari dupatta', description: 'Hand embroidered silk threads on soft breathable cotton', category: 'Clothing', price: 1299, stock: 15, imageUrl: '/images/products/phulkari-dupatta.jpg', rating: 5, review: 'Gorgeous embroidery and rich festive colours.' },
      { title: 'Cotton kurta', description: 'Everyday handloom kurta, airy sage-and-ivory weave', category: 'Clothing', price: 899, stock: 30, imageUrl: '/images/products/cotton-kurta.jpg', rating: 5, review: 'Super comfortable fabric for all-day wear.' },
      { title: 'Punjabi jutti', description: 'Traditional handcrafted leather juttis with intricate thread work', category: 'Clothing', price: 749, stock: 20, imageUrl: '/images/products/punjabi-jutti.jpg', rating: 4, review: 'True to size and very pretty detailing.' },
      { title: 'Handloom shawl (last piece)', description: 'Woven wool-blend artisan shawl, limited seasonal weave', category: 'Clothing', price: 1999, stock: 1, imageUrl: '/images/products/handloom-shawl.jpg', rating: 5, review: 'Warm, soft, and feels genuinely handmade.' },
    ],
  },
  {
    name: 'Harpreet Singh', email: 'seller2@haat.demo', store: 'Amritsar Pantry', desc: 'Small-batch spices, bilona ghee and raw farm honey', commission: 10,
    storeRating: 5, storeReview: 'Authentic pantry staples delivered in leak-proof glass jars.',
    products: [
      { title: 'Whole spice jar set', description: 'Hand-picked whole spices and pulses, packed in reusable glass jars', category: 'Food', price: 650, stock: 40, imageUrl: '/images/products/mango-pickle.jpg', rating: 5, review: 'Fresh, fragrant and nicely packed.' },
      { title: 'Desi ghee 500ml', description: 'Slow-churned bilona cow ghee in reusable glass jar', category: 'Food', price: 750, stock: 25, imageUrl: '/images/products/desi-ghee.jpg', rating: 5, review: 'Rich aroma and grainy texture.' },
      { title: 'Wild honey 350g', description: 'Raw, unfiltered forest wildflower honey', category: 'Food', price: 420, stock: 35, imageUrl: '/images/products/wild-honey.jpg', rating: 4, review: 'Pure, floral flavour without any added sugar.' },
    ],
  },
  {
    name: 'Aman Verma', email: 'seller3@haat.demo', store: 'Chandigarh Gadgets', desc: 'Everyday electronics and charging essentials', commission: 8,
    storeRating: 4, storeReview: 'Fast dispatch and well-tested accessories.',
    products: [
      { title: 'Wireless earbuds', description: '24-hour battery life with pocket charging case and crisp calls', category: 'Electronics', price: 1499, stock: 18, imageUrl: '/images/products/wireless-earbuds.jpg', rating: 5, review: 'Great battery life and snug fit.' },
      { title: 'Portable phone charger', description: 'Rugged backup battery with a coiled charging lead', category: 'Electronics', price: 999, stock: 22, imageUrl: '/images/products/power-bank.jpg', rating: 4, review: 'Charges my phone twice easily.' },
      { title: 'Plug-in Wi-Fi repeater', description: 'Extends your router signal to the far corners of the house', category: 'Electronics', price: 1199, stock: 30, imageUrl: '/images/products/smart-plug.jpg', rating: 4, review: 'Easy setup in under two minutes.' },
      { title: 'Charging cable pack', description: 'Assorted fast-charging cables for phone, tablet and earbuds', category: 'Electronics', price: 399, stock: 60, imageUrl: '/images/products/usbc-cable.jpg', rating: 5, review: 'Sturdy cables, charge rapidly.' },
    ],
  },
];

async function raw(path, { method = 'GET', body, token } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || 'Request failed');
  return data;
}

async function loginOrRegister(name, email, role) {
  try { return await raw('/auth/login', { method: 'POST', body: { email, password: 'demo123' } }); }
  catch (e) { return raw('/auth/register', { method: 'POST', body: { name, email, password: 'demo123', role } }); }
}

async function seedDemo() {
  toast('Loading demo stores, photos, customers and ratings...');
  const custAuth = await loginOrRegister('Demo Customer', 'customer@haat.demo', 'customer');
  const cust2Auth = await loginOrRegister('Ananya Mehta', 'ananya@haat.demo', 'customer');

  for (const s of DEMO_SELLERS) {
    const auth = await loginOrRegister(s.name, s.email, 'vendor');
    let vendor = await raw('/vendors/me', { token: auth.token });
    if (!vendor) {
      vendor = await raw('/vendors/onboard', {
        method: 'POST',
        token: auth.token,
        body: { storeName: s.store, description: s.desc, kycDocs: [{ name: 'PAN card' }, { name: 'GST certificate' }] },
      });
    }
    if (vendor.status === 'pending') {
      await raw(`/admin/vendors/${vendor._id}/verify`, {
        method: 'PATCH',
        token: state.token,
        body: { status: 'verified', commissionPct: s.commission },
      });
    }
    let mine = await raw('/catalogue/my-products', { token: auth.token });
    if (!mine.length) {
      for (const p of s.products) {
        const created = await raw('/catalogue/products', { method: 'POST', token: auth.token, body: p });
        mine.push(created);
      }
    } else {
      // Ensure existing demo products get the real image paths if missing
      for (const existing of mine) {
        const match = s.products.find((sp) => sp.title === existing.title);
        if (match && !existing.imageUrl) {
          await raw(`/catalogue/products/${existing._id}`, { method: 'PUT', token: auth.token, body: { imageUrl: match.imageUrl } });
        }
      }
    }

    // Seed initial store & product star ratings
    try {
      await raw(`/catalogue/stores/${auth.user.id}/reviews`, {
        method: 'POST', token: custAuth.token, body: { rating: s.storeRating, comment: s.storeReview },
      });
      await raw(`/catalogue/stores/${auth.user.id}/reviews`, {
        method: 'POST', token: cust2Auth.token, body: { rating: Math.max(4, s.storeRating - 0), comment: 'Great experience ordering from this store.' },
      });
      for (const prod of mine) {
        const match = s.products.find((sp) => sp.title === prod.title);
        if (match && !prod.ratingCount) {
          await raw(`/catalogue/products/${prod._id}/reviews`, {
            method: 'POST', token: custAuth.token, body: { rating: match.rating || 5, comment: match.review || 'Great quality!' },
          });
        }
      }
    } catch (e) { /* non-fatal */ }
  }

  toast('Demo data ready! Customer login: customer@haat.demo / demo123');
  adminView();
}

// ---------- Alerts ----------
async function alertsView() {
  view.innerHTML = '<h1>Alerts</h1><p class="muted">Loading...</p>';
  const e = state.epoch;
  await attempt(async () => {
    const list = await api('/notifications');
    if (e !== state.epoch) return;
    view.innerHTML = `<h1>Alerts</h1><div class="panel">
      ${list.length ? list.map((n) => `<div class="line"><span>${n.read ? '' : '<span class="pill" style="margin:0 8px 0 0">new</span>'}${esc(n.message)}</span>
        <span class="muted">${new Date(n.createdAt).toLocaleString('en-IN')}</span></div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>`;
    if (list.some((n) => !n.read)) {
      await api('/notifications/read-all', { method: 'POST' });
      renderNav();
    }
  });
}

// ---------- Router ----------
async function render() {
  clearPoll();
  closeModal();
  const route = (location.hash.replace('#/', '') || '').split('?')[0];
  const needsLogin = ['orders', 'vendor', 'admin', 'alerts'];
  if (needsLogin.includes(route) && !state.user) { go('#/login'); return; }

  if (route === '') await shopView();
  else if (route === 'stores') await storesView();
  else if (route.startsWith('store/')) await storeDetailView(route.slice(6));
  else if (route === 'cart') { cartView(); await syncCart(); if (location.hash.startsWith('#/cart')) cartView(); }
  else if (route === 'orders') await ordersView();
  else if (route === 'login') authView('login');
  else if (route === 'signup') authView('signup');
  else if (route === 'vendor') await vendorView();
  else if (route === 'admin') await adminView();
  else if (route === 'alerts') await alertsView();
  else view.innerHTML = '<div class="empty"><h2>Page not found</h2><a class="btn" href="#/">Back to the shop</a></div>';
  renderNav();
}
window.addEventListener('hashchange', render);

// ---------- Clicks ----------
const findProduct = (id) => state.products.find((p) => p._id === id) || state.vendorProducts.find((p) => p._id === id);

document.addEventListener('click', (e) => {
  if (e.target.id === 'modal') return closeModal();
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const d = b.dataset;
  attempt(async () => {
    switch (d.act) {
      case 'logout': return logout();
      case 'category': state.category = d.c; state.showSaved = false; renderChips(); return loadProducts();
      case 'saved': state.showSaved = !state.showSaved; renderChips(); return paintProducts();
      case 'open': return openModal(findProduct(d.id));
      case 'closemodal': return closeModal();
      case 'gotostore':
        closeModal();
        return go('#/store/' + d.v);
      case 'wish': {
        const i = state.wish.indexOf(d.id);
        if (i >= 0) state.wish.splice(i, 1); else state.wish.push(d.id);
        saveWish(); renderChips(); return paintProducts();
      }
      case 'add': return addToCart(findProduct(d.id), 1);
      case 'modaladd': {
        const qty = Math.max(1, parseInt($('#mqty').value, 10) || 1);
        if (addToCart(findProduct(d.id), qty)) closeModal();
        return;
      }
      case 'rateitem': {
        let p = findProduct(d.id);
        if (!p) {
          const all = await api('/catalogue/products');
          state.products = all;
          p = all.find((x) => x._id === d.id);
        }
        if (!p) return toast('This item is no longer active in the shop', true);
        return openModal(p);
      }
      case 'pickmodalstar':
        state.modalStar = Number(d.val);
        if ($('#modal-stars')) $('#modal-stars').innerHTML = starPickerHtml(state.modalStar, 'pickmodalstar');
        return;
      case 'pickstorestar':
        state.storeStar = Number(d.val);
        if ($('#store-stars')) $('#store-stars').innerHTML = starPickerHtml(state.storeStar, 'pickstorestar');
        return;
      case 'pickpreset': {
        const inp = $(d.target);
        if (inp) inp.value = d.url;
        b.parentElement.querySelectorAll('.preset-img').forEach((el) => el.classList.remove('on'));
        b.classList.add('on');
        return;
      }
      case 'inc': {
        const item = state.cart.find((x) => x.productId === d.id);
        if (!item) return;
        if (item.qty < item.stock) { item.qty++; state.checkoutKey = null; saveCart(); cartView(); renderNav(); }
        else toast(`Only ${item.stock} in stock`, true);
        return;
      }
      case 'dec': {
        const item = state.cart.find((x) => x.productId === d.id);
        if (!item) return;
        if (item.qty > 1) { item.qty--; state.checkoutKey = null; saveCart(); cartView(); renderNav(); return; }
        return removeFromCart([d.id]);
      }
      case 'remove': return removeFromCart([d.id]);
      case 'removegone': return removeFromCart(state.cart.filter((i) => i.gone).map((i) => i.productId), 'Removed unavailable items');
      case 'clearcart': {
        const all = state.cart.map((i) => i.productId);
        return removeFromCart(all, 'Cart emptied');
      }
      case 'toastaction': {
        const run = toastUndo;
        toastUndo = null;
        $('#toast').className = '';
        return run && run();
      }
      case 'demologin': {
        const data = await api('/auth/login', { method: 'POST', body: { email: d.e, password: d.p } });
        state.token = data.token; state.user = data.user;
        localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user));
        mergeGuestCartOnLogin(data.user);
        toast('Logged in as ' + data.user.name);
        return go(data.user.role === 'vendor' ? '#/vendor' : data.user.role === 'admin' ? '#/admin' : '#/');
      }
      case 'return':
        if (!confirm('Return this parcel? The seller payout is adjusted and you receive a refund.')) return;
        await api(`/orders/${d.o}/suborders/${d.v}/return`, { method: 'POST' });
        toast('Return accepted, refund on the way'); clearPoll(); return ordersView();
      case 'ship': {
        const trk = $('#trk-' + d.o);
        const trackingNo = trk ? trk.value.trim() : '';
        await api(`/orders/${d.o}/suborders/${state.user.id}/status`, { method: 'PATCH', body: { status: 'shipped', trackingNo } });
        toast('Marked as shipped'); clearPoll(); return vendorView();
      }
      case 'deliver':
        await api(`/orders/${d.o}/suborders/${state.user.id}/status`, { method: 'PATCH', body: { status: 'delivered' } });
        toast('Marked as delivered, your earnings moved out of escrow'); clearPoll(); return vendorView();
      case 'cancelsub':
        if (!confirm('Cancel your part of this order? The customer is refunded.')) return;
        await api(`/orders/${d.o}/suborders/${state.user.id}/status`, { method: 'PATCH', body: { status: 'cancelled' } });
        toast('Cancelled'); clearPoll(); return vendorView();
      case 'editprod':
        return openEditProductModal(findProduct(d.id));
      case 'show':
        await api('/catalogue/products/' + d.id, { method: 'PUT', body: { status: 'active' } });
        toast('Product is visible in the shop'); clearPoll(); return vendorView();
      case 'hide':
        await api('/catalogue/products/' + d.id, { method: 'DELETE' });
        toast('Product hidden'); clearPoll(); return vendorView();
      case 'admintab':
        state.adminTab = d.tab;
        clearPoll();
        return adminView();
      case 'adminstock': {
        const inp = $('#astock-' + d.id);
        const stock = inp ? inp.value : 0;
        await api('/admin/products/' + d.id, { method: 'PATCH', body: { stock } });
        toast('Stock updated');
        clearPoll();
        return adminView();
      }
      case 'adminprodstatus':
        await api('/admin/products/' + d.id, { method: 'PATCH', body: { status: d.s } });
        toast(d.s === 'active' ? 'Product activated' : 'Product hidden');
        clearPoll();
        return adminView();
      case 'userstatus':
        await api(`/auth/admin/users/${d.id}/status`, { method: 'PATCH', body: { status: d.s } });
        toast(d.s === 'blocked' ? 'Account suspended' : 'Account activated');
        clearPoll();
        return adminView();
      case 'verify': {
        const commissionPct = $('#c-' + d.id).value;
        await api(`/admin/vendors/${d.id}/verify`, { method: 'PATCH', body: { status: d.s, commissionPct } });
        toast(d.s === 'verified' ? 'Seller approved / saved' : 'Seller suspended'); clearPoll(); return adminView();
      }
      case 'delvendor':
        if (!confirm(`Delete "${d.n}" and all its products? This cannot be undone.`)) return;
        await api('/admin/vendors/' + d.id, { method: 'DELETE' });
        toast('Store deleted'); clearPoll(); return adminView();
      case 'runpayouts': {
        const r = await api('/payouts/run', { method: 'POST' });
        toast(`${r.paidOut} payout(s) sent, ${r.carriedForward} carried forward`); clearPoll(); return adminView();
      }
      case 'seed': clearPoll(); return seedDemo();
    }
  });
});

// ---------- Inputs / Filters ----------
let searchTimer;
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => attempt(async () => { state.q = e.target.value.trim(); await loadProducts(); }), 280);
  }
  if (e.target.id === 'admin-stock-q') {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.adminStockSearch = e.target.value.trim(); adminView(); }, 250);
  }
  if (e.target.id === 'admin-user-q') {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.adminUserSearch = e.target.value.trim(); adminView(); }, 250);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'sort') { state.sort = e.target.value; paintProducts(); }
  if (e.target.id === 'storeFilter') {
    state.vendorFilter = e.target.value;
    attempt(loadProducts);
  }
  if (e.target.id === 'admin-stock-f') { state.adminStockFilter = e.target.value; adminView(); }
  if (e.target.id === 'admin-user-r') { state.adminUserRole = e.target.value; adminView(); }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ---------- Forms ----------
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));

  attempt(async () => {
    switch (form.dataset.form) {
      case 'login':
      case 'signup': {
        const data = await api('/auth/' + form.dataset.form.replace('signup', 'register'), { method: 'POST', body: f });
        state.token = data.token; state.user = data.user;
        localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user));
        mergeGuestCartOnLogin(data.user);
        toast('Hi ' + data.user.name.split(' ')[0] + '!');
        return go(data.user.role === 'vendor' ? '#/vendor' : data.user.role === 'admin' ? '#/admin' : '#/');
      }
      case 'checkout': {
        if (!state.user) { toast('Please log in to pay', true); return go('#/login'); }
        if (state.user.role !== 'customer') return toast('Only customer accounts can place orders', true);
        if (state.cart.some((i) => i.gone)) return toast('Remove the unavailable items first', true);
        if (!state.checkoutKey) state.checkoutKey = crypto.randomUUID();
        await api('/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': state.checkoutKey },
          body: { items: state.cart.map((i) => ({ productId: i.productId, qty: i.qty })), address: f.address, paymentMethod: f.method },
        });
        state.checkoutKey = null; state.cart = []; saveCart();
        toast('Order placed, confirming payment...');
        return go('#/orders');
      }
      case 'onboard':
        await api('/vendors/onboard', {
          method: 'POST',
          body: {
            storeName: f.storeName,
            description: f.description,
            payoutAccountId: f.acct,
            kycDocs: f.kyc.split(',').map((s) => s.trim()).filter(Boolean).map((name) => ({ name })),
          },
        });
        toast('Sent for verification'); return vendorView();
      case 'product':
        await api('/catalogue/products', { method: 'POST', body: f });
        toast('Product listed'); clearPoll(); return vendorView();
      case 'editproduct':
        await api('/catalogue/products/' + form.dataset.id, { method: 'PUT', body: f });
        closeModal();
        toast('Product updated');
        clearPoll();
        return vendorView();
      case 'product-review': {
        const res = await api(`/catalogue/products/${form.dataset.id}/reviews`, {
          method: 'POST',
          body: { rating: state.modalStar, comment: f.comment },
        });
        if ($('#m-rating')) $('#m-rating').innerHTML = starsHtml(res.ratingAvg, res.ratingCount);
        if ($('#m-reviews')) $('#m-reviews').innerHTML = renderReviewList(res.reviews);
        const p = findProduct(form.dataset.id);
        if (p) { p.ratingAvg = res.ratingAvg; p.ratingCount = res.ratingCount; paintProducts(); }
        form.reset();
        toast('Thanks for rating this item!');
        return;
      }
      case 'store-review': {
        const res = await api(`/catalogue/stores/${form.dataset.id}/reviews`, {
          method: 'POST',
          body: { rating: state.storeStar, comment: f.comment },
        });
        if ($('#s-rating')) $('#s-rating').innerHTML = starsHtml(res.ratingAvg, res.ratingCount);
        if ($('#s-reviews')) $('#s-reviews').innerHTML = renderReviewList(res.reviews);
        form.reset();
        toast('Thanks for rating this store!');
        return;
      }
    }
  });
});

render();
