const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../main/resources/static/js/revenue.js"), "utf8");

function client(overrides = {}) {
  const nodes = new Map();
  const element = () => ({
    dataset: {},
    attributes: {},
    children: [],
    handlers: {},
    style: { setProperty() {} },
    hidden: true,
    appendChild(child) { this.children.push(child); return child; },
    replaceChildren() { this.children = []; },
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(type, listener) { this.handlers[type] = listener; }
  });
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, element());
      return nodes.get(id);
    },
    createElement: element,
    createElementNS: element,
    querySelectorAll: () => []
  };
  const form = document.getElementById("revenueFilters");
  form.reportValidity = () => true;
  form.querySelectorAll = () => [];
  document.getElementById("revenueGranularity").value = "DAY";
  const context = vm.createContext({
    document, URLSearchParams, AbortController, RESTAURANT_TIME_ZONE: "Asia/Ho_Chi_Minh",
    requireAuth: () => null, logout() {}, ...overrides
  });
  vm.runInContext(source, context);
  return { context, node: document.getElementById };
}

function fixture() {
  return {
    from: "2026-12-01", to: "2026-12-03",
    totals: { paidOrders: 0, ordersCreated: 0, legacyPaidOrdersWithoutReceipt: 0 },
    byType: [{ type: "DELIVERY", revenue: 0 }],
    byStatus: [{ status: "PENDING", count: 0 }],
    timeline: [], topProducts: []
  };
}

test("filter presets switch at the Vietnam calendar midnight", () => {
  const { context } = client();
  const evaluate = (preset, date) =>
    JSON.parse(vm.runInContext(`JSON.stringify(revenuePresetDates("${preset}", new Date("${date}")))`, context));
  assert.deepEqual(evaluate("today", "2026-11-30T16:59:59Z"), { from: "2026-11-30", to: "2026-11-30" });
  assert.deepEqual(evaluate("month", "2026-11-30T17:00:00Z"), { from: "2026-12-01", to: "2026-12-01" });
  assert.deepEqual(evaluate("last7", "2026-11-30T17:00:00Z"), { from: "2026-11-25", to: "2026-12-01" });
});

test("empty and populated report states render and product names stay text", () => {
  const { context, node } = client();
  const render = vm.runInContext("renderRevenue", context);
  const report = fixture();
  render(report);
  assert.equal(node("revenueTrendEmpty").hidden, false);
  assert.equal(node("revenueTopEmpty").hidden, false);
  assert.equal(node("revenueLegacy").hidden, true);

  const name = '<img src="invalid" alt="Test">';
  report.totals = { paidOrders: 1, ordersCreated: 1, legacyPaidOrdersWithoutReceipt: 2 };
  report.timeline = [{ from: report.from, to: report.to, revenue: 55000, paidOrders: 1 }];
  report.topProducts = [{ name, quantity: 5, sales: 55000 }];
  render(report);
  assert.equal(node("revenueTrendEmpty").hidden, true);
  assert.equal(node("revenueTrendDetails").hidden, false);
  assert.equal(node("revenueLegacy").hidden, false);
  assert.equal(node("revenueTopRows").children[0].children[0].textContent, name);
  assert.equal(node("revenueTopRows").children[0].children[0].children.length, 0);
});

test("new filters abort the old request and a forbidden response suppresses the results", async () => {
  const requests = [];
  const { node } = client({
    requireAuth: () => ({ username: "fixture-admin", role: "ADMIN" }),
    apiFetch: (url, options) => new Promise((resolve) => requests.push({ url, resolve, ...options }))
  });
  assert.equal(requests.length, 1);
  assert.equal(node("revenueLoading").hidden, false);
  node("revenueFrom").value = "2026-12-01";
  node("revenueTo").value = "2026-12-03";
  node("revenueGranularity").value = "WEEK";
  node("revenueGranularity").handlers.change();
  assert.equal(requests.length, 2);
  assert.equal(requests[0].signal.aborted, true);
  assert.match(requests[1].url, /from=2026-12-01&to=2026-12-03&granularity=WEEK$/);
  requests[1].resolve({ ok: false, status: 403 });
  requests[0].resolve({ ok: true, json: async () => fixture() });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(node("revenueResults").hidden, true);
  assert.equal(node("revenueError").hidden, false);
  assert.match(node("revenueError").textContent, /không có quyền/);
  assert.equal(node("revenueLoading").hidden, true);
});
