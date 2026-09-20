package com.restaurant.DoAnChuyenNganh.config;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;

import java.security.Key;
import java.util.Date;

@Component
public class JwtUtil {

    // Khóa bí mật dùng để ký và giải mã Token (Hệ thống tự tạo khóa ngẫu nhiên chuẩn HS256)
    private static final Key SECRET_KEY = Keys.secretKeyFor(SignatureAlgorithm.HS256);
    
    // Hạn sử dụng của Token: 24 giờ (tính bằng millisecond)
    private static final long EXPIRATION_TIME = 86400000; 

    public String generateToken(String username, String role) {
        return Jwts.builder()
                .setSubject(username)
                .claim("role", role) // Nhét thêm quyền hạn vào Token
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + EXPIRATION_TIME))
                .signWith(SECRET_KEY)
                .compact();
    }
    // Lấy tên đăng nhập từ chuỗi Token
public String extractUsername(String token) {
    return Jwts.parserBuilder().setSigningKey(SECRET_KEY).build()
            .parseClaimsJws(token).getBody().getSubject();
}

// Kiểm tra xem Token có hợp lệ và còn hạn không
public boolean validateToken(String token) {
    try {
        Jwts.parserBuilder().setSigningKey(SECRET_KEY).build().parseClaimsJws(token);
        return true;
    } catch (Exception e) {
        return false; // Token sai, bị sửa đổi hoặc đã hết hạn
    }
}
}