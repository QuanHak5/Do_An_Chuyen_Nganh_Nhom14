package com.restaurant.DoAnChuyenNganh.config;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Tiện ích trích xuất danh tính người gọi API từ SecurityContextHolder - nơi
 * JwtAuthenticationFilter đã set sẵn sau khi xác thực token thành công.
 *
 * NGUYÊN TẮC BẮT BUỘC: mọi nơi cần biết "ai đang gọi API" PHẢI dùng class
 * này, KHÔNG nhận userId/username qua @RequestParam hay @RequestBody từ Client.
 */
public final class SecurityUtils {

    private SecurityUtils() {
        // utility class - không cho khởi tạo instance
    }

    public static String getCurrentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new IllegalStateException("Không xác định được người dùng đang đăng nhập.");
        }
        return authentication.getName();
    }

    public static Authentication getCurrentAuthentication() {
        return SecurityContextHolder.getContext().getAuthentication();
    }
}
