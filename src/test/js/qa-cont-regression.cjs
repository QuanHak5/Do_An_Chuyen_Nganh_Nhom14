const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
process.env.TZ = 'UTC';

function page(file, extra = {}) {
  const dir = path.join(__dirname, '../../main/resources/static/js');
  const ctx = vm.createContext({console, ...extra});
  vm.runInContext(fs.readFileSync(path.join(dir, 'auth.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(dir, 'receipt-actions.js'), 'utf8'), ctx);
  const source = fs.readFileSync(path.join(dir, file), 'utf8');
  vm.runInContext(source.slice(0, source.lastIndexOf('(async function init()')), ctx);
  return code => vm.runInContext(code, ctx);
}

function fakeElements() {
  const elements = new Map();
  return {
    getElementById(id) {
      if (!elements.has(id)) {
        const classes = new Set();
        elements.set(id, {
          classList: {
            add: value => classes.add(value),
            remove: value => classes.delete(value),
            toggle: (value, force) => force ? classes.add(value) : classes.delete(value),
            contains: value => classes.has(value)
          },
          querySelectorAll: () => []
        });
      }
      return elements.get(id);
    }
  };
}

const cases = {
  async 'QR ignores a double tap and retries the same request after a lost response'() {
    const document = fakeElements(), storage = new Map(), requests = [], controls = [];
    document.getElementById('qrPin').value = '273814';
    const run = page('table-order.js', {document, URL, crypto: require('node:crypto').webcrypto,
      location: {pathname:'/table-order/test-fixture'},
      sessionStorage: {getItem:key => storage.get(key) ?? null, setItem:(key,value) => storage.set(key,value),
        removeItem:key => storage.delete(key)},
      fetch: (path, options) => {
        requests.push(JSON.parse(options.body));
        return new Promise((resolve, reject) => controls.push({resolve, reject}));
      }});
    run('renderQrMenu = () => {}; renderQrCart = () => {}; qrSessionActive = true; qrCart.set(42, 2)');
    const first = run('sendQrCart({preventDefault(){}})');
    await run('sendQrCart({preventDefault(){}})');
    assert.equal(requests.length, 1);
    assert.equal([...storage.values()][0].includes('273814'), false);
    controls[0].reject(new Error('connection lost'));
    await first;
    const retry = run('sendQrCart({preventDefault(){}})');
    assert.equal(requests.length, 2);
    assert.equal(requests[0].requestKey, requests[1].requestKey);
    controls[1].resolve({ok:true,status:200,json:async () => ({addedQuantity:2,orderId:18,orderTotal:54000})});
    await retry;
    assert.equal(storage.size, 0);
    assert.match(document.getElementById('qrSubmitNotice').textContent, /đơn #18/);
    run('qrCart.set(42, 1)');
    const closed = run('sendQrCart({preventDefault(){}})');
    controls[2].resolve({ok:false,status:410});
    await closed;
    assert.match(document.getElementById('qrPageNotice').textContent, /kết thúc/);
    assert.equal(document.getElementById('qrLayout').classList.contains('d-none'), true);
  },
  'receipt print styles select paper and exclude the controls when printing'() {
    const css = fs.readFileSync(path.join(__dirname, '../../main/resources/static/css/receipt.css'), 'utf8');
    assert.match(css, /@page receipt-a4\s*\{ size: A4;/);
    assert.match(css, /@page receipt-80mm\s*\{ size: 80mm/);
    assert.match(css, /@media print[\s\S]*\.receipt-controls, \.receipt-message \{ display: none;/);
  },
  'receipts appear for paid delivery and hide for unpaid or reserved orders'() {
    const run = page('customer-orders.js');
    assert.match(run('receiptActions({id:12,paid:true,status:"DELIVERED",orderType:"DELIVERY",totalPrice:125000})'), /\/receipt\/12\?mode=print/);
    assert.match(run('receiptActions({id:12,paid:true,status:"DELIVERED",orderType:"DELIVERY",totalPrice:125000})'), /Tải PDF/);
    assert.equal(run('receiptActions({id:12,paid:false,status:"PENDING",orderType:"DELIVERY",totalPrice:125000})'), '');
    assert.equal(run('receiptActions({id:12,paid:true,status:"PENDING",orderType:"RESERVATION",totalPrice:125000})'), '');
    assert.equal(run('receiptActions({id:12,paid:true,status:"CANCELLED",orderType:"DELIVERY",totalPrice:125000})'), '');
  },
  'checkout estimates points from the discounted amount'() {
    const document = fakeElements();
    const run = page('customer.js', {document});
    run(`state.cart = [{productId: 1, name: "Dish", price: 125000, quantity: 1}];
      state.appliedVoucher = {code:"TEST", discountAmount:30000}; renderCartDrawer()`);
    const estimate = document.getElementById('checkoutLoyaltyEstimate');
    assert.match(estimate.textContent, /khoảng 9 Xu/);
    run('state.cart = []; renderCartDrawer()');
    assert.equal(estimate.textContent, '');
    assert.equal(estimate.classList.contains('d-none'), true);
  },
  async 'checkout accepts a confirmed GPS pin when address lookup returns nothing'() {
    const document = fakeElements(), requests = [], alerts = [];
    const fields = {checkoutName: 'Khách thử', checkoutPhone: '0912345678', checkoutAddress: '',
      checkoutLocationNote: 'Cổng xanh', checkoutNote: ''};
    for (const [id, value] of Object.entries(fields)) document.getElementById(id).value = value;
    const run = page('customer.js', {document, alert: message => alerts.push(message),
      fetch: async () => ({ok: false}),
      request: async (url, options) => {
        requests.push({url, ...JSON.parse(options.body)});
        return {ok: true, text: async () => '{"id":42,"totalPrice":50000}'};
      }});
    run(`isLoggedIn = () => true; isTokenExpired = () => false;
      saveCustomerInfo = saveCartToStorage = clearAppliedVoucher = renderProductGrid =
        renderCartBadge = renderCartDrawer = showOrderSuccessBanner = () => {};
      cartOffcanvas = {hide(){}};
      apiFetch = (url, options) => options ? request(url, options) : Promise.resolve({ok:false});
      state.selectedPayment = 'COD'; state.cart = [{productId: 1, quantity: 1}];
      state.location = {lat: 10.77672, lng: 106.70098};`);
    assert.equal(await run('reverseGeocode(state.location.lat, state.location.lng)'), null);
    await run('submitOrder()');
    assert.equal(requests.length, 1, alerts.join(' / '));
    assert.deepEqual(alerts, []);
    assert.equal(requests[0].url, '/orders');
    assert.equal(requests[0].paymentMethod, 'COD');
    assert.match(requests[0].deliveryAddress, /\[GPS: 10\.77672,106\.70098\]$/);
    assert.equal(requests[0].note, 'Định vị: Cổng xanh');

    const driver = page('driver.js', {order: {id: 42, deliveryAddress: requests[0].deliveryAddress}});
    assert.match(driver('renderOrderCard(order)'), /maps\/search\/\?api=1&query=10\.77672%2C106\.70098/);
    assert.match(driver('renderOrderCard({...order, deliveryAddress:"10 Đường A"})'), /query=10%20%C4%90%C6%B0%E1%BB%9Dng%20A/);

    assert.equal(document.getElementById('checkoutAddress').value, '');
    run('state.cart = [{productId: 1, quantity: 1}]');
    document.getElementById('checkoutAddress').value = '10 Đường A';
    await run('submitOrder()');
    assert.equal(requests[1].deliveryAddress, '10 Đường A [GPS: 10.77672,106.70098]');

    run('state.cart = [{productId: 1, quantity: 1}]; state.location = null');
    await run('submitOrder()');
    assert.equal(requests[2].deliveryAddress, '10 Đường A');
  },
  async 'checkout focuses the specific missing delivery field'() {
    const document = fakeElements(), alerts = [];
    let focused;
    for (const id of ['checkoutName', 'checkoutPhone', 'checkoutAddress', 'checkoutLocationNote', 'checkoutNote']) {
      const field = document.getElementById(id);
      field.value = '';
      field.focus = () => { focused = id; };
    }
    const run = page('customer.js', {document, alert: message => alerts.push(message)});
    run(`isLoggedIn = () => true; isTokenExpired = () => false;
      apiFetch = () => { throw new Error('Missing data must not submit'); };
      state.cart = [{productId: 1, quantity: 1}]; state.location = {lat: 91, lng: 106.7};`);
    await run('submitOrder()');
    assert.equal(focused, 'checkoutName');
    assert.match(alerts.at(-1), /họ và tên/i);
    document.getElementById(focused).value = 'Khách thử';
    await run('submitOrder()');
    assert.equal(focused, 'checkoutPhone');
    assert.match(alerts.at(-1), /số điện thoại/i);
    document.getElementById(focused).value = '0912345678';
    await run('submitOrder()');
    assert.equal(focused, 'checkoutAddress');
    assert.match(alerts.at(-1), /địa chỉ giao hàng hoặc ghim/i);
  },
  'order history only describes points actually earned on a paid order'() {
    const run = page('customer-orders.js');
    assert.equal(run('earnedPointsLabel({paid: true, loyaltyPointsEarned: 12})'), '+12 Xu đã nhận');
    assert.equal(run('earnedPointsLabel({paid: false, loyaltyPointsEarned: 12})'), '');
    assert.equal(run('earnedPointsLabel({paid: true})'), '');
  },
  async 'coin wallet shows server totals and history and removes daily check-in'() {
    const dir = path.join(__dirname, '../../main/resources/templates');
    const account = fs.readFileSync(path.join(dir, 'account.html'), 'utf8');
    const home = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.match(account, /id="tab-loyalty"/);
    assert.match(home, /\/account\?tab=loyalty/);
    assert.doesNotMatch(account + home, /điểm danh|checkin|sidebarStreak/i);
    const document = fakeElements();
    const token = 'test.' + Buffer.from(JSON.stringify({
      sub: 'fixture', role: 'CUSTOMER', exp: Math.floor(Date.now() / 1000) + 600
    })).toString('base64url') + '.fixture';
    const run = page('account.js', {document, atob, localStorage: {getItem: () => token}});
    await run(`apiFetch = async () => ({ok:true,json:async () => ({
      balance: 112, totalEarned: 12, totalSpent: 0, vipCost: 100, page: 0, hasNext: false,
      transactions: [{orderId:42,type:"EARN",pointsDelta:12,paidAmount:125000,createdAt:"2026-12-01T10:00:00+07:00"}]
    })}); loadLoyaltyWallet()`);
    assert.equal(document.getElementById('loyaltyBalance').textContent, '112 Xu');
    assert.equal(document.getElementById('loyaltyEarned').textContent, '12 Xu');
    assert.match(document.getElementById('loyaltyHistory').innerHTML, /đơn #42.*10:00:00.*\+12 Xu/s);
    assert.equal(document.getElementById('redeemVipBtn').disabled, false);
    await run('apiFetch = async () => ({ok:false}); loadLoyaltyWallet()');
    assert.match(document.getElementById('loyaltyStatus').textContent, /Không tải được/);
    assert.equal(document.getElementById('loyaltyRetry').classList.contains('d-none'), false);
  },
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
