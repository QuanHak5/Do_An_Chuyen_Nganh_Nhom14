package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.OrderChat;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderChatRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@RestController 
public class ChatController {

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private OrderChatRepository orderChatRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private OrderRepository orderRepository; // Đã thêm repo quản lý đơn hàng

    @MessageMapping("/chat.send")
    public void handleChatMessage(@Payload ChatMessageRequest request, Principal principal) {
        if (principal == null) return; 

        String senderUsername = principal.getName();
        Account sender = accountRepository.findByUsername(senderUsername);
        if (sender == null) return;

        OrderChat chatEntity = new OrderChat();
        chatEntity.setOrderId(request.getOrderId());
        chatEntity.setSenderUsername(senderUsername);
        chatEntity.setSenderRole(sender.getRole().name());
        chatEntity.setContent(request.getContent());
        chatEntity.setSentAt(LocalDateTime.now());
        orderChatRepository.save(chatEntity);

        ChatMessageResponse payload = new ChatMessageResponse(
                chatEntity.getId(), chatEntity.getOrderId(), chatEntity.getSenderUsername(),
                chatEntity.getSenderRole(), chatEntity.getContent(), chatEntity.getSentAt()
        );
        messagingTemplate.convertAndSend("/topic/order." + request.getOrderId(), payload);
    }

    // --- API MỚI: Trả về lịch sử chat của một đơn hàng ---
    @GetMapping("/api/chat/history")
    public ResponseEntity<?> getChatHistory(@RequestParam Integer orderId, Principal principal) {
        // FIX BUG 2: Kiểm tra xác thực (Tránh truy cập trái phép)
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Chưa đăng nhập");
        }
        
        String username = principal.getName();
        Account currentUser = accountRepository.findByUsername(username);

        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng"));
        
        // FIX BUG 2: Ngăn chặn IDOR đối với role CUSTOMER
        if (currentUser.getRole() == com.restaurant.DoAnChuyenNganh.entity.enums.Role.CUSTOMER) {
            if (order.getCustomer() == null || !order.getCustomer().getUsername().equals(username)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                                     .body("Bạn không có quyền xem tin nhắn của đơn hàng này!");
            }
        }

        List<OrderChat> history = orderChatRepository.findByOrderIdOrderBySentAtAsc(orderId);
        
        List<ChatMessageResponse> response = history.stream().map(chat -> 
            new ChatMessageResponse(chat.getId(), chat.getOrderId(), chat.getSenderUsername(),
                                    chat.getSenderRole(), chat.getContent(), chat.getSentAt())
        ).collect(Collectors.toList());
        
        return ResponseEntity.ok(response);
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