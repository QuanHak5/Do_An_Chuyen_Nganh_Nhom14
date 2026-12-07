const urlParams = new URLSearchParams(window.location.search);
const CHAT_ORDER_ID = urlParams.get("orderId");
let ORDER_STATUS = urlParams.get("status");

let stompClient = null;
let isChatLocked = false;

const ROLE_LABELS = {
  ADMIN: "Quản trị",
  STAFF: "Nhà hàng",
  DRIVER: "Tài xế",
  CUSTOMER: "Khách hàng",
};

const STATUS_LABELS = {
  PENDING: "Mới đặt",
  COOKING: "Đang nấu",
  SERVED: "Đã lên món",
  PAID: "Đã thanh toán",
  DELIVERING: "Đang giao",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã hủy",
};

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatTime(isoString) {
  if (!isoString) return "";
  try {
    return new Date(isoString).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function setStatus(text, badgeClass, online = false) {
  const el = document.getElementById("chatStatus");
  if (el) {
    el.textContent = text;
    el.className = "badge rounded-pill " + badgeClass;
  }
  const dot = document.getElementById("chatLiveDot");
  if (dot) {
    dot.classList.toggle("is-online", online);
  }
}

function removeEmptyState() {
  const empty = document.getElementById("chatEmptyState");
  if (empty) empty.remove();
}

function showEmptyState(text) {
  const container = document.getElementById("chatMessages");
  if (!container) return;
  container.innerHTML = `
    <div class="chat-empty-state" id="chatEmptyState">
      <i class="bi bi-chat-square-text fs-2 mb-2 text-muted"></i>
      <div>${escapeHtml(text)}</div>
    </div>`;
}

function appendMessage(chatMessage) {
  const container = document.getElementById("chatMessages");
  if (!container) return;
  removeEmptyState();

  const myUsername = getCurrentUser()?.username;
  const isMine = chatMessage.senderUsername === myUsername;
  const roleName = ROLE_LABELS[chatMessage.senderRole] || chatMessage.senderRole || "";
  const roleClass = `role-${String(chatMessage.senderRole || "default").toLowerCase()}`;

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble " + (isMine ? "chat-bubble--mine" : "chat-bubble--theirs");
  bubble.innerHTML = `
    <div class="chat-bubble-meta">
      <span class="chat-bubble-author">${escapeHtml(chatMessage.senderUsername)}</span>
      <span class="chat-bubble-role ${roleClass}">${escapeHtml(roleName)}</span>
      <span class="chat-bubble-time">${formatTime(chatMessage.sentAt)}</span>
    </div>
    <div class="chat-bubble-content">${escapeHtml(chatMessage.content)}</div>
  `;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

async function loadChatHistory() {
  try {
    const response = await apiFetch(`/chat/history?orderId=${CHAT_ORDER_ID}`);
    const messages = await readBody(response);

    if (response.ok && Array.isArray(messages)) {
      if (messages.length === 0) {
        showEmptyState("Chưa có tin nhắn nào. Hãy gửi lời nhắn đầu tiên để trao đổi về đơn hàng.");
      } else {
        messages.forEach((msg) => appendMessage(msg));
      }
    }
  } catch (err) {
    console.error("Lỗi tải lịch sử chat:", err);
  }
}

async function loadOrderMetadata(currentUser) {
  const statusEl = document.getElementById("chatOrderStatusText");
  const totalEl = document.getElementById("chatOrderTotalText");
  const addrWrap = document.getElementById("chatOrderAddressWrap");
  const addrEl = document.getElementById("chatOrderAddressText");

  if (ORDER_STATUS && statusEl) {
    statusEl.textContent = STATUS_LABELS[ORDER_STATUS] || ORDER_STATUS;
  }

  try {
    const endpoint = currentUser.role === "CUSTOMER" ? "/orders/customer" : "/orders";
    const res = await apiFetch(endpoint);
    if (!res.ok) return;
    const orders = await readBody(res);
    if (!Array.isArray(orders)) return;

    const order = orders.find((o) => String(o.id) === String(CHAT_ORDER_ID));
    if (!order) return;

    ORDER_STATUS = order.status;
    if (statusEl) statusEl.textContent = STATUS_LABELS[order.status] || order.status;
    if (totalEl) totalEl.textContent = formatMoney(order.totalPrice);

    const rawAddr =
      order.orderType === "DELIVERY"
        ? (order.deliveryAddress || "").replace(/\s*\[GPS:\s*-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?\]/gi, "").trim()
        : order.diningTable?.name
        ? `Bàn ${order.diningTable.name}`
        : "";

    if (rawAddr && addrWrap && addrEl) {
      addrEl.textContent = rawAddr;
      addrWrap.classList.remove("d-none");
    }

    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      lockChatUI();
    }
  } catch {
    // Bỏ qua nếu không lấy được chi tiết đơn, khung chat vẫn hoạt động bình thường
  }
}

function lockChatUI() {
  if (isChatLocked) return;
  isChatLocked = true;
  const chatInput = document.getElementById("chatInput");
  const chatSendBtn = document.getElementById("chatSendBtn");
  const quickReplies = document.getElementById("chatQuickReplies");
  const subHeader = document.getElementById("chatSubHeader");

  if (chatInput) {
    chatInput.disabled = true;
    chatInput.placeholder = "Đơn hàng đã kết thúc. Khung chat chỉ dùng để xem lại.";
  }
  if (chatSendBtn) chatSendBtn.disabled = true;
  if (quickReplies) quickReplies.classList.add("d-none");
  if (subHeader) subHeader.textContent = "Hội thoại đã khóa (đơn đã hoàn tất hoặc hủy)";
}

function setupRoleNavigation(role) {
  const backLink = document.getElementById("chatBackLink");
  const backText = document.getElementById("chatBackText");
  if (!backLink || !backText) return;

  if (role === "CUSTOMER") {
    backLink.href = "/customer-orders";
    backText.textContent = "Đơn của tôi";
  } else if (role === "DRIVER") {
    backLink.href = "/driver";
    backText.textContent = "Đơn giao hàng";
  } else {
    backLink.href = "/pos";
    backText.textContent = "Màn hình POS";
  }
}

function renderQuickReplies(role) {
  const box = document.getElementById("chatQuickReplies");
  if (!box || isChatLocked) return;

  const suggestions =
    role === "CUSTOMER"
      ? ["Kiểm tra giúp mình tiến độ đơn nhé", "Gọi cho mình khi tới cổng", "Cho mình xin thêm đũa muỗng"]
      : role === "DRIVER"
      ? ["Mình đang trên đường giao tới", "Mình đã tới cổng, bạn ra nhận giúp nhé"]
      : ["Nhà hàng đã nhận đơn và đang chuẩn bị", "Đơn đã giao cho tài xế"];

  box.innerHTML = suggestions
    .map((text) => `<button type="button" class="chat-quick-chip">${escapeHtml(text)}</button>`)
    .join("");

  box.querySelectorAll(".chat-quick-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isChatLocked) return;
      const input = document.getElementById("chatInput");
      if (input) {
        input.value = btn.textContent;
        input.focus();
      }
    });
  });
}

function connectChat() {
  const token = getToken();
  const socket = new SockJS("/ws");
  stompClient = Stomp.over(socket);
  stompClient.debug = null;

  stompClient.connect(
    { Authorization: "Bearer " + token },
    () => {
      setStatus("Đang trực tuyến", "text-bg-success", true);
      stompClient.subscribe("/topic/order." + CHAT_ORDER_ID, (message) => {
        appendMessage(JSON.parse(message.body));
      });
    },
    (error) => {
      setStatus("Mất kết nối", "text-bg-danger", false);
      console.error("STOMP connect error:", error);
    }
  );
}

function sendMessage() {
  if (isChatLocked) return;
  const input = document.getElementById("chatInput");
  const content = input.value.trim();
  if (!content) return;

  if (!stompClient || !stompClient.connected) {
    alert("Chưa kết nối được tới máy chủ chat, vui lòng tải lại trang.");
    return;
  }

  stompClient.send("/app/chat.send", {}, JSON.stringify({ orderId: Number(CHAT_ORDER_ID), content }));
  input.value = "";
  input.focus();
}

(async function init() {
  const currentUser = requireAuth([]);
  if (!currentUser) return;

  document.getElementById("logoutBtn").addEventListener("click", logout);
  setupRoleNavigation(currentUser.role);

  const userChip = document.getElementById("chatCurrentUserChip");
  if (userChip) {
    userChip.innerHTML = `<i class="bi bi-person-circle me-1"></i>${escapeHtml(currentUser.username)} · ${ROLE_LABELS[currentUser.role] || currentUser.role}`;
  }

  if (!CHAT_ORDER_ID) {
    showEmptyState("Thiếu mã đơn hàng trên đường dẫn (?orderId=...).");
    setStatus("Chưa chọn đơn", "text-bg-secondary", false);
    lockChatUI();
    return;
  }

  document.getElementById("chatOrderId").textContent = CHAT_ORDER_ID;
  const headerOrderId = document.getElementById("chatHeaderOrderId");
  if (headerOrderId) headerOrderId.textContent = CHAT_ORDER_ID;

  if (ORDER_STATUS === "DELIVERED" || ORDER_STATUS === "CANCELLED") {
    lockChatUI();
  } else {
    renderQuickReplies(currentUser.role);
    document.getElementById("chatSendBtn")?.addEventListener("click", sendMessage);
    document.getElementById("chatInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") sendMessage();
    });
  }

  await Promise.all([loadChatHistory(), loadOrderMetadata(currentUser)]);
  connectChat();
})();
