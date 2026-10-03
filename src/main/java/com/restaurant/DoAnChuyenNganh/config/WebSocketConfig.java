package com.restaurant.DoAnChuyenNganh.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Autowired
    private StompAuthChannelInterceptor stompAuthChannelInterceptor; // viết ở Bước 2

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Client (SockJS) sẽ connect vào: ws://host:port/ws
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*") // cùng origin (Thymeleaf) nên an toàn; siết domain cụ thể khi deploy
                .withSockJS(); // fallback cho trình duyệt/mạng chặn WebSocket thuần
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Client SUBSCRIBE vào địa chỉ bắt đầu bằng "/topic" (broadcast) hoặc
        // "/queue" (dành cho convertAndSendToUser nếu sau này bổ sung account_id vào orders)
        registry.enableSimpleBroker("/topic", "/queue");

        // Client SEND tin nhắn LÊN server qua địa chỉ bắt đầu bằng "/app"
        // -> khớp @MessageMapping("/chat.send") ở ChatController
        registry.setApplicationDestinationPrefixes("/app");

        // Bắt buộc phải có để convertAndSendToUser() hoạt động đúng (dùng cho tương lai)
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // Gắn Interceptor - chạy TRƯỚC mọi frame STOMP đi vào server
        registration.interceptors(stompAuthChannelInterceptor);
    }
}