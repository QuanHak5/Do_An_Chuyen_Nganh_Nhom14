// Local fixtures only. Run with node src/test/js/qa-regression.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const scripts = path.join(__dirname, '../../main/resources/static/js');
const tests = [];
function test(name, run) { tests.push({name, run}); }
function page(file, globals = {}) {
  const ctx = vm.createContext({console, URL, URLSearchParams, requireAuth: () => null, ...globals});
  vm.runInContext(fs.readFileSync(path.join(scripts, 'auth.js'), 'utf8'), ctx);
  const source = fs.readFileSync(path.join(scripts, file), 'utf8');
  const init = source.lastIndexOf('(async function init()');
  vm.runInContext(init < 0 ? source : source.slice(0, init), ctx);
  return code => vm.runInContext(code, ctx);
}
function customer(entries = []) {
  const values = new Map(entries);
  return page('customer.js', {localStorage: {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)
  }});
}
test('G01 POS offers only available tables without active orders', () => {
  const run = page('pos.js');
  assert.equal(run('isTableFree({id: 4, status: "OCCUPIED"})'), false);
  assert.equal(run('isTableFree({id: 4, status: "AVAILABLE"})'), true);
  assert.equal(run('state.orders = [{diningTable:{id:4},status:"PENDING"}]; isTableFree({id:4,status:"AVAILABLE"})'), false);
});
test('G02 persisted cart with wrong JSON shape recovers', () => {
  const run = customer([['restaurant_cart','{"old":true}']]);
  assert.equal(run('loadCartFromStorage(); Array.isArray(state.cart)'), true);
});
test('G03 checkout contact stays with the signed-in account', () => {
  const run = customer();
  assert.equal(run(`let qaName = 'alpha'; getCurrentUser = () => ({username: qaName}); isTokenExpired = () => false;
    saveCustomerInfo({customerName:'Person A'}); qaName = 'beta'; loadSavedCustomerInfo().customerName`), undefined);
  assert.equal(run(`qaName = 'alpha'; loadSavedCustomerInfo().customerName`), 'Person A');
});
test('G04 POS encodes quotes in the product image attribute', () => {
  const grid = {innerHTML: '', querySelectorAll: () => []};
  const run = page('pos.js', {document: {getElementById: () => grid}});
  run(`state.products = [{id:1,name:'Product',price:10,status:'AVAILABLE',imageUrl:'https://example.invalid/a"b'}]; renderProductGrid()`);
  assert.match(grid.innerHTML, /src="https:\/\/example\.invalid\/a&quot;b"/);
});
test('G05 driver surfaces HTTP failure before processing order data', async () => {
  const run = page('driver.js');
  await assert.rejects(run(`apiFetch = async () => ({ok:false,status:503,text:async()=>'{"status":503}'}); loadMyOrders()`), /503/);
});
test('F01 realtime schedules a fresh connection after close and cancels on pagehide', () => {
  const callbacks = {};
  const clients = [];
  const timers = new Map();
  let nextTimer = 0;
  const run = page('chat.js', {
    window:{location:{search:'?orderId=1'},addEventListener:(name,fn) => { callbacks[name] = fn; }},
    SockJS: class { close() { this.closed = true; } },
    Stomp: {over: socket => {
      const client = {socket,connect(headers, success, failure) { this.success = success; this.failure = failure; }};
      clients.push(client); return client;
    }},
    setTimeout: fn => { timers.set(++nextTimer,fn); return nextTimer; }, clearTimeout: id => timers.delete(id)
  });
  run('getToken = () => "fixture"; isTokenExpired = () => false; connectRealtime(() => {});');
  clients[0].failure();
  assert.equal(timers.size, 1);
  const [id, retry] = timers.entries().next().value;
  timers.delete(id);
  retry();
  assert.equal(clients.length, 2);
  clients[1].failure();
  callbacks.pagehide();
  assert.equal(timers.size, 0);
  assert.equal(clients[1].socket.closed, true);
});
(async () => {
  for (const {name, run} of tests) {
    try { await run(); console.log(`PASS ${name}`); }
    catch (error) { console.error(`FAIL ${name} (${error.name})`); process.exitCode = 1; }
  }
})();
