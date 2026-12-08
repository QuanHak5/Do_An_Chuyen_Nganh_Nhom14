package com.restaurant.DoAnChuyenNganh;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.enums.ProductStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.entity.enums.TableStatus;
import com.restaurant.DoAnChuyenNganh.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class TableQrIntegrationTests {
    private static final String API = "/api/table-qr";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JwtUtil jwt;
    @Autowired AccountRepository accounts;
    @Autowired OrderRepository orders;
    @Autowired DiningTableRepository tables;
    @Autowired CategoryRepository categories;
    @Autowired ProductRepository products;
    @Autowired JdbcTemplate sql;
    private DiningTable table;
    private Product product;
    private String staff;
    private String customer;
    private String admin;

    @BeforeEach void setup() {
        table = table(TableStatus.AVAILABLE);
        staff = account(Role.STAFF);
        admin = account(Role.ADMIN);
        customer = account(Role.CUSTOMER);
        Category category = new Category();
        category.setName("Món nướng");
        product = products.save(Product.builder().name("Bánh mì thịt nướng")
                .category(categories.save(category)).price(new BigDecimal("27000")).status(ProductStatus.AVAILABLE).build());
    }

    @Test void qrOpensMenuButOnlyStaffCanIssueItAndPinRemainsSeparate() throws Exception {
        mvc.perform(post(operator(table) + "/sessions")).andExpect(status().isUnauthorized());
        mvc.perform(post(operator(table) + "/sessions").header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(get(operator(table)).header("Authorization", staff))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("INACTIVE"));
        var session = activate(table);
        mvc.perform(post(operator(table) + "/sessions").header("Authorization", staff)).andExpect(status().isConflict());
        mvc.perform(get(operator(table)).header("Authorization", staff)).andExpect(jsonPath("$.pin").doesNotExist());
        mvc.perform(get("/table-order/" + session.token())).andExpect(status().isOk());
        mvc.perform(get(session.path())).andExpect(status().isOk()).andExpect(jsonPath("$.tableName").value(table.getName()))
                .andExpect(jsonPath("$.state").value("ACTIVE")).andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.pin").doesNotExist()).andExpect(jsonPath("$.tableId").doesNotExist());
        mvc.perform(post(session.path() + "/verify").contentType("application/json").content("{\"pin\":\"" + session.pin() + "\"}"))
                .andExpect(status().isOk());
        String host = "http://192.168.2.25:8080";
        byte[] png = mvc.perform(get(operator(table) + "/image").header("Authorization", staff).param("origin", host))
                .andExpect(status().isOk()).andExpect(content().contentType("image/png")).andReturn().getResponse().getContentAsByteArray();
        var image = ImageIO.read(new ByteArrayInputStream(png));
        var pixels = image.getRGB(0, 0, image.getWidth(), image.getHeight(), null, 0, image.getWidth());
        var scanned = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(
                new RGBLuminanceSource(image.getWidth(), image.getHeight(), pixels))));
        assertEquals(host + "/table-order/" + session.token(), scanned.getText());
        mvc.perform(get(operator(table) + "/image").header("Authorization", staff).param("origin", host + "/other"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(operator(table) + "/image").header("Authorization", customer).param("origin", host))
                .andExpect(status().isForbidden());
    }

    @Test void invalidReservedExpiredAndRevokedSessionsCannotOrder() throws Exception {
        mvc.perform(get(API + "/sessions/" + UUID.randomUUID())).andExpect(status().isNotFound());
        DiningTable reserved = table(TableStatus.RESERVED);
        mvc.perform(post(operator(reserved) + "/sessions").header("Authorization", staff)).andExpect(status().isConflict());
        Session old = activate(table);
        sql.update("update table_qr_sessions set expires_at=? where public_token=?", LocalDateTime.of(2000, 1, 1, 0, 0), old.token());
        mvc.perform(get(old.path())).andExpect(jsonPath("$.state").value("EXPIRED"));
        submit(old, UUID.randomUUID(), 1).andExpect(status().isGone());
        Session active = activate(table);
        mvc.perform(delete(operator(reserved) + "/sessions/" + active.token()).header("Authorization", staff))
                .andExpect(status().isNotFound());
        mvc.perform(delete(operator(table) + "/sessions/" + active.token()).header("Authorization", staff))
                .andExpect(status().isNoContent());
        mvc.perform(get(active.path())).andExpect(jsonPath("$.state").value("CLOSED"));
        submit(active, UUID.randomUUID(), 1).andExpect(status().isGone());
    }

    @Test void badPinsAreRateLimitedAndProductQuantityIsValidated() throws Exception {
        Session session = activate(table);
        for (int quantity : List.of(-1, 0, 100)) {
            submit(session, UUID.randomUUID(), quantity).andExpect(status().isBadRequest());
        }
        mvc.perform(post(session.path() + "/orders").contentType("application/json")
                .content(json.writeValueAsString(Map.of("pin", session.pin(), "requestKey", UUID.randomUUID(), "items", List.of()))))
                .andExpect(status().isBadRequest());
        product.setStatus(ProductStatus.OUT_OF_STOCK);
        products.save(product);
        submit(session, UUID.randomUUID(), 1).andExpect(status().isBadRequest());
        String wrong = session.pin().equals("000000") ? "111111" : "000000";
        for (int n = 0; n < 6; n++) submit(new Session(session.token(), wrong), UUID.randomUUID(), 1)
                .andExpect(status().isForbidden());
        submit(session, UUID.randomUUID(), 1).andExpect(status().isTooManyRequests());
        assertEquals(TableStatus.AVAILABLE, tables.findById(table.getId()).orElseThrow().getStatus());
    }

    @Test void guestCartUsesOnlyServerTableAndPriceAndReceivesSingleReceipt() throws Exception {
        Session session = activate(table);
        DiningTable other = table(TableStatus.AVAILABLE);
        UUID key = UUID.randomUUID();
        var request = Map.of("pin", session.pin(), "requestKey", key, "tableId", other.getId(),
                "items", List.of(Map.of("productId", product.getId(), "quantity", 2, "price", 1)),
                "customerName", "Không gán tài khoản", "voucherCode", "VIP50K");
        var first = read(mvc.perform(post(session.path() + "/orders").header("Authorization", customer)
                        .contentType("application/json").content(json.writeValueAsString(request)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.orderTotal").value(54000))
                .andExpect(jsonPath("$.customer").doesNotExist()).andReturn());
        int orderId = first.path("orderId").asInt();
        assertEquals(first, read(submit(session, key, 2).andExpect(status().isOk()).andReturn()));
        submit(session, key, 1).andExpect(status().isConflict());
        submit(session, UUID.randomUUID(), 1).andExpect(status().isOk())
                .andExpect(jsonPath("$.orderId").value(orderId)).andExpect(jsonPath("$.orderTotal").value(81000));
        Order order = orders.findById(orderId).orElseThrow();
        assertNull(order.getCustomer());
        assertNull(order.getVoucherCode());
        assertEquals(table.getId(), order.getDiningTable().getId());
        assertEquals(TableStatus.AVAILABLE, tables.findById(other.getId()).orElseThrow().getStatus());
        var cash = "/api/orders/" + orderId + "/pay-cash";
        mvc.perform(put(cash).header("Authorization", staff).param("expectedTotal", "54000")).andExpect(status().isConflict());
        mvc.perform(put(cash).header("Authorization", staff).param("expectedTotal", "81000"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paid").value(true));
        var receipt = "/api/orders/" + orderId + "/receipt";
        mvc.perform(get(receipt).header("Authorization", staff)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(81000));
        mvc.perform(get(receipt + "/pdf").header("Authorization", staff)).andExpect(status().isOk());
        mvc.perform(get(receipt).header("Authorization", customer)).andExpect(status().isForbidden());
        submit(session, UUID.randomUUID(), 1).andExpect(status().isGone());
        assertEquals(TableStatus.AVAILABLE, tables.findById(table.getId()).orElseThrow().getStatus());
        Session next = activate(table);
        assertNotEquals(session.token(), next.token());
        submit(session, UUID.randomUUID(), 1).andExpect(status().isGone());
    }

    @Test void concurrentQrAndPosKeepEveryDistinctCartAndDeduplicateRetries() throws Exception {
        Session session = activate(table);
        UUID key = UUID.randomUUID();
        var simultaneous = concurrently(() -> read(submit(session, key, 2).andExpect(status().isOk()).andReturn()),
                () -> read(submit(session, key, 2).andExpect(status().isOk()).andReturn()));
        assertEquals(simultaneous.getFirst(), simultaneous.getLast());
        int orderId = simultaneous.getFirst().path("orderId").asInt();
        var additions = concurrently(
                () -> read(submit(session, UUID.randomUUID(), 1).andExpect(status().isOk()).andReturn()),
                this::addFromPos);
        for (var result : additions) assertEquals(orderId, result.has("orderId") ? result.path("orderId").asInt() : result.path("id").asInt());
        assertEquals(0, new BigDecimal("135000").compareTo(orders.findById(orderId).orElseThrow().getTotalPrice()));
    }

    @Test void paymentAndQrAdditionSerializeOnSameTable() throws Exception {
        var session = activate(table);
        int id = read(submit(session, UUID.randomUUID(), 1).andExpect(status().isOk()).andReturn()).path("orderId").asInt();
        String cash = "/api/orders/" + id + "/pay-cash";
        var results = concurrently(
                () -> mvc.perform(put(cash).header("Authorization", staff).param("expectedTotal", "27000")).andReturn().getResponse().getStatus(),
                () -> submit(session, UUID.randomUUID(), 1).andReturn().getResponse().getStatus());
        assertTrue(results.equals(List.of(200, 410)) || results.equals(List.of(409, 200)), results.toString());
        if (results.getFirst() == 409) {
            mvc.perform(put(cash).header("Authorization", staff).param("expectedTotal", "54000")).andExpect(status().isOk());
        }
        assertTrue(orders.findById(id).orElseThrow().isPaid());
        submit(session, UUID.randomUUID(), 1).andExpect(status().isGone());
    }

    @Test void customerReservationCanReceiveQrItemsAfterCheckInAndEarnsOnlyAtSettlement() throws Exception {
        var future = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(2).withNano(0);
        var request = Map.of("orderType", "RESERVATION", "customerName", "Nguyễn Ánh",
                "customerPhone", "0901234567", "reservationTime", future.toString(), "items", List.of());
        int id = read(mvc.perform(post("/api/orders").header("Authorization", customer).contentType("application/json")
                .content(json.writeValueAsString(request))).andExpect(status().isCreated()).andReturn()).path("id").asInt();
        String booking = "/api/admin/orders/" + id;
        mvc.perform(put(booking + "/assign-table").param("tableId", table.getId().toString()).header("Authorization", staff))
                .andExpect(status().isOk());
        mvc.perform(post(operator(table) + "/sessions").header("Authorization", staff)).andExpect(status().isConflict());
        mvc.perform(put(booking + "/check-in").header("Authorization", staff)).andExpect(status().isOk());
        var active = activate(table);
        submit(active, UUID.randomUUID(), 2).andExpect(status().isOk()).andExpect(jsonPath("$.orderId").value(id));
        mvc.perform(get("/api/loyalty/me").header("Authorization", customer)).andExpect(jsonPath("$.balance").value(0));
        mvc.perform(put("/api/orders/" + id + "/pay-cash").param("expectedTotal", "54000").header("Authorization", staff))
                .andExpect(status().isOk());
        mvc.perform(get("/api/orders/" + id + "/receipt").header("Authorization", customer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(54000))
                .andExpect(jsonPath("$.orderType").value("Đặt bàn đã phục vụ"));
        mvc.perform(get("/api/loyalty/me").header("Authorization", customer)).andExpect(jsonPath("$.balance").value(5));
    }

    private ResultActions submit(Session s, UUID key, int quantity) throws Exception {
        var request = Map.of("pin", s.pin(), "requestKey", key, "items", List.of(Map.of("productId", product.getId(), "quantity", quantity)));
        return mvc.perform(post(s.path() + "/orders").contentType("application/json").content(json.writeValueAsString(request)));
    }

    private JsonNode addFromPos() throws Exception {
        var request = Map.of("orderType", "DINE_IN", "tableId", table.getId(),
                "items", List.of(Map.of("productId", product.getId(), "quantity", 2)));
        return read(mvc.perform(post("/api/orders").header("Authorization", staff).contentType("application/json")
                .content(json.writeValueAsString(request))).andExpect(status().isCreated()).andReturn());
    }

    private Session activate(DiningTable table) throws Exception {
        var newSession = read(mvc.perform(post(operator(table) + "/sessions").header("Authorization", admin))
                .andExpect(status().isOk()).andReturn());
        return new Session(newSession.path("token").asText(), newSession.path("pin").asText());
    }

    private JsonNode read(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsByteArray());
    }

    private static String operator(DiningTable table) {
        return API + "/tables/" + table.getId();
    }

    private String account(Role role) {
        Account account = new Account();
        account.setUsername("user-" + UUID.randomUUID());
        account.setPassword("test-fixture");
        account.setRole(role);
        accounts.saveAndFlush(account);
        return "Bearer " + jwt.generateToken(account.getUsername(), role.name());
    }

    private DiningTable table(TableStatus status) {
        DiningTable table = new DiningTable();
        table.setName("Bàn thử " + UUID.randomUUID());
        table.setStatus(status);
        table.setCapacity(4);
        return tables.saveAndFlush(table);
    }

    private record Session(String token, String pin) {
        String path() { return API + "/sessions/" + token; }
    }

    private static <T> List<T> concurrently(Callable<T> first, Callable<T> second) throws Exception {
        try (var pool = Executors.newFixedThreadPool(2)) {
            var ready = new CountDownLatch(1);
            var a = pool.submit(() -> { ready.await(); return first.call(); });
            var b = pool.submit(() -> { ready.await(); return second.call(); });
            ready.countDown();
            return List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));
        }
    }
}
