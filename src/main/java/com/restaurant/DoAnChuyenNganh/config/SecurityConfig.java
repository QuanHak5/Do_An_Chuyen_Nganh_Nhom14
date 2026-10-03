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

    // GIỮ NGUYÊN: từ khi chuyển sang Thymeleaf (cùng origin với API), CORS không
    // còn là điều kiện bắt buộc để JS gọi API nữa (browser không áp CORS cho
    // request same-origin). Bean này vẫn để lại - vô hại, và vẫn hữu ích nếu sau
    // này có ứng dụng khác (mobile app, domain khác) gọi thẳng vào API.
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

            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)

            .authorizeHttpRequests(auth -> auth
                // THÊM MỚI (Bước 3 - chuyển sang Thymeleaf làm View Router):
                // Các route VIEW chỉ trả về khung HTML rỗng, KHÔNG chứa dữ liệu
                // nhạy cảm nào - toàn bộ dữ liệu thật vẫn phải qua /api/** có JWT
                // mới lấy được. Vì vậy mở public các route này là an toàn; nếu
                // không mở, Spring Security sẽ chặn ngay từ khi tải trang, JS
                // trong trang thậm chí chưa kịp chạy để gắn Bearer token.
                .requestMatchers(HttpMethod.GET,
                    "/", "/login", "/register", "/dashboard", "/pos", "/menu", "/driver", "/admin/employees"
                ).permitAll()

                // THÊM MỚI: cho phép tải file tĩnh CSS/JS (nằm trong
                // src/main/resources/static/). Không mở thì trình duyệt sẽ nhận
                // 401 khi tải style.css / auth.js, giao diện vỡ hoàn toàn.
                .requestMatchers("/css/**", "/js/**").permitAll()
                .requestMatchers("/ws/**").permitAll()

                // Vẫn mở cửa tự do cho API Login, Register và Swagger
                .requestMatchers("/api/accounts/register", "/api/accounts/login", "/swagger-ui/**", "/v3/api-docs/**", "/error").permitAll()

                // Ai cũng có quyền xem danh sách sản phẩm và danh mục
                .requestMatchers(HttpMethod.GET, "/api/products/**", "/api/categories/**").permitAll()

                .requestMatchers(HttpMethod.PUT, "/api/accounts/*/role").hasAuthority("ADMIN")

                .requestMatchers(HttpMethod.POST, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")

                .requestMatchers(HttpMethod.GET, "/api/accounts", "/api/accounts/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/accounts/**").hasAuthority("ADMIN")

                .requestMatchers(HttpMethod.PUT, "/api/orders/*/assign-driver").hasAnyAuthority("ADMIN", "STAFF")
                .requestMatchers(HttpMethod.PUT, "/api/orders/*/delivered").hasAuthority("DRIVER")

                .requestMatchers(HttpMethod.PUT, "/api/orders/*/status").hasAnyAuthority("ADMIN", "STAFF")

                
                .requestMatchers(HttpMethod.GET, "/api/payment/vnpay_return").permitAll()
                // TẤT CẢ các API còn lại (bao gồm /api/orders, /api/tables...)
                // đều PHẢI có Token hợp lệ mới được vào
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
