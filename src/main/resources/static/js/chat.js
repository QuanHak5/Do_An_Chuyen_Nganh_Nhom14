const urlParams = new URLSearchParams(window.location.search);
const CHAT_ORDER_ID = urlParams.get("orderId");

let stompClient = null;
const displayedMessages = new Set();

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
  } catch (err) {
    return "";
  }
}

function setStatus(text, badgeClass) {
  const el = document.getElementById("chatStatus");
  if(el) {
    el.textContent = text;
    el.className = "badge " + badgeClass;
  }
}

// Render tin nhắn
function appendMessage(chatMessage) {
  if (displayedMessages.has(chatMessage.id)) return;
  displayedMessages.add(chatMessage.id);
  const container = document.getElementById("chatMessages");
  const myUsername = getCurrentUser()?.username; 
  const isMine = chatMessage.senderUsername === myUsername;

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble " + (isMine ? "chat-bubble--mine" : "chat-bubble--theirs");
  bubble.innerHTML = `
    <div class="chat-bubble-sender">
      ${escapeHtml(chatMessage.senderUsername)} (${escapeHtml(chatMessage.senderRole)})
      <span class="chat-bubble-time">${formatTime(chatMessage.sentAt)}</span>
    </div>
    <div class="chat-bubble-content">${escapeHtml(chatMessage.content)}</div>
  `;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight; 
}

// Lấy lịch sử nhắn tin cũ
async function loadChatHistory() {
  try {
    const response = await apiFetch(`/chat/history?orderId=${CHAT_ORDER_ID}`);
    const messages = await readBody(response);
    
    if (response.ok && Array.isArray(messages)) {
      messages.forEach(msg => appendMessage(msg));
    }
  } catch (err) {
    console.error("Lỗi tải lịch sử chat:", err);
  }
}

// Kết nối WebSocket (Real-time)
function connectChat() {
  connectRealtime(client => {
    stompClient = client;
    setStatus("Đã kết nối", "text-bg-success");
    client.subscribe("/topic/order." + CHAT_ORDER_ID, message => {
      try { appendMessage(JSON.parse(message.body)); }
      catch (error) { console.error("Không đọc được tin nhắn:", error.message); }
    });
    client.subscribe("/topic/orders", message => {
      if (message.body === "REFRESH") refreshChatContext();
    });
    loadChatHistory();
    refreshChatContext();
  }, () => {
    stompClient = null;
    setStatus("Gián đoạn kết nối", "text-bg-danger");
  });
}

async function refreshChatContext() {
  const input = document.getElementById("chatInput");
  const button = document.getElementById("chatSendBtn");
  try {
    const response = await apiFetch(`/chat/context?orderId=${CHAT_ORDER_ID}`);
    if (!response.ok) throw new Error("Bạn không có quyền truy cập cuộc trò chuyện này.");
    const context = await readBody(response);
    if (typeof context?.writable !== "boolean") throw new Error("Không đọc được trạng thái cuộc trò chuyện.");
    input.disabled = button.disabled = !context.writable;
    input.placeholder = context.writable ? "Nhập tin nhắn…" : "Đơn đã kết thúc. Bạn có thể xem lịch sử trò chuyện.";
    return true;
  } catch (error) {
    input.disabled = button.disabled = true;
    setStatus("Không thể tải trạng thái", "text-bg-danger");
    return false;
  }
}

function sendMessage() {
  const input = document.getElementById("chatInput");
  const content = input.value.trim();
  if (input.disabled || !content) return;

  if (!stompClient || !stompClient.connected) {
    alert("Chưa kết nối được tới máy chủ chat, vui lòng tải lại trang.");
    return;
  }

  stompClient.send("/app/chat.send", {}, JSON.stringify({ orderId: Number(CHAT_ORDER_ID), content }));
  input.value = "";
}

function setChatBackLink(role) {
  const link = document.getElementById("chatBackLink");
  if (role === "CUSTOMER") {
    link.href = "/customer-orders";
    link.textContent = "← Đơn của tôi";
  } else if (role === "DRIVER") {
    link.href = "/driver";
    link.textContent = "← Đơn giao hàng";
  }
}

(async function init() {
  const currentUser = requireAuth([]); 
  if (!currentUser) return;

  setChatBackLink(currentUser.role);
  document.getElementById("logoutBtn").addEventListener("click", logout);

  if (!CHAT_ORDER_ID || !/^[1-9][0-9]{0,8}$/.test(CHAT_ORDER_ID)) {
    document.getElementById("chatMessages").innerHTML = '<p class="text-danger p-2">Thiếu mã đơn hàng.</p>';
    setStatus("Không có đơn hàng", "text-bg-secondary");
    return;
  }

  document.getElementById("chatOrderId").textContent = CHAT_ORDER_ID;

  const chatInput = document.getElementById("chatInput");
  const chatSendBtn = document.getElementById("chatSendBtn");

  if (!await refreshChatContext()) return;
  chatSendBtn.addEventListener("click", sendMessage);
  chatInput.addEventListener("keydown", event => { if (event.key === "Enter") sendMessage(); });

  // Tải lịch sử tin nhắn cũ trước rồi mới bắt đầu kết nối Real-time
  await loadChatHistory();
  connectChat();
})();
