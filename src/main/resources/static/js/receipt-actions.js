function receiptActions(order) {
  if (!order?.paid || !Number.isSafeInteger(order.id) || Number(order.totalPrice) <= 0
      || order.status === "CANCELLED" || order.orderType === "RESERVATION") return "";
  const preview = `/receipt/${order.id}`;
  return `<a class="btn btn-sm btn-outline-primary" href="${preview}" target="_blank" rel="noopener">Xem hóa đơn</a>
    <a class="btn btn-sm btn-outline-secondary" href="${preview}?mode=print" target="_blank" rel="noopener">In hóa đơn</a>
    <button type="button" class="btn btn-sm btn-outline-primary" onclick="downloadOrderReceipt(${order.id}, this)">Tải PDF</button>`;
}

async function downloadOrderReceipt(orderId, button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    const response = await apiFetch(`/orders/${orderId}/receipt/pdf`);
    if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/pdf")) {
      throw new Error("Không tải được PDF. Hãy kiểm tra trạng thái thanh toán và quyền truy cập.");
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `BepVaBan_HoaDon_${orderId}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}
