package com.restaurant.DoAnChuyenNganh.config;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.service.OrderAccessService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/** Authenticate CONNECT and authorize subscription/send destinations per session. */
@Component
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private AccountRepository accountRepository;
    @Autowired private OrderAccessService access;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {

            // getFirstNativeHeader đọc header NẰM TRONG frame STOMP (native headers),
            // khác với header HTTP thông thường của request handshake ban đầu.
            String authHeader = accessor.getFirstNativeHeader("Authorization");

            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                throw new MessagingException("Thiếu Bearer Token trong frame CONNECT - từ chối kết nối WebSocket.");
            }

            String token = authHeader.substring(7);

            if (!jwtUtil.validateToken(token)) {
                throw new MessagingException("JWT không hợp lệ hoặc đã hết hạn - từ chối kết nối WebSocket.");
            }

            String username = jwtUtil.extractUsername(token);
            Account account = accountRepository.findByUsername(username);

            if (account == null) {
                throw new MessagingException("Không tìm thấy tài khoản tương ứng với Token.");
            }

            List<SimpleGrantedAuthority> authorities = new ArrayList<>();
            authorities.add(new SimpleGrantedAuthority(account.getRole().name()));

            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(username, null, authorities);

            // (1) Gắn Principal cho CHÍNH phiên STOMP này
            accessor.setUser(authentication);

        }

        if (accessor != null && (StompCommand.SUBSCRIBE.equals(accessor.getCommand()) || StompCommand.SEND.equals(accessor.getCommand()))) {
            if (accessor.getUser() == null) throw new MessagingException("Chưa xác thực WebSocket.");
            access.requireAccount(accessor.getUser().getName());
            String destination = accessor.getDestination();
            if (StompCommand.SEND.equals(accessor.getCommand())) {
                if (!"/app/chat.send".equals(destination)) throw new MessagingException("Không được gửi tới địa chỉ này.");
            } else if (!"/topic/orders".equals(destination)) {
                if (destination == null || !destination.matches("/topic/order\\.[1-9][0-9]{0,8}"))
                    throw new MessagingException("Phòng chat không hợp lệ.");
                access.requireAccess(Integer.valueOf(destination.substring("/topic/order.".length())), accessor.getUser().getName());
            }
        }

        return message;
    }
}
