package com.restaurant.DoAnChuyenNganh.config;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.security.Key;
import java.util.Date;

@Component
public class JwtUtil {

    // SỬA: trước đây dùng Keys.secretKeyFor(...) sinh khóa NGẪU NHIÊN mỗi lần
    // server khởi động => mọi token cũ tự động bị vô hiệu hóa khi restart,
    // và nếu chạy nhiều instance thì các instance ký bằng key khác nhau.
    // Giờ đọc 1 khóa CỐ ĐỊNH từ application.properties (key: jwt.secret).
    //
    // Bạn cần tự thêm dòng sau vào application.properties (không đụng phần khác):
    //   jwt.secret=<chuỗi base64 ít nhất 32 byte>
    // Tạo nhanh 1 secret hợp lệ bằng lệnh (Linux/Mac):
    //   openssl rand -base64 32
    private final Key secretKey;

    private static final long EXPIRATION_TIME = 86_400_000L; // 24 giờ (ms)

    public JwtUtil(@Value("${jwt.secret}") String secret) {
        this.secretKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
    }

    public String generateToken(String username, String role) {
        return Jwts.builder()
                .setSubject(username)
                .claim("role", role) // Nhét thêm quyền hạn vào Token
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + EXPIRATION_TIME))
                .signWith(secretKey)
                .compact();
    }

    // Lấy tên đăng nhập từ chuỗi Token
    public String extractUsername(String token) {
        return Jwts.parserBuilder().setSigningKey(secretKey).build()
                .parseClaimsJws(token).getBody().getSubject();
    }

    // Kiểm tra xem Token có hợp lệ và còn hạn không
    public boolean validateToken(String token) {
        try {
            Jwts.parserBuilder().setSigningKey(secretKey).build().parseClaimsJws(token);
            return true;
        } catch (Exception e) {
            return false; // Token sai, bị sửa đổi hoặc đã hết hạn
        }
    }
}