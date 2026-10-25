package com.restaurant.DoAnChuyenNganh;

import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.jpa.hibernate.ddl-auto=none")
@AutoConfigureMockMvc
class OrderEndpointsReadOnlyIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private AccountRepository accountRepository;
    @Autowired private JwtUtil jwtUtil;

    private String adminToken;

    @BeforeEach
    void createTokenForExistingAdmin() {
        Account admin = accountRepository.findAll().stream()
                .filter(account -> account.getRole() == Role.ADMIN)
                .findFirst()
                .orElseThrow(() -> new AssertionError("Integration test requires an existing ADMIN account"));
        adminToken = "Bearer " + jwtUtil.generateToken(admin.getUsername(), admin.getRole().name());
    }

    @Test
    void ordersEndpointReturnsJsonArray() throws Exception {
        mockMvc.perform(get("/api/orders").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void adminOrdersEndpointReturnsSpringPage() throws Exception {
        mockMvc.perform(get("/api/admin/orders")
                        .queryParam("page", "0")
                        .queryParam("size", "10")
                        .queryParam("sort", "orderTime,desc")
                        .header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.number").isNumber())
                .andExpect(jsonPath("$.size").isNumber())
                .andExpect(jsonPath("$.totalElements").isNumber())
                .andExpect(jsonPath("$.totalPages").isNumber());
    }
}
