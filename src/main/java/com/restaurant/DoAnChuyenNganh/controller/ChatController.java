package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.OrderChat;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderChatRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.time.LocalDateTime;

@Controller
public class ChatController {

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private OrderChatRepository orderChatRepository;

    @Autowired
    private AccountRepository accountRepository;

    /**
     * Client gửi lên địa chỉ "/app/chat.send" (khớp applicationDestinationPrefixes
     * ở WebSocketConfig). Tham số Principal do Spring TỰ ĐỘNG bơm vào, lấy từ
     * accessor.setUser(...) mà StompAuthChannelInterceptor đã gắn lúc CONNECT -
     * không cần và không nên nhận senderUsername/senderRole từ payload client
     * gửi lên, vì client có thể tự sửa để giả mạo là người khác.
     */
    @MessageMapping("/chat.send")
    public void handleChatMessage(@Payload ChatMessageRequest request, Principal principal) {
        if (principal == null) return; // phòng thủ - lý thuyết không xảy ra vì CONNECT đã chặn ở Bước 2

        String senderUsername = principal.getName();
        Account sender = accountRepository.findByUsername(senderUsername);
        if (sender == null) return;

        // 1. LƯU DATABASE TRƯỚC KHI GỬI - không mất tin nhắn nếu client disconnect
        //    ngay sau khi gửi, và dùng để load lại lịch sử chat sau này.
        OrderChat chatEntity = new OrderChat();
        chatEntity.setOrderId(request.getOrderId());
        chatEntity.setSenderUsername(senderUsername);
        chatEntity.setSenderRole(sender.getRole().name());
        chatEntity.setContent(request.getContent());
        chatEntity.setSentAt(LocalDateTime.now());
        orderChatRepository.save(chatEntity);

        // 2. ĐỊNH TUYẾN: broadcast vào "phòng chat" riêng của đơn hàng này.
        //    Mọi client (khách của đơn đó + Admin/Staff) đang subscribe đúng
        //    "/topic/order.{orderId}" sẽ nhận tin nhắn theo thời gian thực.
        ChatMessageResponse payload = new ChatMessageResponse(
                chatEntity.getId(), chatEntity.getOrderId(), chatEntity.getSenderUsername(),
                chatEntity.getSenderRole(), chatEntity.getContent(), chatEntity.getSentAt()
        );
        messagingTemplate.convertAndSend("/topic/order." + request.getOrderId(), payload);
    }

    // ==== DTO nội bộ ====

    public static class ChatMessageRequest {
        private Integer orderId;
        private String content;
        public Integer getOrderId() { return orderId; }
        public void setOrderId(Integer orderId) { this.orderId = orderId; }
        public String getContent() { return content; }
        public void setContent(String content) { this.content = content; }
    }

    public static class ChatMessageResponse {
        private Integer id;
        private Integer orderId;
        private String senderUsername;
        private String senderRole;
        private String content;
        private LocalDateTime sentAt;

        public ChatMessageResponse(Integer id, Integer orderId, String senderUsername,
                                    String senderRole, String content, LocalDateTime sentAt) {
            this.id = id; this.orderId = orderId; this.senderUsername = senderUsername;
            this.senderRole = senderRole; this.content = content; this.sentAt = sentAt;
        }
        public Integer getId() { return id; }
        public Integer getOrderId() { return orderId; }
        public String getSenderUsername() { return senderUsername; }
        public String getSenderRole() { return senderRole; }
        public String getContent() { return content; }
        public LocalDateTime getSentAt() { return sentAt; }
    }
}