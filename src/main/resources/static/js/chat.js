const urlParams = new URLSearchParams(window.location.search);
const CHAT_ORDER_ID = urlParams.get("orderId");
const ORDER_STATUS = urlParams.get("status"); // Lấy thêm trạng thái đơn

let stompClient = null;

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
  const container = document.getElementById("chatMessages");
  const shouldFollowLatest = container.scrollHeight - container.scrollTop - container.clientHeight <= 56;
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
  if (shouldFollowLatest) {
    requestAnimationFrame(() => container.scrollTo({ top: container.scrollHeight, behavior: "smooth" }));
  }
}

// Lấy lịch sử nhắn tin cũ
async function loadChatHistory() {
  try {
    const response = await apiFetch(`/chat/history?orderId=${CHAT_ORDER_ID}`);
    const messages = await readBody(response);
    
    if (response.ok && Array.isArray(messages)) {
      messages.forEach(msg => appendMessage(msg));
      // Lịch sử ban đầu luôn bắt đầu ở tin mới nhất; tin realtime sau đó chỉ
      // kéo xuống nếu người dùng vẫn đang xem cuối cuộc trò chuyện.
      const container = document.getElementById("chatMessages");
      container.scrollTop = container.scrollHeight;
    }
  } catch (err) {
    console.error("Lỗi tải lịch sử chat:", err);
  }
}

// Kết nối WebSocket (Real-time)
function connectChat() {
  const token = getToken(); 
  const socket = new SockJS("/ws"); 
  stompClient = Stomp.over(socket);
  stompClient.debug = null; 

  const connectHeaders = { Authorization: "Bearer " + token };
  
  stompClient.connect(connectHeaders, () => {
    setStatus("Đã kết nối", "text-bg-success");
    stompClient.subscribe("/topic/order." + CHAT_ORDER_ID, (message) => {
      appendMessage(JSON.parse(message.body));
    });
  }, (error) => {
    setStatus("Mất kết nối", "text-bg-danger");
    console.error("STOMP connect error:", error);
  });
}

function sendMessage() {
  const input = document.getElementById("chatInput");
  const content = input.value.trim();
  if (!content) return;

  if (!stompClient || !stompClient.connected) {
    alert("Chưa kết nối được tới máy chủ chat, vui lòng tải lại trang.");
    return;
  }

  stompClient.send("/app/chat.send", {}, JSON.stringify({ orderId: Number(CHAT_ORDER_ID), content }));
  input.value = "";
}

(async function init() {
  const currentUser = requireAuth([]); 
  if (!currentUser) return;

  document.getElementById("logoutBtn").addEventListener("click", logout);

  if (!CHAT_ORDER_ID) {
    document.getElementById("chatMessages").innerHTML = '<p class="text-danger p-2">Thiếu mã đơn hàng.</p>';
    setStatus("Không có đơn hàng", "text-bg-secondary");
    return;
  }

  document.getElementById("chatOrderId").textContent = CHAT_ORDER_ID;

  const chatInput = document.getElementById("chatInput");
  const chatSendBtn = document.getElementById("chatSendBtn");

  // KHÓA CHAT NẾU ĐƠN HÀNG ĐÃ KẾT THÚC
  if (ORDER_STATUS === 'DELIVERED' || ORDER_STATUS === 'CANCELLED') {
    if (chatInput) {
      chatInput.disabled = true;
      chatInput.placeholder = "Đơn hàng đã hoàn thành. Khung chat đã được khóa.";
    }
    if (chatSendBtn) chatSendBtn.disabled = true;
  } else {
    // Chỉ gán sự kiện gửi tin nhắn khi chưa bị khóa
    if (chatSendBtn) chatSendBtn.addEventListener("click", sendMessage);
    if (chatInput) {
      chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendMessage();
      });
    }
  }

  // Tải lịch sử tin nhắn cũ trước rồi mới bắt đầu kết nối Real-time
  await loadChatHistory();
  connectChat();
})();
