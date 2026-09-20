package com.restaurant.DoAnChuyenNganh.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.beans.factory.annotation.Autowired;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Autowired
    private JwtAuthenticationFilter jwtFilter;

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .authorizeHttpRequests(auth -> auth
                // Vẫn mở cửa tự do cho API Login, Register và Swagger
                .requestMatchers("/api/accounts/register", "/api/accounts/login", "/swagger-ui/**", "/v3/api-docs/**","/error").permitAll()
                
                // Ai cũng có quyền xem danh sách sản phẩm và danh mục
                .requestMatchers(HttpMethod.GET, "/api/products/**", "/api/categories/**").permitAll()
                
                // BẢO MẬT TUYỆT ĐỐI API ĐỔI QUYỀN: Chỉ ADMIN mới được phép thao tác
                .requestMatchers(HttpMethod.PUT, "/api/accounts/*/role").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                
                // CHỈ CÓ ADMIN mới được quyền Thêm/Sửa/Xóa sản phẩm, danh mục
                .requestMatchers(HttpMethod.POST, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                // CHỈ CÓ ADMIN mới được xem danh sách tài khoản và xóa tài khoản
                .requestMatchers(HttpMethod.GET, "/api/accounts", "/api/accounts/**").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/accounts/**").hasAnyAuthority("ADMIN", "ROLE_ADMIN")
                
                // Đường dẫn dành riêng cho tài xế giao hàng
                .requestMatchers("/api/orders/driver/**").hasAuthority("DRIVER")
                
                // TẤT CẢ các API còn lại đều PHẢI có Token hợp lệ mới được vào
                .anyRequest().authenticated() 
            )
            // Lắp đặt trạm kiểm tra JWT
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
            
        return http.build();
    }
}