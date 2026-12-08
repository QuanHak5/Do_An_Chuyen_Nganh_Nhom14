const posQrEl = id => document.getElementById(id);
let posQrTableId = null;
let posQrSession = null;
let posQrImageUrl = null;
let posQrBusy = false;
let posQrView = 0;
const posQrPins = new Map();

function posQrMessage(text) {
  posQrEl("tableQrStatus").textContent = text;
}

function showPosQr(id, show) {
  posQrEl(id).classList.toggle("d-none", !show);
}

function clearPosQrImage() {
  if (posQrImageUrl) URL.revokeObjectURL(posQrImageUrl);
  posQrImageUrl = null;
  posQrEl("tableQrImage").removeAttribute("src");
  showPosQr("tableQrPrintBlock", false);
  showPosQr("tableQrPrint", false);
}

async function readPosQr(response) {
  const body = await readBody(response);
  if (!response.ok) throw new Error(body?.detail ?? "Không tải được phiên QR.");
  return body;
}

async function openTableQr(tableId) {
  const view = ++posQrView;
  posQrTableId = tableId;
  posQrSession = null;
  clearPosQrImage();
  showPosQr("tableQrPin", false);
  showPosQr("tableQrActivate", false);
  showPosQr("tableQrClose", false);
  showPosQr("tableQrOriginGroup", false);
  posQrMessage("Đang kiểm tra phiên…");
  const origin = posQrEl("tableQrOrigin");
  if (!origin.value) origin.value = location.origin;
  bootstrap.Modal.getOrCreateInstance(posQrEl("tableQrModal")).show();
  try {
    const session = await readPosQr(await apiFetch(`/table-qr/tables/${tableId}`));
    if (view === posQrView) await renderPosQrSession(session);
  } catch (error) {
    if (view === posQrView) posQrMessage(error.message);
  }
}

async function renderPosQrSession(session) {
  posQrSession = session;
  clearPosQrImage();
  const active = session.state === "ACTIVE";
  showPosQr("tableQrActivate", !active && session.state !== "RESERVED");
  showPosQr("tableQrClose", active);
  showPosQr("tableQrOriginGroup", active);
  showPosQr("tableQrPin", active);
  if (active) {
    if (session.pin) posQrPins.set(session.token, session.pin);
    const pin = posQrPins.get(session.token);
    const ends = new Date(session.expiresAt).toLocaleTimeString("vi-VN", {
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh"
    });
    posQrMessage(`${session.tableName} · Hoạt động đến ${ends}`);
    posQrEl("tableQrPin").textContent = pin
      ? "Mã xác nhận đưa cho khách: " + pin
      : "Mã xác nhận được hiển thị lúc kích hoạt. Nếu quên mã, thu hồi phiên rồi tạo mã mới.";
    posQrEl("tableQrPrintName").textContent = session.tableName;
    await loadPosQrImage();
  } else {
    const state = session.state === "RESERVED" ? "Cần check-in khách trước khi kích hoạt."
      : session.state === "EXPIRED" ? "Phiên đã hết hạn. Có thể kích hoạt phiên mới."
      : "Bàn chưa có phiên QR hoạt động.";
    posQrMessage(`${session.tableName} · ${state}`);
  }
}

async function loadPosQrImage() {
  if (!posQrSession?.token) return;
  const view = posQrView;
  const origin = posQrEl("tableQrOrigin").value.trim();
  const hint = posQrEl("tableQrOriginHelp");
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(origin)) {
    hint.textContent = "Điện thoại cần địa chỉ LAN hoặc tên miền của website. Localhost chỉ dùng được trên máy đang chạy web.";
  } else {
    hint.textContent = "Khách cần truy cập được địa chỉ này từ điện thoại.";
  }
  try {
    const response = await apiFetch(`/table-qr/tables/${posQrTableId}/image?origin=${encodeURIComponent(origin)}`);
    if (!response.ok) {
      const body = await readBody(response);
      throw new Error(body?.detail ?? "Không tạo được mã QR.");
    }
    const image = await response.blob();
    if (view !== posQrView || origin !== posQrEl("tableQrOrigin").value.trim()) return;
    clearPosQrImage();
    posQrImageUrl = URL.createObjectURL(image);
    posQrEl("tableQrImage").src = posQrImageUrl;
    showPosQr("tableQrPrintBlock", true);
    showPosQr("tableQrPrint", true);
  } catch (error) {
    if (view === posQrView) {
      clearPosQrImage();
      hint.textContent = error.message;
    }
  }
}

async function changePosQrSession(button, action) {
  if (posQrBusy) return;
  const view = posQrView;
  posQrBusy = true;
  button.disabled = true;
  try {
    const session = await action();
    if (view === posQrView) await renderPosQrSession(session);
  } catch (error) {
    if (view === posQrView) posQrMessage(error.message);
  } finally {
    posQrBusy = false;
    button.disabled = false;
  }
}

posQrEl("tableQrActivate").addEventListener("click", event =>
  changePosQrSession(event.currentTarget, async () => readPosQr(
    await apiFetch(`/table-qr/tables/${posQrTableId}/sessions`, { method: "POST" }))));
posQrEl("tableQrClose").addEventListener("click", event => changePosQrSession(event.currentTarget, async () => {
  const session = posQrSession;
  await readPosQr(await apiFetch(`/table-qr/tables/${posQrTableId}/sessions/${session.token}`, { method: "DELETE" }));
  posQrPins.delete(session.token);
  return { tableName: session.tableName, state: "CLOSED" };
}));
posQrEl("tableQrImageForm").addEventListener("submit", event => {
  event.preventDefault();
  loadPosQrImage();
});
posQrEl("tableQrPrint").addEventListener("click", () => {
  document.body.classList.add("bb-print-qr");
  window.print();
});
window.addEventListener("afterprint", () => document.body.classList.remove("bb-print-qr"));
posQrEl("tableQrModal").addEventListener("hidden.bs.modal", () => {
  posQrView++;
  posQrSession = null;
  posQrEl("tableQrPin").textContent = "";
  clearPosQrImage();
});
