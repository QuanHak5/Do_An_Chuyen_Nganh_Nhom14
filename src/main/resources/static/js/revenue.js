const revenueMoney = new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", minimumFractionDigits: 0, maximumFractionDigits: 2
});
const revenueCount = new Intl.NumberFormat("vi-VN");
const revenueAxis = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const revenueDate = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC"
});
const revenueShortDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const revenueTypeLabels = { DELIVERY: "Giao hàng", DINE_IN: "Tại bàn trực tiếp", RESERVATION: "Đặt bàn" };
const revenueStatusLabels = {
  PENDING: "Chờ xử lý", COOKING: "Đang chế biến", SERVED: "Đã lên món", PAID: "Đã thanh toán",
  CANCELLED: "Đã hủy", DELIVERING: "Đang giao", DELIVERED: "Đã giao"
};

function revenuePresetDates(preset, now = new Date()) {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: RESTAURANT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  const part = (type) => dateParts.find((value) => value.type === type).value;
  const to = part("year") + "-" + part("month") + "-" + part("day");

  if (preset === "today") return { from: to, to };
  if (preset === "month") return { from: to.slice(0, 7) + "-01", to };
  const fromDate = new Date(to);
  fromDate.setUTCDate(fromDate.getUTCDate() - 6);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

function revenueDateRange(from, to, formatter = revenueDate) {
  const first = formatter.format(new Date(from));
  return from === to ? first : first + " – " + formatter.format(new Date(to));
}

function revenueElement(tag, context, value, className) {
  const node = context.appendChild(document.createElement(tag));
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function revenueTable(rows, body) {
  body.replaceChildren();
  for (const cells of rows) {
    const row = revenueElement("tr", body);
    cells.forEach((cell, index) => revenueElement("td", row, cell, index > 0 ? "text-end" : ""));
  }
}

function revenueBars(container, rows, format) {
  container.replaceChildren();
  const max = Math.max(...rows.map((row) => row.value), 1);
  for (const row of rows) {
    const bar = revenueElement("div", container);
    const label = revenueElement("div", bar, null, "bb-revenue-bar-label");
    revenueElement("span", label, row.label);
    revenueElement("strong", label, format.format(row.value));
    const meter = revenueElement("div", bar, null, "bb-revenue-meter");
    meter.dataset.key = row.key;
    meter.setAttribute("aria-hidden", "true");
    revenueElement("span", meter).style.setProperty("--bb-report-share", (row.value / max) * 100 + "%");
  }
}

function revenueSvg(tag, parent, attributes, value) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, attr] of Object.entries(attributes)) element.setAttribute(name, attr);
  if (value != null) element.textContent = value;
  return parent.appendChild(element);
}

function revenueTrend(container, periods) {
  container.replaceChildren();
  const svg = revenueSvg("svg", container, {
    viewBox: "0 0 620 232", role: "img", "aria-label": "Biểu đồ đường doanh thu bằng đồng Việt Nam"
  });
  const max = Math.max(...periods.map((period) => period.revenue), 1);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const ceiling = Math.ceil(max / magnitude) * magnitude;
  const left = 74;
  const right = 600;
  const bottom = 196;
  const chartHeight = 170;
  const points = periods.map((period, index) => ({
    x: periods.length === 1 ? (left + right) / 2 : left + index * (right - left) / (periods.length - 1),
    y: bottom - (period.revenue / ceiling) * chartHeight
  }));
  for (let tick = 0; tick <= 4; tick += 1) {
    const y = bottom - (tick / 4) * chartHeight;
    revenueSvg("line", svg, { x1: left, x2: right, y1: y, y2: y, class: "bb-revenue-gridline" });
    revenueSvg("text", svg, { x: left - 8, y: y + 4, "text-anchor": "end" }, revenueAxis.format((tick / 4) * ceiling));
  }

  const coords = points.map((p) => p.x + "," + p.y).join(" ");
  if (points.length > 1) {
    revenueSvg("polygon", svg, { points: left + "," + bottom + " " + coords + " " + right + "," + bottom, class: "bb-revenue-area" });
    revenueSvg("polyline", svg, { points: coords, class: "bb-revenue-line" });
  }

  const labelIndices = new Set(Array.from({ length: Math.min(points.length, 6) }, (_, i) =>
    Math.round(i * (points.length - 1) / Math.max(1, Math.min(points.length, 6) - 1))));
  points.forEach((point, index) => {
    const period = periods[index];
    if (periods.length < 40 || labelIndices.has(index)) {
      const dot = revenueSvg("circle", svg, { cx: point.x, cy: point.y, r: 4, class: "bb-revenue-point" });
      revenueSvg("title", dot, {}, revenueDateRange(period.from, period.to) + " · " + revenueMoney.format(period.revenue));
    }
    if (labelIndices.has(index)) {
      revenueSvg("text", svg, {
        x: point.x, y: bottom + 23, "text-anchor": index === periods.length - 1 && periods.length > 1 ? "end" : "middle"
      }, revenueShortDate.format(new Date(period.from)));
    }
  });
}

function renderRevenue(report) {
  const get = (id) => document.getElementById(id);
  for (const node of document.querySelectorAll("[data-revenue-value]")) {
    const key = node.dataset.revenueValue;
    const format = key === "revenue" || key === "averagePaidOrder" ? revenueMoney : revenueCount;
    node.textContent = format.format(report.totals[key]);
  }
  get("revenueRangeLabel").textContent = revenueDateRange(report.from, report.to) + " · UTC+7";
  const legacy = get("revenueLegacy");
  legacy.hidden = !report.totals.legacyPaidOrdersWithoutReceipt;
  legacy.textContent = revenueCount.format(report.totals.legacyPaidOrdersWithoutReceipt)
    + " đơn tạo trong kỳ đã đánh dấu thanh toán nhưng thiếu thời điểm thu có chứng từ. Các đơn này chưa được tính vào doanh thu.";
  get("revenueOrderCount").textContent = revenueCount.format(report.totals.ordersCreated);

  const trend = get("revenueTrendChart");
  const hasPayments = report.totals.paidOrders > 0;
  trend.hidden = get("revenueTrendDetails").hidden = !hasPayments;
  get("revenueTrendEmpty").hidden = hasPayments;
  if (hasPayments) {
    revenueTrend(trend, report.timeline);
    revenueTable(report.timeline.map((period) => [revenueDateRange(period.from, period.to),
      revenueCount.format(period.paidOrders), revenueMoney.format(period.revenue)]), get("revenuePeriodRows"));
  } else {
    trend.replaceChildren();
    get("revenuePeriodRows").replaceChildren();
  }

  revenueBars(get("revenueByType"), report.byType.map(({ type, revenue }) =>
    ({ key: type, label: revenueTypeLabels[type], value: revenue })), revenueMoney);
  revenueBars(get("revenueByStatus"), report.byStatus.map(({ status, count }) =>
    ({ key: status, label: revenueStatusLabels[status], value: count })), revenueCount);

  get("revenueTopTable").hidden = report.topProducts.length === 0;
  get("revenueTopEmpty").hidden = report.topProducts.length > 0;
  revenueTable(report.topProducts.map(({ name, quantity, sales }) =>
    [name, revenueCount.format(quantity), revenueMoney.format(sales)]), get("revenueTopRows"));
}

(function initRevenue() {
  const user = requireAuth(["ADMIN"]);
  if (!user) return;

  const get = (id) => document.getElementById(id);
  const form = get("revenueFilters");
  const from = get("revenueFrom");
  const to = get("revenueTo");
  const granularity = get("revenueGranularity");
  const loading = get("revenueLoading");
  const error = get("revenueError");
  const results = get("revenueResults");
  const presets = form.querySelectorAll("[data-revenue-preset]");
  let activeRequest;

  function selectPreset(preset) {
    for (const button of presets) button.setAttribute("aria-pressed", String(button.dataset.revenuePreset === preset));
  }

  async function loadReport() {
    activeRequest?.abort();
    results.hidden = true;
    loading.hidden = true;
    error.hidden = true;
    if (!form.reportValidity()) return;
    const days = (Date.parse(to.value) - Date.parse(from.value)) / 86400000 + 1;
    if (days < 1 || days > 366) {
      error.textContent = "Chọn khoảng ngày theo thứ tự, tối đa 366 ngày.";
      error.hidden = false;
      return;
    }

    const request = new AbortController();
    activeRequest = request;
    const params = new URLSearchParams({ from: from.value, to: to.value, granularity: granularity.value });
    loading.hidden = false;
    try {
      const response = await apiFetch("/admin/revenue?" + params, { signal: request.signal });
      if (!response.ok) {
        const message = response.status === 403 ? "Tài khoản hiện tại không có quyền xem doanh thu."
          : "Không tải được thống kê. Vui lòng kiểm tra bộ lọc và thử lại.";
        throw new Error(message);
      }
      const report = await response.json();
      if (request.signal.aborted) return;
      renderRevenue(report);
      results.hidden = false;
    } catch (failure) {
      if (request.signal.aborted) return;
      error.textContent = failure.message || "Không kết nối được máy chủ.";
      error.hidden = false;
    } finally {
      if (activeRequest === request && !request.signal.aborted) loading.hidden = true;
    }
  }

  function applyPreset(preset) {
    selectPreset(preset);
    if (preset === "custom") {
      from.focus();
      return;
    }
    const range = revenuePresetDates(preset);
    from.value = range.from;
    to.value = range.to;
    loadReport();
  }

  get("revenueDashboard").hidden = false;
  get("currentUserLabel").textContent = user.username + " (ADMIN)";
  get("logoutBtn").addEventListener("click", logout);
  for (const button of presets) button.addEventListener("click", () => applyPreset(button.dataset.revenuePreset));
  for (const input of [from, to]) input.addEventListener("change", () => selectPreset("custom"));
  granularity.addEventListener("change", loadReport);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadReport();
  });
  applyPreset("last7");
})();
