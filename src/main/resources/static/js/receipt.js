const receiptMoney = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const receiptDate = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: RESTAURANT_TIME_ZONE });

function renderReceipt(receipt) {
  const vn = value => receiptMoney.format(value) + " đ";
  const when = value => value ? receiptDate.format(parseRestaurantTime(value)) : "Chưa ghi nhận";
  function addPair(name, label, value) {
    if (!value) return;
    const row = document.createElement("div");
    const title = document.createElement("dt");
    const data = document.createElement("dd");
    title.textContent = label;
    data.textContent = value;
    row.append(title, data);
    document.getElementById(name).append(row);
  }
  const meta = [
    ["Đơn hàng", "#" + receipt.orderId], ["Loại đơn", receipt.orderType],
    ["Bàn", receipt.tableName], ["Khách hàng", receipt.customerName],
    ["Giờ đặt", when(receipt.orderedAt)], ["Giờ thanh toán", when(receipt.paidAt)],
    ["Phương thức", receipt.paymentMethod], ["Trạng thái", "Đã thanh toán"]
  ];
  meta.forEach(([label, value]) => addPair("receiptMeta", label, value));
  document.getElementById("receiptNumber").textContent = receipt.receiptNumber;
  const body = document.getElementById("receiptItems");
  for (const item of receipt.items) {
    const row = document.createElement("tr");
    for (const value of [item.name, item.quantity, vn(item.unitPrice), vn(item.total)]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  }
  addPair("receiptTotals", "Tổng trước giảm", vn(receipt.subtotal));
  if (receipt.voucherCode || receipt.discount > 0) {
    addPair("receiptTotals", receipt.voucherCode ? "Giảm giá (" + receipt.voucherCode + ")" : "Giảm giá", "−" + vn(receipt.discount));
  }
  addPair("receiptTotals", "Tổng thực thanh toán", vn(receipt.total));
}

(async function initReceipt() {
  if (!requireAuth(["ADMIN", "STAFF", "CUSTOMER"])) return;
  const orderId = Number(location.pathname.split("/").pop());
  const message = document.getElementById("receiptMessage");
  const paper = document.getElementById("receiptPaper");
  const print = document.getElementById("receiptPrint");
  const download = document.getElementById("receiptDownload");
  paper.addEventListener("change", () => { document.body.dataset.paper = paper.value; });
  print.addEventListener("click", () => window.print());
  download.addEventListener("click", () => downloadOrderReceipt(orderId, download));
  try {
    const response = await apiFetch(`/orders/${orderId}/receipt`);
    if (!response.ok) {
      if (response.status === 403) throw new Error("Bạn không có quyền xem phiếu này.");
      if (response.status === 409) throw new Error("Đơn hàng chưa có phiếu xác nhận thanh toán.");
      throw new Error("Không tìm thấy hoặc không tải được phiếu thanh toán.");
    }
    renderReceipt(await response.json());
    document.getElementById("receiptSheet").hidden = false;
    message.hidden = true;
    print.disabled = false;
    download.disabled = false;
    if (new URLSearchParams(location.search).get("mode") === "print") paper.focus();
  } catch (error) {
    message.textContent = error.message;
  }
})();
