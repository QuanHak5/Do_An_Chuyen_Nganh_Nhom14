package com.restaurant.DoAnChuyenNganh.config;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private AccountRepository accountRepository; // Thêm repo để tra cứu thông tin user

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        
        // Tìm thẻ "Authorization" trong gói hàng gửi tới
        String authHeader = request.getHeader("Authorization");

        // Nếu có thẻ và thẻ bắt đầu bằng chữ "Bearer " (chuẩn của JWT)
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7); // Cắt bỏ chữ "Bearer " để lấy đúng mã
            
            if (jwtUtil.validateToken(token)) {
                String username = jwtUtil.extractUsername(token);
                
                // 1. Tìm user trong cơ sở dữ liệu để lấy Role
                Account account = accountRepository.findByUsername(username);
                        
                
                if (account != null) {
                    // 2. Gắn quyền (Role) cho user này
                    List<SimpleGrantedAuthority> authorities = new ArrayList<>();
                    authorities.add(new SimpleGrantedAuthority(account.getRole().name()));
                    
                    // 3. Đóng dấu xác thực kèm theo mảng Quyền (authorities)
                    UsernamePasswordAuthenticationToken authentication = 
                        new UsernamePasswordAuthenticationToken(username, null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        }
        // Cho phép gói hàng đi tiếp đến Controller
        filterChain.doFilter(request, response);
    }
}