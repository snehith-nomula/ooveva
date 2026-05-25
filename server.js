const express = require('express');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const publicDir = path.join(__dirname, 'public');

// Full menu taken from ooveva.html
const MENU = [
  // Coffee
  { id: 'espresso', name: 'Espresso', price: 80, desc: 'Pure, bold, short — our house roast', category: 'coffee' },
  { id: 'cappuccino', name: 'Cappuccino', price: 120, desc: 'Velvety milk foam over double espresso', category: 'coffee', badge: 'Popular' },
  { id: 'cafe_latte', name: 'Café Latte', price: 130, desc: 'Smooth steamed milk, espresso, light froth', category: 'coffee' },
  { id: 'cold_brew', name: 'Cold Brew', price: 150, desc: '12-hour slow brewed, served over ice', category: 'coffee' },
  { id: 'dalgona', name: 'Dalgona Coffee', price: 140, desc: 'Whipped coffee cloud over chilled milk', category: 'coffee', badge: 'Popular' },
  { id: 'hazelnut_mocha', name: 'Hazelnut Mocha', price: 160, desc: 'Espresso, chocolate, hazelnut, steamed milk', category: 'coffee' },
  // Bites & Snacks
  { id: 'loaded_fries', name: 'Loaded Fries', price: 160, desc: 'Crispy fries with cheese sauce, jalapeños, herbs', category: 'bites', badge: 'Popular' },
  { id: 'bruschetta', name: 'Bruschetta', price: 140, desc: 'Toasted sourdough, tomato, basil, olive oil', category: 'bites' },
  { id: 'chicken_wings', name: 'Chicken Wings', price: 220, desc: 'Crispy tossed wings, choice of sauce', category: 'bites' },
  { id: 'veg_spring_rolls', name: 'Veg Spring Rolls', price: 130, desc: 'Crispy rolls, ginger chilli dip', category: 'bites' },
  { id: 'paneer_tikka', name: 'Paneer Tikka', price: 180, desc: 'Tandoori marinated cottage cheese, mint chutney', category: 'bites' },
  { id: 'ooveva_platter', name: 'OOVEVA Platter', price: 380, desc: "Chef's selection for two — best of all snacks", category: 'bites' },
  // Mains
  { id: 'butter_chicken', name: 'Butter Chicken', price: 260, desc: 'Rich tomato gravy, tandoori chicken, naan', category: 'mains' },
  { id: 'dal_makhani', name: 'Dal Makhani', price: 180, desc: 'Slow cooked black lentils, butter, cream', category: 'mains' },
  { id: 'veg_biryani', name: 'Veg Biryani', price: 200, desc: 'Fragrant basmati, seasonal vegetables, raita', category: 'mains' },
  { id: 'chicken_biryani', name: 'Chicken Biryani', price: 240, desc: 'Dum style, whole spices, saffron, raita', category: 'mains', badge: 'Popular' },
  { id: 'ooveva_burger', name: 'OOVEVA Burger', price: 220, desc: 'Double patty, caramelised onion, house sauce', category: 'mains', badge: 'Signature' },
  { id: 'kadai_paneer', name: 'Kadai Paneer', price: 200, desc: 'Bell peppers, onion, cottage cheese, tandoori spices', category: 'mains' },
  // Continental
  { id: 'penne_arrabbiata', name: 'Penne Arrabbiata', price: 220, desc: 'Spicy tomato, garlic, parmesan, fresh basil', category: 'continental' },
  { id: 'grilled_chicken_sandwich', name: 'Grilled Chicken Sandwich', price: 240, desc: 'Sourdough, grilled breast, lettuce, aioli, fries', category: 'continental', badge: 'Popular' },
  { id: 'mushroom_risotto', name: 'Mushroom Risotto', price: 260, desc: 'Arborio rice, wild mushrooms, parmesan, thyme', category: 'continental' },
  { id: 'classic_caesar', name: 'Classic Caesar', price: 180, desc: 'Romaine, croutons, parmesan, house caesar dressing', category: 'continental' },
  { id: 'bbq_chicken_pizza', name: 'BBQ Chicken Pizza', price: 280, desc: 'Thin crust, smoked chicken, BBQ, mozzarella', category: 'continental' },
  { id: 'club_sandwich', name: 'Club Sandwich', price: 220, desc: 'Triple layer, chicken, egg, bacon, fries', category: 'continental' },
  // Desserts
  { id: 'warm_brownie', name: 'Warm Brownie', price: 160, desc: 'Belgian chocolate, vanilla ice cream, chocolate drizzle', category: 'desserts' },
  { id: 'cheesecake', name: 'Cheesecake', price: 180, desc: 'New York style, berry compote', category: 'desserts', badge: 'Popular' },
  { id: 'gulab_jamun', name: 'Gulab Jamun', price: 120, desc: 'Served warm with kulfi ice cream', category: 'desserts' },
  { id: 'waffles', name: 'Waffles', price: 180, desc: 'Crispy waffles, Nutella, fresh fruit, whipped cream', category: 'desserts' }
];
const menuEnabledIds = new Set(MENU.map(item => item.id));

function getEnabledMenu() {
  return MENU.filter(item => menuEnabledIds.has(item.id));
}

// --- Simple admin auth (in-memory sessions) ---
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ooveva-admin';
const sessions = new Map(); // token -> { created }

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach(pair => {
    const idx = pair.indexOf('='); if (idx<0) return; const k = pair.slice(0,idx).trim(); const v = pair.slice(idx+1).trim(); out[k]=v;
  });
  return out;
}

function requireAdmin(req, res, next) {
  const cookies = parseCookies(req.headers.cookie || '');
  const t = cookies['adm_tkn'];
  if (!t || !sessions.has(t)) return res.status(401).send('Unauthorized');
  next();
}

// login/logout
app.post('/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'invalid' });
  const token = Date.now().toString(36) + Math.random().toString(36).slice(2,8);
  sessions.set(token, { created: Date.now() });
  const cookieParts = [
    `adm_tkn=${token}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=3600',
    'SameSite=Lax'
  ];
  if (process.env.NODE_ENV === 'production') cookieParts.push('Secure');
  res.setHeader('Set-Cookie', cookieParts.join('; '));
  res.json({ ok: true });
});

app.post('/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie || '');
  const t = cookies['adm_tkn']; if (t) sessions.delete(t);
  res.setHeader('Set-Cookie', `adm_tkn=; HttpOnly; Path=/; Max-Age=0`);
  res.json({ ok: true });
});

// serve protected admin page (before static)
app.get('/admin.html', requireAdmin, (req, res) => {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

// production-friendly landing and page aliases
app.get('/', (req, res) => {
  res.sendFile(path.join(publicDir, 'ooveva.html'));
});

app.get('/index.html', (req, res) => {
  res.sendFile(path.join(publicDir, 'ooveva.html'));
});

app.get('/ooveva.html', (req, res) => {
  res.sendFile(path.join(publicDir, 'ooveva.html'));
});

app.get('/qr', (req, res) => {
  res.sendFile(path.join(publicDir, 'qr.html'));
});

app.get('/qr.html', (req, res) => {
  res.sendFile(path.join(publicDir, 'qr.html'));
});

app.get('/qr-legacy', (req, res) => {
  res.sendFile(path.join(publicDir, 'qr-legacy.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(publicDir, 'login.html'));
});

app.get('/table', (req, res) => {
  res.sendFile(path.join(publicDir, 'table.html'));
});

app.get('/admin', requireAdmin, (req, res) => {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

// serve static files
app.use(express.static(publicDir));

let orders = {}; // orderId -> { id, table, items, ts, status }
const orderTimers = new Map();
const ORDER_HOLD_MS = 60000;
const TABLE_IDLE_MS = 120000;
const tableLocks = new Map(); // table -> { sessionId, lockedAt, releaseAt, hasOrdered, customerName, customerMobile, idleTimer }
const checkoutRequests = new Map(); // checkoutId -> { id, table, sessionId, totalAmount, customerName, customerMobile, ts }

function clearTableLock(table) {
  const lock = tableLocks.get(table);
  if (lock?.idleTimer) clearTimeout(lock.idleTimer);
  tableLocks.delete(table);
}

function serializeTableLock(table, lock) {
  if (!lock) return { table, locked: false };
  return {
    table,
    locked: true,
    sessionId: lock.sessionId,
    lockedAt: lock.lockedAt,
    releaseAt: lock.releaseAt,
    hasOrdered: !!lock.hasOrdered,
    customerName: lock.customerName || '',
    customerMobile: lock.customerMobile || ''
  };
}

function createTableLock(table, sessionId) {
  const lockedAt = Date.now();
  const lock = {
    sessionId,
    lockedAt,
    releaseAt: lockedAt + TABLE_IDLE_MS,
    hasOrdered: false,
    customerName: '',
    customerMobile: '',
    idleTimer: null
  };
  lock.idleTimer = setTimeout(() => {
    const current = tableLocks.get(table);
    if (current && current.sessionId === sessionId && !current.hasOrdered) {
      clearTableLock(table);
    }
  }, TABLE_IDLE_MS);
  tableLocks.set(table, lock);
  return lock;
}

app.get('/menu', (req, res) => res.json({ menu: getEnabledMenu() }));

app.get('/admin/menu-items', requireAdmin, (req, res) => {
  res.json({
    items: MENU.map(item => ({ ...item, enabled: menuEnabledIds.has(item.id) }))
  });
});

app.post('/admin/menu-items', requireAdmin, (req, res) => {
  const { enabledIds } = req.body || {};
  if (!Array.isArray(enabledIds)) return res.status(400).json({ error: 'enabledIds must be an array' });
  menuEnabledIds.clear();
  enabledIds.map(String).forEach(id => {
    if (MENU.some(item => item.id === id)) menuEnabledIds.add(id);
  });
  res.json({ ok: true, enabledIds: Array.from(menuEnabledIds) });
});

app.post('/table-open', (req, res) => {
  const { table, sessionId } = req.body || {};
  if (!table || !sessionId) return res.status(400).json({ error: 'table and sessionId are required' });
  const current = tableLocks.get(table);
  if (!current) {
    const lock = createTableLock(table, sessionId);
    return res.json({ ok: true, state: 'locked', lock: serializeTableLock(table, lock) });
  }
  if (current.sessionId === sessionId) {
    return res.json({ ok: true, state: 'owned', lock: serializeTableLock(table, current) });
  }
  return res.status(423).json({ ok: false, state: 'occupied', lock: serializeTableLock(table, current), error: 'Table is already in use' });
});

app.get('/table-status', (req, res) => {
  const table = String(req.query.table || '').trim();
  const sessionId = String(req.query.sessionId || '').trim();
  if (!table || !sessionId) return res.status(400).json({ error: 'table and sessionId are required' });
  const current = tableLocks.get(table);
  if (!current) return res.json({ ok: true, state: 'free', lock: null });
  if (current.sessionId === sessionId) return res.json({ ok: true, state: current.hasOrdered ? 'owned-ordered' : 'owned', lock: serializeTableLock(table, current) });
  return res.json({ ok: true, state: 'occupied', lock: serializeTableLock(table, current) });
});

app.post('/table-checkout', (req, res) => {
  const { table, sessionId } = req.body || {};
  if (!table || !sessionId) return res.status(400).json({ error: 'table and sessionId are required' });
  const current = tableLocks.get(table);
  if (!current) return res.status(400).json({ error: 'Table not locked' });
  if (current.sessionId !== sessionId) return res.status(403).json({ error: 'Not table owner' });
  
  const tableOrders = Object.values(orders).filter(o => o.table === table && o.sessionId === sessionId && o.status !== 'cancelled');
  if (tableOrders.length === 0) {
    clearTableLock(table);
    return res.json({ ok: true, directCheckout: true });
  }

  const totalAmount = tableOrders.reduce((sum, order) => {
    return sum + (order.items || []).reduce((orderSum, item) => orderSum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0);
  }, 0);

  const existingRequest = Array.from(checkoutRequests.values()).find(r => r.table === table && r.sessionId === sessionId);
  if (existingRequest) {
    return res.json({
      ok: true,
      checkoutId: existingRequest.id,
      totalAmount: existingRequest.totalAmount,
      checkoutRequired: true,
      message: 'Bill request already sent to admin. Please visit the bill counter.'
    });
  }

  const checkoutId = 'co_' + Math.random().toString(36).slice(2);
  const request = {
    id: checkoutId,
    table,
    sessionId,
    totalAmount,
    customerName: current.customerName || '',
    customerMobile: current.customerMobile || '',
    ts: Date.now()
  };
  checkoutRequests.set(checkoutId, request);
  broadcast({ type: 'checkout_request', data: request });
  res.json({ ok: true, checkoutId, totalAmount, checkoutRequired: true, message: 'Bill request sent to admin. Please visit the bill counter.' });
});

app.post('/order', (req, res) => {
  const { table, items, customerName, customerMobile, sessionId } = req.body || {};
  if (!table || !items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Invalid order payload' });
  }
  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required' });
  }
  const currentLock = tableLocks.get(table);
  if (!currentLock || currentLock.sessionId !== sessionId) {
    return res.status(423).json({ error: 'Table is not open for this session' });
  }
  if (!customerName || !customerMobile) {
    return res.status(400).json({ error: 'Customer name and mobile are required' });
  }
  const mobile = String(customerMobile).trim();
  if (!/^\d{10}$/.test(mobile)) {
    return res.status(400).json({ error: 'Mobile number must be 10 digits' });
  }
  const enabledIds = new Set(getEnabledMenu().map(item => item.id));
  const invalidItems = items.filter(it => !enabledIds.has(String(it.id)));
  if (invalidItems.length > 0) {
    return res.status(400).json({ error: 'One or more items are currently unavailable' });
  }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ts = Date.now();
  const order = {
    id,
    table,
    sessionId,
    items,
    ts,
    status: 'queued',
    customerName: String(customerName).trim(),
    customerMobile: mobile,
    cancelUntil: ts + ORDER_HOLD_MS
  };
  orders[id] = order;

  currentLock.hasOrdered = true;
  currentLock.customerName = order.customerName;
  currentLock.customerMobile = order.customerMobile;
  if (currentLock.idleTimer) {
    clearTimeout(currentLock.idleTimer);
    currentLock.idleTimer = null;
  }

  const timer = setTimeout(() => {
    const current = orders[id];
    if (!current || current.status !== 'queued') return;
    current.status = 'sent';
    current.sentAt = Date.now();
    orderTimers.delete(id);
    broadcast({ type: 'new_order', order: current });
  }, ORDER_HOLD_MS);
  orderTimers.set(id, timer);

  res.json({ ok: true, orderId: id, ts, cancelUntil: order.cancelUntil });
});

app.post('/cancel', (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId || !orders[orderId]) return res.status(400).json({ error: 'Unknown order' });
  const ord = orders[orderId];
  const now = Date.now();
  if (ord.status !== 'queued') return res.status(400).json({ error: 'Order not cancellable' });
  if (now - ord.ts > ORDER_HOLD_MS) return res.status(400).json({ error: 'Cancel window expired' });
  ord.status = 'cancelled';
  const timer = orderTimers.get(orderId);
  if (timer) {
    clearTimeout(timer);
    orderTimers.delete(orderId);
  }
  broadcast({ type: 'order_cancelled', orderId, order: ord });
  res.json({ ok: true });
});

app.post('/confirm', (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId || !orders[orderId]) return res.status(400).json({ error: 'Unknown order' });
  const ord = orders[orderId];
  if (ord.status !== 'queued') return res.status(400).json({ error: 'Order not confirmable' });

  const timer = orderTimers.get(orderId);
  if (timer) {
    clearTimeout(timer);
    orderTimers.delete(orderId);
  }

  ord.status = 'sent';
  ord.sentAt = Date.now();
  broadcast({ type: 'new_order', order: ord });
  res.json({ ok: true, status: ord.status });
});

app.get('/orders', requireAdmin, (req, res) => {
  res.json({ orders: Object.values(orders).filter(o => o.status !== 'cancelled').sort((a,b) => a.ts - b.ts) });
});

app.post('/admin/mark-delivered', requireAdmin, (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: 'orderId is required' });
  const ord = orders[orderId];
  if (!ord) return res.status(404).json({ error: 'Order not found' });
  ord.status = 'delivered';
  ord.deliveredAt = Date.now();
  broadcast({ type: 'order_delivered', orderId, order: ord });
  res.json({ ok: true, status: ord.status });
});

// allow undoing a delivered order (admin mistake)
app.post('/admin/undo-delivered', requireAdmin, (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: 'orderId is required' });
  const ord = orders[orderId];
  if (!ord) return res.status(404).json({ error: 'Order not found' });
  if (ord.status !== 'delivered') return res.status(400).json({ error: 'Order is not marked delivered' });
  ord.status = 'sent';
  delete ord.deliveredAt;
  broadcast({ type: 'order_undelivered', orderId, order: ord });
  res.json({ ok: true, status: ord.status });
});

// cancel an entire order (admin)
app.post('/admin/cancel-order', requireAdmin, (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: 'orderId is required' });
  const ord = orders[orderId];
  if (!ord) return res.status(404).json({ error: 'Order not found' });
  if (ord.status === 'cancelled') return res.json({ ok: true });
  ord.status = 'cancelled';
  const timer = orderTimers.get(orderId);
  if (timer) { clearTimeout(timer); orderTimers.delete(orderId); }
  broadcast({ type: 'order_cancelled', orderId, order: ord });
  res.json({ ok: true });
});

// cancel a specific item in an order (admin)
app.post('/admin/cancel-order-item', requireAdmin, (req, res) => {
  const { orderId, itemId } = req.body || {};
  if (!orderId || !itemId) return res.status(400).json({ error: 'orderId and itemId are required' });
  const ord = orders[orderId];
  if (!ord) return res.status(404).json({ error: 'Order not found' });
  if (!Array.isArray(ord.items)) return res.status(400).json({ error: 'Order has no items' });
  // mark matching items as cancelled
  let changed = false;
  ord.items.forEach(it => {
    if (String(it.id) === String(itemId) && !it.cancelled) { it.cancelled = true; changed = true; }
  });
  if (!changed) return res.status(400).json({ error: 'No matching item found to cancel' });
  // if all items cancelled, mark order cancelled
  const allCancelled = ord.items.every(it => it.cancelled);
  if (allCancelled) {
    ord.status = 'cancelled';
    const timer = orderTimers.get(orderId);
    if (timer) { clearTimeout(timer); orderTimers.delete(orderId); }
    broadcast({ type: 'order_cancelled', orderId, order: ord });
  } else {
    broadcast({ type: 'order_updated', orderId, order: ord });
  }
  res.json({ ok: true, order: ord });
});

app.get('/table-locks', requireAdmin, (req, res) => {
  res.json({ locks: Array.from(tableLocks.entries()).map(([table, lock]) => serializeTableLock(table, lock)) });
});

app.post('/admin/reset-table', requireAdmin, (req, res) => {
  const { table } = req.body || {};
  if (!table) return res.status(400).json({ error: 'table is required' });
  clearTableLock(table);
  for (const [id, request] of checkoutRequests.entries()) {
    if (request.table === table) checkoutRequests.delete(id);
  }
  res.json({ ok: true });
});

app.get('/admin/checkout-requests', requireAdmin, (req, res) => {
  const requests = Array.from(checkoutRequests.values()).sort((a, b) => b.ts - a.ts);
  res.json({ requests });
});

app.post('/admin/create-checkout-request', requireAdmin, (req, res) => {
  const { table } = req.body || {};
  if (!table) return res.status(400).json({ error: 'table is required' });

  const lock = tableLocks.get(table);
  if (!lock || !lock.hasOrdered) return res.status(400).json({ error: 'Table is not occupied' });

  const existingRequest = Array.from(checkoutRequests.values()).find(r => r.table === table && r.sessionId === lock.sessionId);
  if (existingRequest) {
    return res.json({ ok: true, checkoutId: existingRequest.id, totalAmount: existingRequest.totalAmount, checkoutRequired: true, message: 'Bill request already exists' });
  }

  const tableOrders = Object.values(orders).filter(o => o.table === table && o.sessionId === lock.sessionId && o.status !== 'cancelled');
  if (tableOrders.length === 0) return res.status(400).json({ error: 'No active orders found for this table' });

  const totalAmount = tableOrders.reduce((sum, order) => {
    return sum + (order.items || []).reduce((orderSum, item) => orderSum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0);
  }, 0);

  const checkoutId = 'co_' + Math.random().toString(36).slice(2);
  const request = {
    id: checkoutId,
    table,
    sessionId: lock.sessionId,
    totalAmount,
    customerName: lock.customerName || '',
    customerMobile: lock.customerMobile || '',
    ts: Date.now(),
    source: 'admin'
  };
  checkoutRequests.set(checkoutId, request);
  broadcast({ type: 'checkout_request', data: request });
  res.json({ ok: true, checkoutId, totalAmount, checkoutRequired: true, message: 'Bill request created from occupied table' });
});

app.post('/admin/process-checkout', requireAdmin, (req, res) => {
  const { checkoutId } = req.body || {};
  if (!checkoutId) return res.status(400).json({ error: 'checkoutId is required' });
  const checkoutReq = checkoutRequests.get(checkoutId);
  if (!checkoutReq) return res.status(404).json({ error: 'Checkout request not found' });
  const { table, sessionId } = checkoutReq;
  // mark related orders as paid so they disappear from live orders
  const affected = Object.values(orders).filter(o => o.table === table && o.sessionId === sessionId && o.status !== 'cancelled' && o.status !== 'paid');
  const now = Date.now();
  affected.forEach(o => {
    o.status = 'paid';
    o.paidAt = now;
    const timer = orderTimers.get(o.id);
    if (timer) { clearTimeout(timer); orderTimers.delete(o.id); }
    broadcast({ type: 'order_paid', orderId: o.id, order: o });
  });
  clearTableLock(table);
  checkoutRequests.delete(checkoutId);
  broadcast({ type: 'checkout_processed', data: { checkoutId, table, sessionId } });
  res.json({ ok: true, paid: affected.map(o => o.id) });
});

app.get('/table-orders', (req, res) => {
  const table = String(req.query.table || '').trim();
  const sessionId = String(req.query.sessionId || '').trim();
  if (!table) return res.status(400).json({ error: 'table is required' });
  const tableOrders = Object.values(orders)
    .filter(o => o.table === table && (!sessionId || o.sessionId === sessionId))
    .sort((a, b) => a.ts - b.ts);
  res.json({ orders: tableOrders });
});

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msg); });
}

wss.on('connection', (ws, req) => {
  // verify session cookie for admin websocket
  const cookies = parseCookies(req.headers.cookie || '');
  const t = cookies['adm_tkn'];
  if (!t || !sessions.has(t)) { ws.send(JSON.stringify({ type: 'error', msg: 'unauthorized' })); ws.close(); return; }
  ws.send(JSON.stringify({ type: 'hello', msg: 'connected to orders realtime' }));
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => console.log(`Server running on http://${HOST}:${PORT}`));
