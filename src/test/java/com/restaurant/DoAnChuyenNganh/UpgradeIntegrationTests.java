package com.restaurant.DoAnChuyenNganh;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.Category;
import com.restaurant.DoAnChuyenNganh.entity.PaymentMethod;
import com.restaurant.DoAnChuyenNganh.entity.Product;
import com.restaurant.DoAnChuyenNganh.entity.Voucher;
import com.restaurant.DoAnChuyenNganh.entity.enums.ProductStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.CategoryRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import com.restaurant.DoAnChuyenNganh.repository.PaymentMethodRepository;
import com.restaurant.DoAnChuyenNganh.repository.ProductRepository;
import com.restaurant.DoAnChuyenNganh.repository.VoucherRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class UpgradeIntegrationTests {
    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JwtUtil jwt;
    @Autowired private AccountRepository accounts;
    @Autowired private CategoryRepository categories;
    @Autowired private ProductRepository products;
    @Autowired private VoucherRepository vouchers;
    @Autowired private PaymentMethodRepository wallets;
    @Autowired private OrderRepository orders;

    @Test
    void discountedDeliveryUsesVerifiedPaymentFlowAndRetainsCustomerProfile() throws Exception {
        Account customer = fixtureAccount();
        String auth = token(customer);
        Category category = new Category();
        category.setName("Integration menu");
        Product dish = products.save(Product.builder().category(categories.save(category)).name("Integration dish")
                .price(new BigDecimal("100000.00")).status(ProductStatus.AVAILABLE).build());
        Voucher voucher = new Voucher();
        voucher.setCode(("QA" + UUID.randomUUID().toString().substring(0, 8)).toUpperCase(java.util.Locale.ROOT));
        voucher.setTitle("Fixture discount");
        voucher.setDiscountType("FIXED");
        voucher.setDiscountValue(20000.0);
        vouchers.save(voucher);

        mvc.perform(get("/api/profile/me").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(customer.getUsername()));
        String payload = json.writeValueAsString(Map.of("orderType", "DELIVERY", "customerName", "Test guest",
                "customerPhone", "0901234567", "deliveryAddress", "Test street", "voucherCode", voucher.getCode(),
                "paymentMethod", "VNPay", "items", List.of(Map.of("productId", dish.getId(), "quantity", 1))));
        String orderJson = mvc.perform(post("/api/orders").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.totalPrice").value(80000))
                .andExpect(jsonPath("$.discountAmount").value(20000))
                .andExpect(jsonPath("$.voucherCode").value(voucher.getCode()))
                .andReturn().getResponse().getContentAsString();
        int orderId = json.readTree(orderJson).get("id").asInt();

        PaymentMethod wallet = new PaymentMethod();
        wallet.setAccount(customer);
        wallet.setMethodType("EWALLET");
        wallet.setProviderName("Fixture wallet");
        wallet.setAccountLabel("Fixture account");
        wallet.setMaskedNumber("****1234");
        wallets.saveAndFlush(wallet);
        mvc.perform(post("/api/payment/wallet_pay").header("Authorization", token(fixtureAccount()))
                        .param("orderId", String.valueOf(orderId)).param("walletId", String.valueOf(wallet.getId())))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/payment/wallet_pay").header("Authorization", auth)
                        .param("orderId", String.valueOf(orderId)).param("walletId", String.valueOf(wallet.getId())))
                .andExpect(status().isOk()).andExpect(content().string(containsString("vnp_Amount=8000000")));
        assertFalse(orders.findById(orderId).orElseThrow().isPaid());
    }

    private Account fixtureAccount() {
        Account account = new Account();
        account.setUsername("upgrade_" + UUID.randomUUID().toString().substring(0, 8));
        account.setPassword("test-fixture-not-used-for-login");
        account.setRole(Role.CUSTOMER);
        return accounts.saveAndFlush(account);
    }

    private String token(Account account) {
        return "Bearer " + jwt.generateToken(account.getUsername(), account.getRole().name());
    }
}
