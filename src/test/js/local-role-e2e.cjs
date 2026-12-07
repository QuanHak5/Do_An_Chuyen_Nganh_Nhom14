// Use only with the disposable Spring + MariaDB instance in TEST_REPORT.md.
const assert = require('node:assert/strict');
const {connect} = require('./local-ws-smoke.cjs');
const base = 'http://127.0.0.1:18082';
const fixture = 'qa_demo_';
const password = process.env.RESTAURANT_QA_PASSWORD;
const names = ['admin', 'staff', 'customer', 'driver', 'otherdriver'];
const nonce = Date.now().toString(36);

async function request(path, method = 'GET', token, body, expected = 200) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  assert.equal(response.status, expected, `${method} ${path} HTTP status`);
  const raw = await response.text();
  try { return JSON.parse(raw); } catch { return raw; }
}

function login(name) {
  return request('/api/accounts/login', 'POST', null, {username: fixture + name, password});
}

async function exchangeMessages(orderId, tokens) {
  const sessions = [];
  try {
    for (const token of tokens) {
      const client = await connect(token, 18082);
      sessions.push(client);
      client.socket.send(`SUBSCRIBE\nid:chat\ndestination:/topic/order.${orderId}\n\n\0`);
    }
    // The simple broker does not acknowledge SUBSCRIBE frames.
    await new Promise(resolve => setTimeout(resolve, 250));
    for (const [index, label] of ['customer', 'staff', 'driver'].entries()) {
      const content = `QA ${label} ${nonce}`;
      sessions[index].socket.send(`SEND\ndestination:/app/chat.send\ncontent-type:application/json\n\n${JSON.stringify({orderId,content})}\0`);
      const frames = await Promise.all(sessions.map(client => client.waitFor('MESSAGE\n')));
      for (const frame of frames) {
        assert.equal(JSON.parse(frame.slice(frame.indexOf('\n\n') + 2)).content, content);
      }
    }
  } finally {
    for (const client of sessions) client.socket.close();
  }
}

async function main() {
  assert.equal(process.argv[2], '--isolated-db', 'Test must target the disposable database');
  assert.ok(password && password.length >= 6, 'Set the disposable fixture password');
  if (process.argv[3] === '--register-fixtures') {
    for (const name of names) {
      await request('/api/accounts/register', 'POST', null, {
        username: fixture + name, password, fullName: `QA ${name}`, phoneNumber: '0901234567'
      });
    }
    console.log('PASS registered five disposable accounts');
    return;
  }

  const [admin, staff, customer, driver, otherDriver] = await Promise.all(names.map(login));
  const accounts = await request('/api/accounts', 'GET', admin);
  assert.deepEqual(names.map(name => accounts.find(a => a.username === fixture + name)?.role),
    ['ADMIN', 'STAFF', 'CUSTOMER', 'DRIVER', 'DRIVER']);
  await request('/api/tables', 'GET', null, undefined, 401);
  await request('/api/accounts', 'GET', staff, undefined, 403);
  await request('/api/no-such-resource', 'GET', staff, undefined, 404);
  console.log('PASS login for all roles, authenticated 404, session-required 401, role 403');

  const category = await request('/api/categories', 'POST', admin, {name: `QA menu ${nonce}`});
  const product = await request('/api/products', 'POST', admin, {
    name: `QA rice ${nonce}`, categoryId: category.id, status: 'AVAILABLE', price: 32000, imageUrl: 'https://example.invalid/fixture.png'
  });
  const table = await request('/api/tables', 'POST', admin, {name: `QA table ${nonce}`, capacity: 4, status: 'AVAILABLE'});
  await request('/api/tables', 'POST', admin, {name: table.name, capacity: 4, status: 'AVAILABLE'}, 409);
  const item = {productId: product.id, quantity: 1};
  const dinePayload = {orderType: 'DINE_IN', tableId: table.id, items: [item]};
  const simultaneous = await Promise.all([1, 2].map(() => request('/api/orders', 'POST', staff, dinePayload, 201)));
  assert.equal(simultaneous[0].id, simultaneous[1].id, 'Concurrent writes allocated multiple active orders');
  const dineIn = (await request('/api/orders', 'GET', staff)).find(o => o.id === simultaneous[0].id);
  assert.equal(dineIn.orderDetails.length, 2);
  assert.equal(dineIn.totalPrice, 64000);
  assert.equal(dineIn.diningTable.status, 'OCCUPIED');
  const cash = await Promise.all([1, 2].map(() => request(`/api/orders/${dineIn.id}/pay-cash`, 'PUT', staff)));
  assert.ok(cash.every(order => order.paid && order.totalPrice === 64000));
  assert.equal((await request('/api/tables', 'GET', staff)).find(t => t.id === table.id).status, 'AVAILABLE');
  console.log('PASS concurrent same-table orders and cash retries using MariaDB');

  await request(`/api/products/${product.id}`, 'DELETE', admin, undefined, 409);
  await request(`/api/categories/${category.id}`, 'DELETE', admin, undefined, 409);
  await request(`/api/tables/${table.id}`, 'DELETE', admin, undefined, 409);
  assert.ok((await request('/api/products')).some(p => p.id === product.id));
  assert.ok((await request('/api/categories')).some(c => c.id === category.id));
  assert.ok((await request('/api/tables', 'GET', staff)).some(t => t.id === table.id));
  console.log('PASS delete conflicts preserve ordered product, category and historical table');

  const contact = {customerName:'QA guest', customerPhone:'0901234567'};
  const future = hours => new Date(Date.now() + hours * 3600000 + 7 * 3600000).toISOString().slice(0, 19);
  const makeReservation = hours => request('/api/orders', 'POST', customer, {
    ...contact, orderType:'RESERVATION', reservationTime:future(hours), items:[item]
  }, 201);
  const reservation = await makeReservation(2);
  const precheck = await request(`/api/admin/orders/${reservation.id}/assign-table?tableId=${table.id}`, 'PUT', staff);
  assert.equal(precheck.diningTable.status, 'RESERVED');
  await request(`/api/admin/orders/${reservation.id}/check-in`, 'PUT', staff);
  const checkedIn = await request('/api/orders', 'POST', staff, dinePayload, 201);
  assert.equal(checkedIn.id, reservation.id);
  assert.equal(checkedIn.totalPrice, 64000);
  await request(`/api/orders/${reservation.id}/pay-cash`, 'PUT', staff);
  const soon = await makeReservation(0.5);
  await request(`/api/orders/${soon.id}/cancel-reservation`, 'PUT', customer, undefined, 400);
  const later = await makeReservation(3);
  const cancelled = await request(`/api/orders/${later.id}/cancel-reservation`, 'PUT', customer);
  assert.equal(cancelled.status, 'CANCELLED');
  console.log('PASS customer reservation, staff assignment/check-in/add dishes and cancellation deadline');

  const delivery = await request('/api/orders', 'POST', customer, {
    ...contact, orderType:'DELIVERY', deliveryAddress:'QA address', items:[item]
  }, 201);
  for (const status of ['COOKING', 'SERVED']) {
    await request(`/api/admin/orders/${delivery.id}/status?status=${status}`, 'PUT', staff);
  }
  const driverId = accounts.find(a => a.username === fixture + 'driver').id;
  await request(`/api/orders/${delivery.id}/assign-driver?driverId=${driverId}`, 'PUT', admin);
  assert.ok((await request('/api/orders', 'GET', driver)).some(o => o.id === delivery.id));
  assert.ok(!(await request('/api/orders', 'GET', otherDriver)).some(o => o.id === delivery.id));
  await request(`/api/chat/history?orderId=${delivery.id}`, 'GET', driver);
  await request(`/api/chat/history?orderId=${delivery.id}`, 'GET', otherDriver, undefined, 403);
  await exchangeMessages(delivery.id, [customer, staff, driver]);
  const history = await request(`/api/chat/history?orderId=${delivery.id}`, 'GET', driver);
  assert.deepEqual(history.map(message => message.content), ['customer', 'staff', 'driver'].map(role => `QA ${role} ${nonce}`));
  console.log('PASS shared order chat over three live STOMP connections with persisted history');
  await request(`/api/orders/${delivery.id}/delivered`, 'PUT', otherDriver, undefined, 403);
  await request(`/api/orders/${delivery.id}/delivered`, 'PUT', driver);
  for (const [token, path] of [[customer, '/api/orders/customer'], [staff, '/api/orders'], [admin, '/api/admin/orders?size=100&sort=id,desc'], [driver, '/api/orders']]) {
    const orders = await request(path, 'GET', token);
    assert.equal((orders.content ?? orders).find(o => o.id === delivery.id)?.status, 'DELIVERED');
  }
  console.log('PASS delivery synchronization across all roles and driver chat/order permissions');
}
main().catch(error => { console.error(`FAIL ${error.message}`); process.exitCode = 1; });
