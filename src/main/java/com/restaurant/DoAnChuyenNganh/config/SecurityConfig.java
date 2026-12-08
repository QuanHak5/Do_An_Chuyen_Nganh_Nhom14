package com.restaurant.DoAnChuyenNganh.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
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
@EnableMethodSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtFilter;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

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
            .cors(cors -> {}) 
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((request, response, error) -> response.sendError(401))
                .accessDeniedHandler((request, response, error) -> response.sendError(403)))

            .authorizeHttpRequests(auth -> auth
                // 1. Mở các trang giao diện (Gộp cả /customer-orders vào đây)
                .requestMatchers(HttpMethod.GET,
                    "/", "/login", "/register", "/dashboard", "/pos", "/menu", "/driver",
                    "/admin/employees", "/chat", "/admin/orders", "/admin/revenue", "/admin/products",
                    "/admin/categories", "/admin/tables", "/customer-orders", "/account", "/receipt/*", "/table-order/*"
                ).permitAll()

                // 2. Mở file tĩnh CSS/JS
                .requestMatchers(
                    "/css/**",
                    "/js/**",
                    "/images/**",
                    "/favicon.ico"
                ).permitAll()

                // 3. Mở cổng kết nối thời gian thực (WebSocket)
                .requestMatchers("/ws/**").permitAll()

                // 4. Các API không cần đăng nhập
                .requestMatchers("/api/accounts/register", "/api/accounts/login", "/swagger-ui/**", "/v3/api-docs/**", "/error").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/payment/vnpay_return", "/api/payment/vnpay_ipn").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/products/**", "/api/categories/**", "/api/vouchers/events").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/table-qr/sessions/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/table-qr/sessions/*/verify", "/api/table-qr/sessions/*/orders").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/images/upload").hasAuthority("ADMIN")
                .requestMatchers("/api/admin/revenue", "/api/admin/revenue/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/tables", "/api/tables/**").hasAnyAuthority("ADMIN", "STAFF")
                .requestMatchers(HttpMethod.PUT, "/api/tables/**").hasAnyAuthority("ADMIN", "STAFF")
                .requestMatchers("/api/tables", "/api/tables/**").hasAuthority("ADMIN")

                // 5. Phân quyền API Accounts
                .requestMatchers(HttpMethod.PUT, "/api/accounts/*/role").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/accounts/drivers").hasAnyAuthority("ADMIN", "STAFF")
                .requestMatchers(HttpMethod.GET, "/api/accounts", "/api/accounts/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/accounts/**").hasAuthority("ADMIN")

                // 6. Phân quyền API Products & Categories
                .requestMatchers(HttpMethod.POST, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/products", "/api/products/**", "/api/categories", "/api/categories/**").hasAuthority("ADMIN")

                // BẤT KỲ ĐƯỜNG DẪN NÀO KHÁC PHẢI KHAI BÁO TRÊN DÒNG NÀY
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
