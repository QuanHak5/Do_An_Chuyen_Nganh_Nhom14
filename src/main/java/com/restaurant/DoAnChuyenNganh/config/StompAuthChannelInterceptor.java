package com.restaurant.DoAnChuyenNganh.config;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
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
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Xác thực JWT ngay tại frame STOMP "CONNECT".
 *
 * CƠ CHẾ HOẠT ĐỘNG:
 * 1. preSend() được gọi cho MỌI frame đi vào server (CONNECT, SUBSCRIBE, SEND...).
 *    Ta chỉ xử lý xác thực khi accessor.getCommand() == CONNECT.
 * 2. Đọc header "Authorization" nằm NGAY TRONG frame CONNECT (client gửi qua
 *    connectHeaders của stomp.js - xem phần Frontend ở tin nhắn sau).
 * 3. Validate bằng JwtUtil đã có sẵn - TÁI SỬ DỤNG y hệt logic
 *    JwtAuthenticationFilter đang dùng cho REST API (tra Account theo username
 *    để lấy Role, không hardcode gì thêm).
 * 4. accessor.setUser(authentication) - ĐÂY LÀ DÒNG QUAN TRỌNG NHẤT: Spring lưu
 *    Principal này cho CẢ PHIÊN WebSocket (session-scoped), không chỉ riêng
 *    frame CONNECT. Mọi frame SEND/SUBSCRIBE sau đó trong cùng session sẽ tự
 *    có sẵn Principal (lấy được qua tham số `Principal principal` ở
 *    @MessageMapping) mà KHÔNG cần gửi lại Authorization mỗi lần.
 * 5. Thiếu/sai token -> ném MessagingException -> Spring tự trả ERROR frame
 *    về client và đóng kết nối, client không kết nối được vào server.
 */
@Component
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private AccountRepository accountRepository;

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

            // (2) Gắn thêm vào SecurityContextHolder cho luồng xử lý hiện tại -
            //     không bắt buộc để chat chạy được, chỉ để nhất quán với cách
            //     JwtAuthenticationFilter đang làm cho REST API.
            SecurityContextHolder.getContext().setAuthentication(authentication);
        }

        return message;
    }
}