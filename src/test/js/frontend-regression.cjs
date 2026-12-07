// Run with Node.js: node src/test/js/frontend-regression.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const jsDir = path.join(root, 'src/main/resources/static/js');
for (const file of fs.readdirSync(jsDir).filter(name => name.endsWith('.js'))) {
  new vm.Script(fs.readFileSync(path.join(jsDir, file), 'utf8'), {filename: file});
}
const templates = path.join(root, 'src/main/resources/templates');
for (const file of fs.readdirSync(templates).filter(name => name.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(templates, file), 'utf8');
  for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (match[1].trim()) new vm.Script(match[1], {filename: file});
  }
}
function authContext(status) {
  const data = new Map([['restaurant_token', 'test-token']]);
  const calls = [];
  const context = vm.createContext({
    localStorage: {getItem: k => data.get(k), setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k)},
    window: {location: {href: '/pos'}},
    FormData: class FormData {},
    fetch: async (url,options) => { calls.push({url,options}); return {status}; },
  });
  vm.runInContext(fs.readFileSync(path.join(jsDir, 'auth.js'), 'utf8'), context);
  return {context,data,calls};
}
async function run() {
  const forbidden = authContext(403);
  await vm.runInContext('apiFetch("/accounts")', forbidden.context);
  assert.equal(forbidden.data.get('restaurant_token'), 'test-token');
  assert.equal(forbidden.context.window.location.href, '/pos');
  const expired = authContext(401);
  await assert.rejects(vm.runInContext('apiFetch("/orders")', expired.context));
  assert.equal(expired.data.has('restaurant_token'), false);
  assert.equal(expired.context.window.location.href, '/login');
  const upload = authContext(200);
  await vm.runInContext('apiFetch("/images/upload", {method:"POST",body:new FormData()})', upload.context);
  assert.equal(upload.calls[0].options.headers['Content-Type'], undefined);
  assert.equal(upload.calls[0].options.headers.Authorization, 'Bearer test-token');

  const source = fs.readFileSync(path.join(jsDir, 'customer.js'), 'utf8');
  const show = source.slice(source.indexOf('async function showVNPayResultIfAny()'), source.indexOf('const resCart ='));
  async function banner(search, paid) {
    const elements = [];
    const container = {replaceChildren: element => elements.push(element)};
    const context = vm.createContext({URLSearchParams, console,
      window: {location: {search,pathname:'/'}, history: {replaceState() {}}},
      document: {getElementById: () => container, createElement: () => ({appendChild() {}})},
      isLoggedIn: () => true, isTokenExpired: () => false, getCurrentUser: () => ({role:'CUSTOMER'}),
      apiFetch: async () => ({ok:true}), readBody: async () => [{id:123,paid}],
    });
    vm.runInContext(show, context);
    await vm.runInContext('showVNPayResultIfAny()', context);
    return elements[0];
  }
  const injected = await banner('?paymentStatus=success&orderId=' + encodeURIComponent('<img src=x onerror=alert(1)>'), false);
  assert.equal(injected.className, 'alert alert-warning');
  assert.ok(!injected.textContent.includes('<img'));
  const unpaid = await banner('?paymentStatus=success&orderId=123', false);
  assert.equal(unpaid.className, 'alert alert-warning');
  const paid = await banner('?paymentStatus=failed&orderId=123', true);
  assert.equal(paid.className, 'alert alert-success');
  console.log('PASS: syntax of all JS/templates; 403 session preservation; 401 logout; authenticated multipart; XSS rejection; payment status from server.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
