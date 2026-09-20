package com.restaurant.DoAnChuyenNganh.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtFilter;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    // THÊM MỚI: cấu hình CORS cho phép frontend (domain khác) gọi API.
    // TODO: đổi "http://localhost:3000" thành domain thật của frontend khi deploy production.
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of("http://localhost:3000"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> {}) // dùng bean corsConfigurationSource() ở trên

            // THÊM MỚI: API xác thực hoàn toàn bằng JWT (stateless), không cần
            // Spring Security tự tạo HttpSession, và không cần trang login/basic-auth mặc định.
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)

            .authorizeHttpRequests(auth -> auth
                // Vẫn mở cửa tự do cho API Login, Register và Swagger
                .requestMatchers("/api/accounts/register", "/api/accounts/login", "/swagger-ui/**", "/v3/api-docs/**", "/error").permitAll()

                // Ai cũng có quyền xem danh sách sản phẩm và danh mục
                .requestMatchers(HttpMethod.GET, "/api/products/**", "/api/categories/**").permitAll()

                // SỬA: JwtAuthenticationFilter gán quyền bằng account.getRole().name()
                // (ví dụ "ADMIN"), KHÔNG có tiền tố "ROLE_". Trước đây code check cả
                // "ADMIN" và "ROLE_ADMIN" là dư thừa vì "ROLE_ADMIN" không bao giờ được sinh ra.
                // Giờ dùng thống nhất hasAuthority("ADMIN")/hasAuthority("DRIVER").
                .requestMatchers(HttpMethod.PUT, "/api/accounts/*/role").hasAuthority("ADMIN")

                .requestMatchers(HttpMethod.POST, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")

                .requestMatchers(HttpMethod.GET, "/api/accounts", "/api/accounts/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/accounts/**").hasAuthority("ADMIN")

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