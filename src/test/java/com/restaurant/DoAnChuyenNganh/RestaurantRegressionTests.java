package com.restaurant.DoAnChuyenNganh;

import com.restaurant.DoAnChuyenNganh.config.*;
import com.restaurant.DoAnChuyenNganh.controller.ChatController;
import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.*;
import com.restaurant.DoAnChuyenNganh.repository.*;
import com.restaurant.DoAnChuyenNganh.service.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.ExecutorSubscribableChannel;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @AutoConfigureMockMvc(print = org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
@ActiveProfiles("test") @Transactional
class RestaurantRegressionTests {
    @Autowired MockMvc mvc;
    @Autowired AccountRepository accounts;
    @Autowired OrderRepository orders;
    @Autowired DiningTableRepository tables;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;
    @Autowired PaymentTransactionRepository transactions;
    @Autowired LoyaltyTransactionRepository ledger;
    @Autowired VoucherRepository vouchers;
    @Autowired AccountVoucherRepository ownedVouchers;
    @Autowired OrderService orderService;
    @Autowired PaymentService paymentService;
    @Autowired VoucherService voucherService;
    @Autowired ChatController chat;
    @Autowired StompAuthChannelInterceptor interceptor;
    @Autowired JwtUtil jwt;
    @Autowired PasswordEncoder encoder;
    Account customer, other, staff, driver, otherDriver, admin;
    DiningTable table;
    Product product;
    @BeforeEach void setup() {
        String suffix = UUID.randomUUID().toString().substring(0,8);
        customer = account("customer" + suffix, Role.CUSTOMER); other = account("other" + suffix, Role.CUSTOMER);
        staff = account("staff" + suffix, Role.STAFF); admin = account("admin" + suffix, Role.ADMIN);
        driver = account("driver" + suffix, Role.DRIVER); otherDriver = account("driver2" + suffix, Role.DRIVER);
        table = new DiningTable(); table.setName("Table " + suffix); table.setCapacity(4); table = tables.save(table);
        Category category = new Category(); category.setName("Food"); category = categories.save(category);
        product = products.save(Product.builder().name("Dish").category(category).price(new BigDecimal("1.10"))
                .status(ProductStatus.AVAILABLE).build());
        as(staff);
    }
    @AfterEach void clearContext() { SecurityContextHolder.clearContext(); }
    Account account(String username, Role role) {
        Account a = new Account(); a.setUsername(username); a.setRole(role); a.setPassword(encoder.encode("password"));
        return accounts.save(a);
    }
    void as(Account a) { SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
            a.getUsername(),null,List.of(new SimpleGrantedAuthority(a.getRole().name())))); }
    String token(Account a) { return "Bearer " + jwt.generateToken(a.getUsername(),a.getRole().name()); }
    Order persisted(OrderType type, OrderStatus status) {
        Order o = new Order(); o.setOrderType(type); o.setStatus(status); o.setCustomer(customer);
        o.setTotalPrice(new BigDecimal("100000.00")); o.setOrderDetails(new ArrayList<>());
        if (type == OrderType.DINE_IN) { o.setDiningTable(table); table.setStatus(TableStatus.OCCUPIED); tables.save(table); }
        return orders.saveAndFlush(o);
    }
    OrderRequest request(OrderType type) {
        OrderRequest r = new OrderRequest(); r.setOrderType(type); r.setCustomerName("Test customer");
        r.setCustomerPhone("0901234567"); r.setDeliveryAddress("Test address");
        if (type == OrderType.DINE_IN) r.setTableId(table.getId());
        OrderRequest.ItemRequest item = new OrderRequest.ItemRequest(); item.setProductId(product.getId()); item.setQuantity(3);
        r.setItems(List.of(item)); return r;
    }
    PaymentTransaction tx(Order order) {
        PaymentTransaction tx = new PaymentTransaction(); tx.setReference(UUID.randomUUID().toString().replace("-", ""));
        tx.setOrder(order); tx.setAmount(order.getTotalPrice()); tx.setCreatedAt(LocalDateTime.now());
        tx.setExpiresAt(LocalDateTime.now().plusMinutes(15)); return transactions.saveAndFlush(tx);
    }
    Map<String,String> callback(PaymentTransaction tx, String amount) {
        Map<String,String> f = new HashMap<>(Map.of("vnp_TxnRef", tx.getReference(), "vnp_Amount",amount,
                "vnp_TmnCode","TESTMERCHANT","vnp_ResponseCode","00","vnp_TransactionStatus","00",
                "vnp_TransactionNo",String.valueOf(System.nanoTime())));
        f.put("vnp_SecureHash",VNPayConfig.hmacSHA512("test-only-vnpay-key",VNPayConfig.buildHashDataAndQuery(f)[0]));
        return f;
    }

    @Test void customerCannotManageTablesOrUploadImages() throws Exception {
        mvc.perform(post("/api/tables").header("Authorization",token(customer)).contentType("application/json")
                .content("{\"name\":\"Intruder\",\"capacity\":4}")).andExpect(status().isForbidden());
        mvc.perform(put("/api/tables/" + table.getId()).header("Authorization",token(customer))
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/tables/" + table.getId()).header("Authorization",token(customer))).andExpect(status().isForbidden());
        mvc.perform(post("/api/images/upload")).andExpect(status().isUnauthorized());
    }
    @Test void staffCanLoadPosDriversButNotAllAccounts() throws Exception {
        mvc.perform(get("/api/accounts/drivers").header("Authorization",token(staff))).andExpect(status().isOk());
        mvc.perform(get("/api/accounts").header("Authorization",token(staff))).andExpect(status().isForbidden());
        mvc.perform(get("/api/tables").header("Authorization",token(staff))).andExpect(status().isOk());
    }
    @Test void registrationCannotOverwriteAccountOrChooseRole() throws Exception {
        String username = "new" + UUID.randomUUID().toString().substring(0,8);
        mvc.perform(post("/api/accounts/register").contentType("application/json").content("{\"id\":" + admin.getId()
                + ",\"username\":\"" + username + "\",\"password\":\"password\",\"fullName\":\"Test\",\"phoneNumber\":\"0901234567\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("CUSTOMER")).andExpect(jsonPath("$.password").doesNotExist());
        assertEquals(Role.ADMIN,accounts.findById(admin.getId()).orElseThrow().getRole());
        assertNotEquals(admin.getId(),accounts.findByUsername(username).getId());
    }
    @Test void customerCannotAppendToTableOrder() {
        Order existing = persisted(OrderType.DINE_IN,OrderStatus.PENDING); as(other);
        assertThrows(ResponseStatusException.class,() -> orderService.createOrder(request(OrderType.DINE_IN)));
        assertEquals(new BigDecimal("100000.00"),existing.getTotalPrice());
    }
    @Test void emptyDeliveryIsRejected() {
        as(customer); OrderRequest r = request(OrderType.DELIVERY); r.setItems(List.of());
        assertThrows(IllegalArgumentException.class,() -> orderService.createOrder(r));
    }
    @Test void deliveryRequiresAddressAndAvailableProducts() {
        as(customer); OrderRequest r = request(OrderType.DELIVERY); r.setDeliveryAddress(null);
        assertThrows(IllegalArgumentException.class,() -> orderService.createOrder(r));
        r.setDeliveryAddress("Address"); product.setStatus(ProductStatus.OUT_OF_STOCK); products.saveAndFlush(product);
        assertThrows(IllegalArgumentException.class,() -> orderService.createOrder(r));
    }
    @Test void reservationWithoutDishesIsAllowedButCannotSelectTable() {
        as(customer); OrderRequest r = request(OrderType.RESERVATION); r.setItems(List.of()); r.setReservationTime(LocalDateTime.now().plusHours(2));
        Order o = orderService.createOrder(r); assertEquals(customer.getId(),o.getCustomer().getId()); assertNull(o.getDiningTable());
        r.setTableId(table.getId()); assertThrows(ResponseStatusException.class,() -> orderService.createOrder(r));
    }
    @Test void monetaryCalculationIsExactAndDineInMerges() {
        Order first = orderService.createOrder(request(OrderType.DINE_IN));
        Order second = orderService.createOrder(request(OrderType.DINE_IN));
        assertEquals(first.getId(),second.getId()); assertEquals(0,new BigDecimal("6.60").compareTo(second.getTotalPrice()));
    }
    @Test void onlyAssignedDriverCanConfirmAndOnlyWhileDelivering() throws Exception {
        Order o = persisted(OrderType.DELIVERY,OrderStatus.DELIVERING); o.setDriver(driver); orders.saveAndFlush(o);
        mvc.perform(put("/api/orders/" + o.getId() + "/delivered?driverId=" + driver.getId())
                .header("Authorization",token(otherDriver))).andExpect(status().isForbidden());
        mvc.perform(put("/api/orders/" + o.getId() + "/delivered").header("Authorization",token(driver))).andExpect(status().isOk());
        as(driver); assertThrows(IllegalArgumentException.class,() -> orderService.confirmDelivery(o.getId()));
    }
    @Test void paidOrderCannotBeReopenedAndCancelledOrderCannotBePaid() {
        Order paid = persisted(OrderType.DINE_IN,OrderStatus.PAID);
        assertThrows(IllegalArgumentException.class,() -> orderService.updateOrderStatus(paid.getId(),OrderStatus.PENDING));
        Order cancelled = persisted(OrderType.DELIVERY,OrderStatus.CANCELLED);
        assertThrows(IllegalArgumentException.class,() -> orderService.payOrderWithCash(cancelled.getId()));
    }
    @Test void repeatedCancellationCannotFreeOccupiedTable() {
        Order old = persisted(OrderType.DINE_IN,OrderStatus.CANCELLED);
        persisted(OrderType.DINE_IN,OrderStatus.PENDING);
        orderService.updateOrderStatus(old.getId(),OrderStatus.CANCELLED);
        assertEquals(TableStatus.OCCUPIED,tables.findById(table.getId()).orElseThrow().getStatus());
    }
    @Test void unrelatedUsersCannotReadSendOrSubscribeToChat() throws Exception {
        Order order = persisted(OrderType.DELIVERY,OrderStatus.PENDING);
        ChatController.ChatMessageRequest r = new ChatController.ChatMessageRequest(); r.setOrderId(order.getId()); r.setContent("Test");
        assertThrows(ResponseStatusException.class,() -> chat.handleChatMessage(r,() -> other.getUsername()));
        mvc.perform(get("/api/chat/history?orderId=" + order.getId()).header("Authorization",token(otherDriver))).andExpect(status().isForbidden());
        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        headers.setDestination("/topic/order." + order.getId());
        headers.setUser(new UsernamePasswordAuthenticationToken(other.getUsername(),null));
        assertThrows(ResponseStatusException.class,() -> interceptor.preSend(MessageBuilder.createMessage(new byte[0],headers.getMessageHeaders()),new ExecutorSubscribableChannel()));
    }
    @Test void chatRejectsClosedOrdersAndBrokerInjection() {
        Order order = persisted(OrderType.DELIVERY,OrderStatus.DELIVERED);
        ChatController.ChatMessageRequest r = new ChatController.ChatMessageRequest(); r.setOrderId(order.getId()); r.setContent("Test");
        assertThrows(org.springframework.messaging.MessagingException.class,() -> chat.handleChatMessage(r,() -> customer.getUsername()));
        StompHeaderAccessor h = StompHeaderAccessor.create(StompCommand.SEND); h.setDestination("/topic/orders");
        h.setUser(new UsernamePasswordAuthenticationToken(customer.getUsername(),null));
        assertThrows(org.springframework.messaging.MessagingException.class,() -> interceptor.preSend(MessageBuilder.createMessage(new byte[0],h.getMessageHeaders()),new ExecutorSubscribableChannel()));
    }
    @Test void ipnRejectsWrongAmountAndForgedSignature() {
        Order o = persisted(OrderType.DINE_IN,OrderStatus.PENDING); PaymentTransaction tx = tx(o);
        Map<String,String> f = callback(tx,"100"); assertEquals("04",paymentService.handleIpn(f).get("RspCode")); assertFalse(o.isPaid());
        f.put("vnp_Amount","10000000"); assertEquals("97",paymentService.handleIpn(f).get("RspCode")); assertFalse(o.isPaid());
    }
    @Test void returnDoesNotSettleButIpnSettlesOnceAndFreesTable() {
        Order o = persisted(OrderType.DINE_IN,OrderStatus.PENDING); Map<String,String> f = callback(tx(o),"10000000");
        assertTrue(paymentService.returnLocation(f).contains("pending")); assertFalse(o.isPaid());
        assertEquals(0, accounts.getLoyaltyBalance(customer.getId()));
        assertEquals("00",paymentService.handleIpn(f).get("RspCode"));
        assertTrue(o.isPaid()); assertEquals(TableStatus.AVAILABLE,table.getStatus());
        assertEquals("02",paymentService.handleIpn(f).get("RspCode"));
        assertTrue(paymentService.returnLocation(f).contains("success"));
        assertEarned(o, 10, "100000.00");
        assertEquals(0, accounts.getLoyaltyBalance(other.getId()));
    }
    @Test void deliveryRetainsPaymentAndCannotBePaidTwice() {
        Order o = persisted(OrderType.DELIVERY,OrderStatus.PENDING);
        assertEquals("00",paymentService.handleIpn(callback(tx(o),"10000000")).get("RspCode"));
        orderService.updateOrderStatus(o.getId(),OrderStatus.COOKING); orderService.updateOrderStatus(o.getId(),OrderStatus.SERVED);
        orderService.assignDriverToOrder(o.getId(),driver.getId()); as(driver); orderService.confirmDelivery(o.getId());
        assertTrue(o.isPaid()); assertEquals(OrderStatus.DELIVERED,o.getStatus());
        assertEarned(o, 10, "100000.00");
        as(customer); assertThrows(IllegalArgumentException.class,() -> paymentService.createUrl(o.getId(),"127.0.0.1"));
    }
    @Test void paymentRequiresOwnerAndReusesPendingTransaction() {
        Order o = persisted(OrderType.DELIVERY,OrderStatus.PENDING); as(other);
        assertThrows(ResponseStatusException.class,() -> paymentService.createUrl(o.getId(),"127.0.0.1"));
        as(customer); String first = paymentService.createUrl(o.getId(),"127.0.0.1"); String second = paymentService.createUrl(o.getId(),"127.0.0.1");
        assertEquals(first,second);
        assertEquals(0, accounts.getLoyaltyBalance(customer.getId()));
        as(staff); assertThrows(IllegalArgumentException.class,() -> orderService.payOrderWithCash(o.getId()));
    }
    @Test void unsignedCallbacksArePublicButCannotModifyOrder() throws Exception {
        mvc.perform(get("/api/payment/vnpay_ipn").param("vnp_TxnRef","madeup"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.RspCode").value("97"));
    }

    @Test void loginAndJwtLifecycle() throws Exception {
        var login = mvc.perform(post("/api/accounts/login").contentType("application/json")
                .content("{\"username\":\"" + staff.getUsername() + "\",\"password\":\"password\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        mvc.perform(get("/api/tables").header("Authorization", "Bearer " + login)).andExpect(status().isOk());
        mvc.perform(get("/api/tables")).andExpect(status().isUnauthorized());
        var signingKey = (java.security.Key) org.springframework.test.util.ReflectionTestUtils.getField(jwt, "secretKey");
        String expired = io.jsonwebtoken.Jwts.builder().setSubject(staff.getUsername())
                .setExpiration(new Date(System.currentTimeMillis() - 60000)).signWith(signingKey).compact();
        mvc.perform(get("/api/tables").header("Authorization", "Bearer " + expired)).andExpect(status().isUnauthorized());
        String otherSignature = io.jsonwebtoken.Jwts.builder().setSubject(staff.getUsername())
                .setExpiration(new Date(System.currentTimeMillis() + 60000))
                .signWith(io.jsonwebtoken.security.Keys.secretKeyFor(io.jsonwebtoken.SignatureAlgorithm.HS256)).compact();
        mvc.perform(get("/api/tables").header("Authorization", "Bearer " + otherSignature)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/accounts/login").contentType("application/json")
                .content("{\"username\":\"" + staff.getUsername() + "\",\"password\":\"incorrect\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test void accountAdministrationAndDuplicateRegistration() throws Exception {
        mvc.perform(get("/api/accounts/" + customer.getId()).header("Authorization",token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.password").doesNotExist());
        mvc.perform(put("/api/accounts/" + other.getId() + "/role").param("newRole", "STAFF")
                .header("Authorization",token(staff))).andExpect(status().isForbidden());
        mvc.perform(put("/api/accounts/" + other.getId() + "/role").param("newRole", "STAFF")
                .header("Authorization",token(admin))).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("STAFF"));
        mvc.perform(post("/api/accounts/register").contentType("application/json")
                .content("{\"username\":\"" + other.getUsername() + "\",\"password\":\"password\",\"fullName\":\"Fixture\",\"phoneNumber\":\"0901234567\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/accounts/" + other.getId()).header("Authorization",token(admin))).andExpect(status().isOk());
        assertFalse(accounts.existsById(other.getId()));
    }

    @Test void catalogCrudAndNegativePrice() throws Exception {
        String header = token(admin);
        String categoryJson = mvc.perform(post("/api/categories").header("Authorization", header)
                .contentType("application/json").content("{\"name\":\"QA category\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int categoryId = new com.fasterxml.jackson.databind.ObjectMapper().readTree(categoryJson).get("id").asInt();
        mvc.perform(put("/api/categories/" + categoryId).header("Authorization", header)
                .contentType("application/json").content("{\"name\":\"QA renamed\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("QA renamed"));
        String dish = "{\"name\":\"QA dish\",\"categoryId\":" + categoryId + ",\"status\":\"AVAILABLE\",\"price\":12000}";
        mvc.perform(post("/api/products").header("Authorization", header).contentType("application/json")
                .content(dish.replace("12000", "-1"))).andExpect(status().isBadRequest());
        String productJson = mvc.perform(post("/api/products").header("Authorization", header)
                .contentType("application/json").content(dish)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        int productId = new com.fasterxml.jackson.databind.ObjectMapper().readTree(productJson).get("id").asInt();
        mvc.perform(put("/api/products/" + productId).header("Authorization", header)
                .contentType("application/json").content(dish.replace("AVAILABLE", "OUT_OF_STOCK")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("OUT_OF_STOCK"));
        mvc.perform(get("/api/categories")).andExpect(status().isOk());
        mvc.perform(get("/api/products")).andExpect(status().isOk());
        mvc.perform(delete("/api/products/" + productId).header("Authorization", header)).andExpect(status().isOk());
        mvc.perform(delete("/api/categories/" + categoryId).header("Authorization", header)).andExpect(status().isOk());
    }

    @Test void staffCanReleaseStaleTableWithLegacyNullCapacity() throws Exception {
        table.setCapacity(null);
        table.setStatus(TableStatus.OCCUPIED);
        tables.saveAndFlush(table);
        mvc.perform(put("/api/tables/" + table.getId()).header("Authorization",token(staff))
                .contentType("application/json").content("{\"name\":\"" + table.getName() + "\",\"capacity\":null,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("AVAILABLE"));
    }

    @Test void tableCrudValidationAndDuplicateName() throws Exception {
        String header = token(admin);
        String body = "{\"name\":\"QA table\",\"capacity\":4,\"status\":\"AVAILABLE\"}";
        mvc.perform(post("/api/tables").header("Authorization", header).contentType("application/json")
                .content(body.replace("\"capacity\":4", "\"capacity\":0"))).andExpect(status().isBadRequest());
        String response = mvc.perform(post("/api/tables").header("Authorization", header).contentType("application/json")
                .content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response).get("id").asInt();
        mvc.perform(put("/api/tables/" + id).header("Authorization", header).contentType("application/json")
                .content(body.replace("\"capacity\":4", "\"capacity\":6")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.capacity").value(6));
        mvc.perform(delete("/api/tables/" + id).header("Authorization", header)).andExpect(status().isOk());
        assertFalse(tables.existsById(id));
        mvc.perform(post("/api/tables").header("Authorization", header).contentType("application/json")
                .content(body.replace("QA table", table.getName()))).andExpect(status().isConflict());
    }

    @Test void customerHistoryListsOnlyTheirOwnNewDelivery() throws Exception {
        as(customer);
        Order delivery = orderService.createOrder(request(OrderType.DELIVERY));
        as(other);
        orderService.createOrder(request(OrderType.DELIVERY));
        mvc.perform(get("/api/orders/customer").header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(delivery.getId()));
    }

    @Test void adminUploadRejectsNonImageWithoutExternalCall() throws Exception {
        var file = new org.springframework.mock.web.MockMultipartFile("file", "fixture.txt", "text/plain",
                "plain text".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        mvc.perform(multipart("/api/images/upload").file(file).header("Authorization", token(admin)))
                .andExpect(status().isBadRequest());
    }

    @Test void reservationAssignmentCheckInAndCashRelease() {
        as(customer);
        OrderRequest request = request(OrderType.RESERVATION);
        request.setReservationTime(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusHours(2));
        Order reservation = orderService.createOrder(request);
        as(other);
        assertThrows(ResponseStatusException.class, () -> orderService.cancelReservationByCustomer(reservation.getId()));
        as(staff);
        orderService.assignTableToReservation(reservation.getId(),table.getId());
        assertEquals(TableStatus.RESERVED,table.getStatus());
        assertThrows(IllegalArgumentException.class, () -> orderService.createOrder(request(OrderType.DINE_IN)));
        orderService.checkInReservation(reservation.getId());
        assertEquals(TableStatus.OCCUPIED,table.getStatus());
        orderService.payOrderWithCash(reservation.getId());
        assertTrue(reservation.isPaid());
        assertEquals(TableStatus.AVAILABLE,table.getStatus());
    }

    @Test void reservationCancellationHonorsDeadlineAndFreesTable() {
        var now = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        as(customer);
        OrderRequest request = request(OrderType.RESERVATION);
        request.setReservationTime(now.plusMinutes(30));
        Order soon = orderService.createOrder(request);
        assertThrows(IllegalArgumentException.class, () -> orderService.cancelReservationByCustomer(soon.getId()));
        request.setReservationTime(now.plusHours(2));
        Order later = orderService.createOrder(request);
        as(staff);
        orderService.assignTableToReservation(later.getId(),table.getId());
        as(customer);
        assertEquals(OrderStatus.CANCELLED,orderService.cancelReservationByCustomer(later.getId()).getStatus());
        assertEquals(TableStatus.AVAILABLE,table.getStatus());
    }

    @Test void publicViewsAndAssetsResolve() throws Exception {
        for (String page : List.of("/", "/login", "/register", "/dashboard", "/pos", "/menu", "/driver",
                "/admin/employees", "/admin/orders", "/chat", "/customer-orders", "/account")) {
            mvc.perform(get(page)).andExpect(status().isOk());
        }
        for (String asset : List.of("/css/style.css", "/js/auth.js", "/js/customer.js", "/favicon.ico")) {
            mvc.perform(get(asset)).andExpect(status().isOk());
        }
    }

    @Test void receiptUsesSalePricesAndVoucherAndHasNoPaymentSideEffects() throws Exception {
        product.setName("Cơm sườn nướng");
        product.setPrice(new BigDecimal("125000.00"));
        as(customer);
        OrderRequest request = request(OrderType.DELIVERY);
        request.getItems().getFirst().setQuantity(1);
        request.setVoucherCode("CHAOBANMOI");
        Order order = orderService.createOrder(request);
        String url = "/api/orders/" + order.getId() + "/receipt";
        mvc.perform(get(url).header("Authorization", token(customer))).andExpect(status().isConflict());
        as(staff);
        orderService.payOrderWithCash(order.getId());
        product.setName("Tên mới"); product.setPrice(new BigDecimal("99000.00"));
        var contract = mvc.perform(get(url).header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentMethod").value("Tiền mặt"))
                .andExpect(jsonPath("$.paidAt").exists()).andExpect(jsonPath("$.voucherCode").value("CHAOBANMOI"))
                .andExpect(jsonPath("$.items[0].name").value("Cơm sườn nướng"))
                .andExpect(jsonPath("$.items[0].unitPrice").value(125000))
                .andExpect(jsonPath("$.discount").value(18750)).andExpect(jsonPath("$.total").value(106250));
        contract.andExpect(jsonPath("$.deliveryAddress").doesNotExist()).andExpect(jsonPath("$.customerPhone").doesNotExist());
        mvc.perform(get(url + "/pdf").header("Authorization", token(other))).andExpect(status().isForbidden());
        mvc.perform(get(url + "/pdf").header("Authorization", token(driver))).andExpect(status().isForbidden());
        mvc.perform(get(url + "/pdf")).andExpect(status().isUnauthorized());
        for (Account reader : List.of(customer, staff, admin)) {
            byte[] bytes = mvc.perform(get(url + "/pdf").header("Authorization", token(reader)))
                    .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"))
                    .andExpect(header().string("Content-Disposition", "attachment; filename=\"BepVaBan_HoaDon_" + order.getId() + ".pdf\""))
                    .andReturn().getResponse().getContentAsByteArray();
            try (var document = Loader.loadPDF(bytes)) {
                String label = new PDFTextStripper().getText(document);
                assertTrue(label.contains("Cơm sườn nướng"));
                assertTrue(label.contains("106.250 đ"));
            }
        }
        assertEarned(order, 10, "106250.00");
        assertEquals(1, transactions.findAll().stream().filter(tx -> tx.getOrder().getId().equals(order.getId())
                && tx.getStatus() == PaymentTransaction.Status.SUCCESS).count());
    }

    @Test void receiptForDeliveredVnpayOrderUsesConfirmedPayment() throws Exception {
        Order order = persisted(OrderType.DELIVERY, OrderStatus.SERVED);
        assertEquals("00", paymentService.handleIpn(callback(tx(order), "10000000")).get("RspCode"));
        as(staff);
        orderService.assignDriverToOrder(order.getId(), driver.getId());
        as(driver);
        orderService.confirmDelivery(order.getId());
        String url = "/api/orders/" + order.getId() + "/receipt";
        mvc.perform(get(url).header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentMethod").value("VNPay"))
                .andExpect(jsonPath("$.total").value(100000));
        mvc.perform(get(url).header("Authorization", token(driver))).andExpect(status().isForbidden());
    }

    @Test void receiptRejectsCancelledAndUncheckedReservationAndSupportsLegacyPaidOrders() throws Exception {
        for (Order order : List.of(persisted(OrderType.DELIVERY, OrderStatus.CANCELLED),
                persisted(OrderType.RESERVATION, OrderStatus.PENDING))) {
            mvc.perform(get("/api/orders/" + order.getId() + "/receipt").header("Authorization", token(customer)))
                    .andExpect(status().isConflict());
        }
        Order legacy = persisted(OrderType.DELIVERY, OrderStatus.PAID);
        mvc.perform(get("/api/orders/" + legacy.getId() + "/receipt").header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paidAt").doesNotExist())
                .andExpect(jsonPath("$.paymentMethod").value("Chưa ghi nhận"));
        mvc.perform(get("/api/orders/2147483647/receipt").header("Authorization", token(customer)))
                .andExpect(status().isNotFound());
    }

    @Test void cashRoundsDownAndRepeatedCollectionDoesNotAwardTwice() {
        Order order = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        order.setTotalPrice(new BigDecimal("125000.00"));
        orderService.payOrderWithCash(order.getId());
        orderService.payOrderWithCash(order.getId());
        assertEarned(order, 12, "125000.00");
    }

    @Test void awardUsesDiscountedAmountAndAppearsOnlyAfterPayment() throws Exception {
        as(customer);
        product.setPrice(new BigDecimal("125000.00"));
        OrderRequest request = request(OrderType.DELIVERY);
        request.getItems().getFirst().setQuantity(1);
        request.setVoucherCode("CHAOBANMOI");
        Order order = orderService.createOrder(request);
        assertEquals(0, accounts.getLoyaltyBalance(customer.getId()));
        mvc.perform(get("/api/orders/customer").header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].loyaltyPointsEarned").doesNotExist());
        as(staff);
        orderService.payOrderWithCash(order.getId());
        assertEarned(order, 10, "106250.00");
        mvc.perform(get("/api/orders/customer").header("Authorization", token(customer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].loyaltyPointsEarned").value(10))
                .andExpect(jsonPath("$[0].customer.loyaltyPoints").doesNotExist());
        mvc.perform(get("/api/orders/customer").header("Authorization", token(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        mvc.perform(get("/api/loyalty/me").header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalEarned").value(10))
                .andExpect(jsonPath("$.transactions[0].orderId").value(order.getId()))
                .andExpect(jsonPath("$.transactions[0].paidAmount").value(106250.0));
    }

    @Test void failedIpnAndHistoricallyPaidOrderDoNotEarn() {
        Order historical = persisted(OrderType.DELIVERY, OrderStatus.PAID);
        orderService.payOrderWithCash(historical.getId());
        Order order = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        var fields = callback(tx(order), "10000000");
        fields.put("vnp_ResponseCode", "24");
        fields.put("vnp_TransactionStatus", "02");
        fields.remove("vnp_SecureHash");
        fields.put("vnp_SecureHash", VNPayConfig.hmacSHA512("test-only-vnpay-key", VNPayConfig.buildHashDataAndQuery(fields)[0]));
        assertEquals("00", paymentService.handleIpn(fields).get("RspCode"));
        assertFalse(order.isPaid());
        assertEquals(0, accounts.getLoyaltyBalance(customer.getId()));
        assertTrue(ledger.findByAccountIdAndType(customer.getId(), LoyaltyTransaction.Type.EARN).isEmpty());
    }

    @Test void guestPosNonCustomerAndAmountsBelowThresholdDoNotEarn() {
        Order guest = persisted(OrderType.DINE_IN, OrderStatus.PENDING);
        guest.setCustomer(null);
        assertTrue(orderService.payOrderWithCash(guest.getId()).isPaid());
        Order nonCustomer = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        nonCustomer.setCustomer(staff);
        assertTrue(orderService.payOrderWithCash(nonCustomer.getId()).isPaid());
        Order small = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        small.setTotalPrice(new BigDecimal("9999.99"));
        assertTrue(orderService.payOrderWithCash(small.getId()).isPaid());
        assertEquals(0, accounts.getLoyaltyBalance(customer.getId()));
        assertEquals(0, accounts.getLoyaltyBalance(staff.getId()));
        assertTrue(ledger.findByAccountIdAndType(customer.getId(), LoyaltyTransaction.Type.EARN).isEmpty());
        assertTrue(ledger.findByAccountIdAndType(staff.getId(), LoyaltyTransaction.Type.EARN).isEmpty());
    }

    @Test void walletIsPrivateAndPreservesAnExistingBalance() throws Exception {
        assertEquals(1, accounts.adjustLoyaltyPoints(customer.getId(), Role.CUSTOMER, 75, 0));
        mvc.perform(get("/api/loyalty/me").param("accountId", customer.getId().toString())
                        .header("Authorization", token(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(0));
        mvc.perform(get("/api/loyalty/me").header("Authorization", token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(75))
                .andExpect(jsonPath("$.totalEarned").value(0)).andExpect(jsonPath("$.totalSpent").value(0))
                .andExpect(jsonPath("$.transactions").isEmpty());
        mvc.perform(get("/api/loyalty/me").param("page", "-1").header("Authorization", token(customer)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/loyalty/me")).andExpect(status().isUnauthorized());
        for (Account account : List.of(admin, staff, driver)) {
            mvc.perform(get("/api/loyalty/me").header("Authorization", token(account))).andExpect(status().isForbidden());
            mvc.perform(post("/api/vouchers/redeem-points").header("Authorization", token(account))).andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/vouchers/redeem-points").header("Authorization", token(other))
                        .param("accountId", customer.getId().toString())
                        .contentType("application/json").content("{\"loyaltyPoints\": 1000000}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/vouchers/checkin").header("Authorization", token(customer))).andExpect(status().isNotFound());
        assertEquals(75, accounts.getLoyaltyBalance(customer.getId()));
    }

    @Test void pastCheckInVouchersStayUsableOnlyByTheirOwners() {
        assertTrue(vouchers.findByCodeIgnoreCase("DIEMDANH1N").isEmpty());
        Voucher voucher = new Voucher();
        voucher.setCode("DIEMDANH1N"); voucher.setTitle("Legacy reward"); voucher.setEventTag("CHECKIN");
        voucher.setDiscountType("FIXED"); voucher.setDiscountValue(10000.0); voucher.setMinOrderValue(60000.0);
        voucher.setActive(true);
        vouchers.save(voucher);
        AccountVoucher owned = new AccountVoucher();
        owned.setAccount(customer); owned.setVoucher(voucher);
        ownedVouchers.save(owned);
        assertFalse(voucherService.getPublicClaimableVouchers().stream().anyMatch(v -> v.getId().equals(voucher.getId())));
        assertEquals(10000.0, voucherService.previewVoucher(customer, voucher.getCode(), 80000.0).get("discountAmount"));
        assertThrows(RuntimeException.class, () -> voucherService.previewVoucher(other, voucher.getCode(), 80000.0));
        assertThrows(RuntimeException.class, () -> voucherService.claimVoucher(other, voucher.getCode()));
    }

    @Test @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentCashRequestsAwardOneEntryAndDifferentOrdersBothAccumulate() throws Exception {
        Order order = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        assertEquals(List.of(true, true), runConcurrently(() -> collectCash(order), () -> collectCash(order)));
        assertEarned(order, 10, "100000.00");
        Order second = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        Order third = persisted(OrderType.DELIVERY, OrderStatus.PENDING);
        assertEquals(List.of(true, true), runConcurrently(() -> collectCash(second), () -> collectCash(third)));
        assertEquals(30, accounts.getLoyaltyBalance(customer.getId()));
        assertEquals(3, ledger.findByAccountIdAndType(customer.getId(), LoyaltyTransaction.Type.EARN).size());
    }

    @Test @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentVipRedemptionIssuesOneVoucherAndRollsBackTheRejectedDebit() throws Exception {
        Account member = new Account();
        member.setUsername("vip-" + UUID.randomUUID()); member.setPassword("unused"); member.setLoyaltyPoints(200);
        accounts.saveAndFlush(member);
        var statuses = runConcurrently(() -> redeemVip(member), () -> redeemVip(member));
        assertEquals(List.of(200, 400), statuses.stream().sorted().toList());
        assertEquals(100, accounts.getLoyaltyBalance(member.getId()));
        assertEquals(1, ownedVouchers.findByAccountIdOrderByUsedAscClaimedAtDesc(member.getId()).size());
        mvc.perform(get("/api/loyalty/me").header("Authorization", token(member)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(100))
                .andExpect(jsonPath("$.totalSpent").value(100)).andExpect(jsonPath("$.transactions.length()").value(1))
                .andExpect(jsonPath("$.transactions[0].type").value("REDEEM"))
                .andExpect(jsonPath("$.transactions[0].pointsDelta").value(-100));
    }

    private void assertEarned(Order order, int amount, String paid) {
        var entries = ledger.findByAccountIdAndType(customer.getId(), LoyaltyTransaction.Type.EARN);
        assertEquals(1, entries.size());
        assertEquals(order.getId(), entries.getFirst().getOrder().getId());
        assertEquals(amount, entries.getFirst().getDelta());
        assertEquals(0, entries.getFirst().getPaidAmount().compareTo(new BigDecimal(paid)));
        assertEquals(amount, accounts.getLoyaltyBalance(customer.getId()));
    }

    private boolean collectCash(Order order) {
        as(staff);
        try { return orderService.payOrderWithCash(order.getId()).isPaid(); }
        finally { SecurityContextHolder.clearContext(); }
    }

    private int redeemVip(Account member) throws Exception {
        return mvc.perform(post("/api/vouchers/redeem-points").header("Authorization", token(member)))
                .andReturn().getResponse().getStatus();
    }

    private <T> List<T> runConcurrently(Callable<T> first, Callable<T> second) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Future<T> a = pool.submit(() -> { start.await(); return first.call(); });
            Future<T> b = pool.submit(() -> { start.await(); return second.call(); });
            start.countDown();
            return List.of(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS));
        }
    }

    @Test @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentDineInRequestsProduceOneActiveOrder() throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Callable<Integer> create = () -> { as(staff); try { start.await(); return orderService.createOrder(request(OrderType.DINE_IN)).getId(); }
                finally { SecurityContextHolder.clearContext(); } };
            Future<Integer> first = pool.submit(create), second = pool.submit(create); start.countDown();
            assertEquals(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS));
            Order o = orders.findById(first.get()).orElseThrow(); assertEquals(0,new BigDecimal("6.60").compareTo(o.getTotalPrice()));
        }
    }
}
