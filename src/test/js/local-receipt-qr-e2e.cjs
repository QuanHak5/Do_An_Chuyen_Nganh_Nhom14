// Use only on the disposable MariaDB app and dedicated fixtures documented in TEST_REPORT.md.
const assert = require('node:assert/strict');
const {writeFile} = require('node:fs/promises');
const {connect} = require('./local-ws-smoke.cjs');
const port = 18099;
const base = `http://127.0.0.1:${port}`;
const password = process.env.RECEIPT_QR_QA_PASSWORD;

async function api(path, {method = 'GET', token, data, status = 200} = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, {method, headers, body: data && JSON.stringify(data), signal: AbortSignal.timeout(15000)});
  assert.equal(response.status, status, `${method} ${path.split('/').slice(0, 4).join('/')} HTTP status`);
  if (response.headers.get('content-type')?.startsWith('application/pdf')) return Buffer.from(await response.arrayBuffer());
  const text = await response.text();
  try { return JSON.parse(text); } catch { return text; }
}

function login(name) {
  return api('/api/accounts/login', {method:'POST', data:{username:'receipt-' + name, password}});
}

async function subscribe(staff) {
  const connection = await connect(staff, port);
  connection.socket.send('SUBSCRIBE\nid:orders\ndestination:/topic/orders\n\n\0');
  await new Promise(resolve => setTimeout(resolve, 250));
  return connection;
}

async function main() {
  assert.equal(process.argv[2], '--isolated-db', 'Run only on the disposable test server on port 18099');
  assert.ok(password, 'RECEIPT_QR_QA_PASSWORD is needed for the disposable fixtures');
  const [staff, admin, customer] = await Promise.all(['staff', 'admin', 'customer'].map(login));
  const suffix = Date.now().toString(36);
  const category = await api('/api/categories', {method:'POST', token:admin, data:{name:'QA ' + suffix}});
  const menu = await Promise.all([
    ['Cơm tấm sườn nướng',125000], ['Bánh mì thịt nướng',27000]
  ].map(([name,price]) => api('/api/products', {
    method:'POST', token:admin, data:{name,price,status:'AVAILABLE',categoryId:category.id}
  })));
  const makeTable = name => api('/api/tables', {method:'POST',token:admin,data:{name:name + ' ' + suffix,capacity:4}});
  const qrTable = await makeTable('Bàn QR');
  const posTable = await makeTable('Bàn POS');
  const before = await api('/api/admin/revenue', {token:admin});
  const balance = await api('/api/loyalty/me', {token:customer});
  const count = qty => ({productId:menu[1].id,quantity:qty});
  const tablePath = `/api/table-qr/tables/${qrTable.id}`;
  const session = await api(tablePath + '/sessions', {method:'POST',token:staff});
  const sessionPath = `/api/table-qr/sessions/${session.token}`;
  assert.equal((await api(sessionPath)).tableName, qrTable.name);
  const submit = (requestKey, items, status) => api(sessionPath + '/orders', {method:'POST',data:{pin:session.pin,requestKey,items},status});
  const pay = (id, expectedTotal, status) => api(`/api/orders/${id}/pay-cash?expectedTotal=${expectedTotal}`, {method:'PUT',token:staff,status});
  const receipt = (id, token = staff) => api(`/api/orders/${id}/receipt`, {token});
  const pdf = (id, token = staff) => api(`/api/orders/${id}/receipt/pdf`, {token});
  const key = crypto.randomUUID();
  let connection = await subscribe(staff);
  let first;
  try {
    first = await submit(key, [{productId:menu[0].id,quantity:1},count(1)]);
    assert.equal(first.orderTotal, 152000);
    assert.match(await connection.waitFor('MESSAGE\n'), /REFRESH/);
    assert.deepEqual(await submit(key, [{productId:menu[0].id,quantity:1},count(1)]), first);
    connection.socket.close();
    connection = await subscribe(staff);
    const second = await submit(crypto.randomUUID(), [count(1)]);
    assert.match(await connection.waitFor('MESSAGE\n'), /REFRESH/);
    assert.equal(second.orderId, first.orderId);
    assert.equal(second.orderTotal, 179000);
  } finally { connection.socket.close(); }
  const fromPos = await api('/api/orders', {token:staff});
  assert.equal(fromPos.find(order => order.id === first.orderId).totalPrice, 179000);
  await pay(first.orderId, 152000, 409);
  assert.equal((await pay(first.orderId, 179000)).paid, true);
  assert.equal((await receipt(first.orderId)).total, 179000);
  const qrPdf = await pdf(first.orderId);
  assert.match(qrPdf.subarray(0, 8).toString(), /^%PDF-/);
  await submit(crypto.randomUUID(), [count(1)], 410);
  const updatedTables = await api('/api/tables', {token:staff});
  assert.equal(updatedTables.find(table => table.id === qrTable.id).status, 'AVAILABLE');
  console.log('PASS QR, duplicate retry, live POS, STOMP reconnect, cash, PDF, old QR rejected');

  const posData = {orderType:'DINE_IN',tableId:posTable.id,items:[count(1)]};
  const pos = await api('/api/orders',{method:'POST',token:staff,data:posData,status:201});
  assert.equal((await api('/api/orders',{method:'POST',token:staff,data:posData,status:201})).id,pos.id);
  await pay(pos.id, 54000);
  assert.equal((await receipt(pos.id)).total, 54000);
  assert.match((await pdf(pos.id)).subarray(0, 8).toString(), /^%PDF-/);
  console.log('PASS ordinary POS add/merge, cash and PDF');

  const order = await api('/api/orders',{method:'POST',token:customer,status:201,data:{
    orderType:'DELIVERY',customerName:'Khách kiểm thử',customerPhone:'0901234567',deliveryAddress:'Địa chỉ thử',
    voucherCode:'CHAOBANMOI',paymentMethod:'COD',items:[{productId:menu[0].id,quantity:1}]
  }});
  assert.equal(order.totalPrice, 106250);
  await pay(order.id, 106250);
  const paidReceipt = await receipt(order.id, customer);
  assert.equal(paidReceipt.total, 106250);
  assert.equal(paidReceipt.discount, 18750);
  assert.equal(paidReceipt.deliveryAddress, undefined);
  const collected = await api('/api/admin/revenue', {token:admin});
  const deliveryPdf = await pdf(order.id, customer);
  await pdf(order.id, customer);
  const after = await api('/api/admin/revenue', {token:admin});
  assert.equal(collected.totals.revenue - before.totals.revenue, 339250);
  assert.equal(collected.totals.paidOrders - before.totals.paidOrders, 3);
  assert.equal(after.totals.revenue, collected.totals.revenue);
  assert.equal((await api('/api/loyalty/me', {token:customer})).balance, balance.balance + 10);
  if (process.argv[3]) await writeFile(process.argv[3], deliveryPdf);
  console.log('PASS DELIVERY voucher, receipts, loyalty, exact revenue and read-only PDF');
}

main().catch(error => {
  console.error(`FAIL receipt and QR E2E: ${error.message}`);
  process.exitCode = 1;
});
