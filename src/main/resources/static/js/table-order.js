const qrToken = location.pathname.split("/").pop();
const qrPath = `/api/table-qr/sessions/${encodeURIComponent(qrToken)}`;
const qrMoney = value => Number(value).toLocaleString("vi-VN") + " đ";
const qrEl = id => document.getElementById(id);
const qrProducts = new Map();
const qrCart = new Map();
const qrPendingKey = "bepban-qr-request:" + qrToken;
let qrPending = readPendingQrRequest();
let qrSending = false;
let qrSessionActive = false;

function readPendingQrRequest() {
  try {
    const value = JSON.parse(sessionStorage.getItem(qrPendingKey));
    return value && typeof value.requestKey === "string" && Array.isArray(value.items) ? value : null;
  } catch {
    return null;
  }
}

function rememberQrRequest(request) {
  qrPending = request;
  try {
    if (request) sessionStorage.setItem(qrPendingKey, JSON.stringify(request));
    else sessionStorage.removeItem(qrPendingKey);
  } catch {
    // The same page can still safely retry using its in-memory copy.
  }
}

function newQrRequestKey() {
  // getRandomValues also works on a restaurant's HTTP LAN address.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, x => x.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function qrButton(text, onClick, label) {
  const button = element("button", "btn btn-outline-primary btn-sm", text);
  button.type = "button";
  if (label) button.setAttribute("aria-label", label);
  button.disabled = Boolean(qrPending) || qrSending;
  button.addEventListener("click", onClick);
  return button;
}

function qrImage(product) {
  if (!product.imageUrl) return null;
  try {
    const url = new URL(product.imageUrl, location.origin);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const image = element("img");
    image.src = url.href;
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => image.remove());
    return image;
  } catch {
    return null;
  }
}

function renderQrMenu() {
  const container = qrEl("qrProducts");
  container.replaceChildren();
  const category = qrEl("qrCategory").value;
  for (const product of qrProducts.values()) {
    if (category && String(product.category?.id) !== category) continue;
    const card = element("article", "bb-qr-item");
    const image = qrImage(product);
    if (image) card.append(image);
    const body = element("div", "card-body");
    body.append(element("h3", "h6 mb-0", product.name), element("strong", "", qrMoney(product.price)),
      qrButton("Thêm món", () => changeQrCart(product.id, 1), "Thêm " + product.name));
    card.append(body);
    container.append(card);
  }
  if (!container.children.length) container.append(element("p", "text-muted", "Chưa có món có thể gọi trong danh mục này."));
}

function changeQrCart(productId, delta) {
  if (qrPending || qrSending) return;
  const quantity = Math.min(99, (qrCart.get(productId) ?? 0) + delta);
  if (!qrCart.has(productId) && qrCart.size >= 50) {
    qrEl("qrSubmitNotice").textContent = "Mỗi lượt gọi tối đa 50 món khác nhau.";
    return;
  }
  if (quantity > 0) qrCart.set(productId, quantity);
  else qrCart.delete(productId);
  renderQrCart();
}

function renderQrCart() {
  const container = qrEl("qrCart");
  container.replaceChildren();
  let total = 0;
  for (const [id, quantity] of qrCart) {
    const product = qrProducts.get(id);
    const name = product?.name ?? "Món #" + id;
    total += Number(product?.price ?? 0) * quantity;
    const row = element("div", "bb-qr-cart-row");
    const controls = element("div", "bb-qr-quantity");
    controls.append(qrButton("−", () => changeQrCart(id, -1), "Giảm " + name), element("span", "", quantity),
      qrButton("+", () => changeQrCart(id, 1), "Tăng " + name));
    row.append(element("span", "fw-semibold", name), controls);
    container.append(row);
  }
  if (!qrCart.size) container.append(element("p", "small text-muted", "Chọn món từ thực đơn."));
  qrEl("qrCartTotal").textContent = qrMoney(total);
  const count = Array.from(qrCart.values()).reduce((sum, quantity) => sum + quantity, 0);
  qrEl("qrCartLink").textContent = count ? `Xem giỏ · ${count} phần` : "Xem giỏ gọi món";
  qrEl("qrSend").disabled = !qrSessionActive || qrSending || !qrCart.size;
  qrEl("qrSend").textContent = qrSending ? "Đang gửi…" : qrPending ? "Thử gửi lại" : "Gửi món";
}

async function loadQrPage() {
  const notice = qrEl("qrPageNotice");
  notice.classList.remove("d-none");
  notice.textContent = "Đang kiểm tra phiên gọi món…";
  qrEl("qrRetryLoad").classList.add("d-none");
  try {
    const response = await fetch(qrPath, { cache: "no-store" });
    if (response.status === 404 || response.status === 400) {
      closeQrPage("Mã QR không hợp lệ. Hãy nhờ nhân viên cấp mã mới.");
      return;
    }
    if (!response.ok) throw new Error("Không kiểm tra được phiên gọi món.");
    const session = await response.json();
    qrEl("qrTableTitle").textContent = session.tableName;
    if (session.state !== "ACTIVE") {
      closeQrPage(session.state === "RESERVED" ? "Bàn đang giữ chỗ. Vui lòng liên hệ nhân viên."
        : "Phiên gọi món đã hết hạn hoặc kết thúc. Hãy nhờ nhân viên cấp mã mới.");
      return;
    }
    qrEl("qrSessionExpiry").textContent = "Phiên đến " + new Date(session.expiresAt).toLocaleTimeString("vi-VN", {
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh"
    });
    const products = await fetch("/api/products");
    if (!products.ok) throw new Error("Không tải được thực đơn.");
    const menu = await products.json();
    const select = qrEl("qrCategory");
    const seen = new Set();
    for (const product of menu) {
      if (product.status !== "AVAILABLE" || !(Number(product.price) > 0)) continue;
      qrProducts.set(product.id, product);
      const category = product.category;
      if (category && !seen.has(category.id)) {
        select.add(new Option(category.name, category.id));
        seen.add(category.id);
      }
    }
    if (qrPending) {
      for (const item of qrPending.items) qrCart.set(item.productId, item.quantity);
      qrEl("qrSubmitNotice").textContent = "Có lượt gọi món chưa nhận được phản hồi. Nhập mã bàn để kiểm tra lại.";
    }
    qrSessionActive = true;
    renderQrMenu();
    renderQrCart();
    qrEl("qrLayout").classList.remove("d-none");
    qrEl("qrCartBar").classList.remove("d-none");
    notice.classList.add("d-none");
  } catch {
    notice.textContent = "Không tải được trang gọi món. Hãy kiểm tra kết nối rồi thử lại.";
    qrEl("qrRetryLoad").classList.remove("d-none");
  }
}

function closeQrPage(message) {
  qrSessionActive = false;
  qrEl("qrLayout").classList.add("d-none");
  qrEl("qrCartBar").classList.add("d-none");
  qrEl("qrPageNotice").classList.remove("d-none");
  qrEl("qrPageNotice").textContent = message;
}

async function sendQrCart(event) {
  event.preventDefault();
  if (!qrSessionActive || qrSending || !qrCart.size) return;
  const pin = qrEl("qrPin").value;
  if (!/^[0-9]{6}$/.test(pin)) return;
  if (!qrPending) rememberQrRequest({
    requestKey: newQrRequestKey(),
    items: Array.from(qrCart, ([productId, quantity]) => ({ productId, quantity }))
  });
  qrSending = true;
  renderQrMenu();
  renderQrCart();
  const notice = qrEl("qrSubmitNotice");
  try {
    const response = await fetch(qrPath + "/orders", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...qrPending, pin }) });
    if (response.status === 410 || response.status === 404) {
      closeQrPage("Phiên gọi món đã kết thúc. Hỏi nhân viên nếu cần kiểm tra lượt gọi vừa rồi.");
      return;
    }
    if (response.status >= 500) throw new Error("Không xác nhận được kết quả.");
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 400 || response.status === 409) rememberQrRequest(null);
      notice.textContent = result.detail ?? "Không gửi được món. Hãy kiểm tra mã xác nhận hoặc hỏi nhân viên.";
      return;
    }
    rememberQrRequest(null);
    qrCart.clear();
    notice.textContent = `Đã gửi ${result.addedQuantity} phần cho đơn #${result.orderId}. Tổng đơn ${qrMoney(result.orderTotal)}.`;
  } catch {
    notice.textContent = "Chưa xác nhận được kết quả. Bấm Thử gửi lại để kiểm tra cùng lượt gọi.";
  } finally {
    qrSending = false;
    renderQrMenu();
    renderQrCart();
  }
}

(async function init() {
  qrEl("qrCategory").addEventListener("change", renderQrMenu);
  qrEl("qrSendForm").addEventListener("submit", sendQrCart);
  qrEl("qrRetryLoad").addEventListener("click", loadQrPage);
  await loadQrPage();
})();
