const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
process.env.TZ = 'UTC';

function page(file, extra = {}) {
  const dir = path.join(__dirname, '../../main/resources/static/js');
  const ctx = vm.createContext({console, ...extra});
  vm.runInContext(fs.readFileSync(path.join(dir, 'auth.js'), 'utf8'), ctx);
  const source = fs.readFileSync(path.join(dir, file), 'utf8');
  vm.runInContext(source.slice(0, source.lastIndexOf('(async function init()')), ctx);
  return code => vm.runInContext(code, ctx);
}

const cases = {
  'reservation cancellation uses Vietnam time on a browser in UTC'() {
    class Clock extends Date { static now() { return Date.parse('2026-11-30T10:00:00Z'); } }
    const run = page('customer-orders.js', {Date: Clock});
    assert.equal(run('canCancelReservation({orderType:"RESERVATION",status:"PENDING",reservationTime:"2026-11-30T17:30:00"})'), false);
    assert.equal(run('canCancelReservation({orderType:"RESERVATION",status:"PENDING",reservationTime:"2026-11-30T18:10:00"})'), true);
  },
  'booking date input uses Vietnam time on a browser in UTC'() {
    for (const js of ['customer.js', 'pos.js']) {
      const run = page(js);
      assert.equal(run('toDatetimeLocalValue(new Date("2026-11-30T20:15:00Z"))'), '2026-12-01T03:15');
    }
  },
  async 'POS ignores another submit if WebSocket redraws the button during checkout'() {
    let calls = 0;
    let submitButton = {};
    const complete = [];
    const run = page('pos.js', {document:{getElementById: () => submitButton}, alert: () => {},
      mockRequest: () => { calls++; return new Promise(resolve => complete.push(resolve)); }});
    run('apiFetch = mockRequest; state.cart = [{productId:10,quantity:1}]; state.selectedTableId = 1');
    const initial = run('submitOrder()');
    submitButton = {};
    const again = run('submitOrder()');
    for (const resolve of complete) resolve({ok:false,text: async () => 'Temporary error'});
    await Promise.all([initial, again]);
    assert.equal(calls, 1);
    assert.equal(submitButton.disabled, false);
  },
  'admin detail labels a reservation and shows its appointment'() {
    const elements = new Map();
    const run = page('admin-orders.js', {
      document: {getElementById: id => { if (!elements.has(id)) elements.set(id, {}); return elements.get(id); }},
      bootstrap: {Modal: {getInstance: () => ({show() {}})}}
    });
    run('currentOrders = [{id:1,orderType:"RESERVATION",status:"PENDING",reservationTime:"2026-11-30T17:30:00",totalPrice:0}]; showOrderDetail(1)');
    assert.equal(elements.get('modalOrderType').textContent, 'Đặt bàn');
    assert.match(elements.get('modalOrderAddress').textContent, /17:30/);
  },
  async 'list errors distinguish HTTP 500 from empty records'() {
    const run = page('driver.js');
    await assert.rejects(run('readList({ok:false,status:500,text:async ()=>"[]"})'), /HTTP 500/);
    assert.equal(run('state.orders.length'), 0);
  },
  'chat back link routes customer and driver to their own pages'() {
    for (const [role, href] of [['CUSTOMER', '/customer-orders'], ['DRIVER', '/driver'], ['STAFF', '/pos'], ['ADMIN', '/pos']]) {
      const link = {href:'/pos'};
      const run = page('chat.js', {URLSearchParams,window:{location:{search:'?orderId=1'}},document:{getElementById:()=>link}});
      run(`setChatBackLink(${JSON.stringify(role)})`);
      assert.equal(link.href, href);
    }
  }
};

(async () => {
  for (const [label, test] of Object.entries(cases)) {
    try { await test(); console.log(`PASS ${label}`); }
    catch (error) { console.error(`FAIL ${label} (${error.name})`); process.exitCode = 1; }
  }
})();
