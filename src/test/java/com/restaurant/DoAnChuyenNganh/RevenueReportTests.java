package com.restaurant.DoAnChuyenNganh;

import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.config.VNPayConfig;
import com.restaurant.DoAnChuyenNganh.dto.RevenueReport;
import com.restaurant.DoAnChuyenNganh.dto.RevenueReport.Granularity;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import com.restaurant.DoAnChuyenNganh.entity.enums.ProductStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.*;
import com.restaurant.DoAnChuyenNganh.service.RevenueReportService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Transactional
class RevenueReportTests {
    private static final String API = "/api/admin/revenue";
    private static final LocalDate DAY = LocalDate.of(2026, 11, 4);
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired private MockMvc mvc;
    @Autowired private JwtUtil jwt;
    @Autowired private RevenueReportService reports;
    @Autowired private AccountRepository accounts;
    @Autowired private OrderRepository orders;
    @Autowired private PaymentTransactionRepository payments;
    @Autowired private OrderDetailRepository details;
    @Autowired private ProductRepository products;
    @Autowired private CategoryRepository categories;
    @Autowired private VNPayConfig testPaymentConfig;

    @Test
    void emptyRangeIncludesZeroTotalsSeriesAndNoProducts() throws Exception {
        mvc.perform(get(API).header("Authorization", token(Role.ADMIN))
                        .param("from", DAY.toString()).param("to", DAY.plusDays(1).toString()))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.timeZone").value(VN.getId()))
                .andExpect(jsonPath("$.totals.revenue").value(0))
                .andExpect(jsonPath("$.totals.paidOrders").value(0))
                .andExpect(jsonPath("$.totals.averagePaidOrder").value(0))
                .andExpect(jsonPath("$.timeline.length()").value(2))
                .andExpect(jsonPath("$.timeline[1].revenue").value(0))
                .andExpect(jsonPath("$.topProducts").isEmpty());
        mvc.perform(get("/admin/revenue")).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("revenueDashboard")));
    }

    @Test
    void revenueUsesReceiptDateWhileOperationsUseOriginalOrderDateAndCurrentStatus() {
        Order delivery = order(OrderType.DELIVERY, OrderStatus.DELIVERED, DAY.minusDays(1), "70000");
        receipt(delivery, DAY.atStartOfDay(), "70000", PaymentTransaction.Status.SUCCESS);
        Order walkIn = order(OrderType.DINE_IN, OrderStatus.PAID, DAY, "32000");
        receipt(walkIn, DAY.atTime(9, 0), "32000", PaymentTransaction.Status.SUCCESS);
        Order booked = order(OrderType.DINE_IN, OrderStatus.PAID, DAY, "41000");
        booked.setReservationTime(DAY.atTime(8, 0));
        receipt(booked, DAY.atTime(10, 0), "41000", PaymentTransaction.Status.SUCCESS);
        Order pending = order(OrderType.DELIVERY, OrderStatus.PENDING, DAY, "18000");
        receipt(pending, DAY.atTime(11, 0), "18000", PaymentTransaction.Status.PENDING);
        Order cancelled = order(OrderType.DELIVERY, OrderStatus.CANCELLED, DAY, "22000");
        receipt(cancelled, DAY.atTime(12, 0), "22000", PaymentTransaction.Status.FAILED);
        order(OrderType.DINE_IN, OrderStatus.PAID, DAY, "99000");

        RevenueReport report = reports.report(DAY, DAY, Granularity.DAY);
        money("143000", report.totals().revenue());
        money("47666.67", report.totals().averagePaidOrder());
        assertEquals(3, report.totals().paidOrders());
        assertEquals(5, report.totals().ordersCreated());
        assertEquals(1, report.totals().processingOrders());
        assertEquals(1, report.totals().cancelledOrders());
        assertEquals(1, report.totals().legacyPaidOrdersWithoutReceipt());
        assertEquals(2, report.totals().deliveryOrders());
        assertEquals(2, report.totals().dineInOrders());
        money("70000", type(report, OrderType.DELIVERY).revenue());
        money("32000", type(report, OrderType.DINE_IN).revenue());
        money("41000", type(report, OrderType.RESERVATION).revenue());
        assertEquals(1, type(report, OrderType.RESERVATION).ordersCreated());
        assertEquals(1, report.byStatus().stream().filter(s -> s.status() == OrderStatus.CANCELLED).findFirst().orElseThrow().count());
    }

    @Test
    void usesVietnamMidnightAndCalendarWeekAndMonthBoundaries() {
        LocalDate start = LocalDate.of(2026, 11, 1);
        LocalDate end = start.plusDays(1);
        receipt(order(OrderType.DELIVERY, OrderStatus.SERVED, start, "20"),
                start.atStartOfDay().minusNanos(1_000), "20", PaymentTransaction.Status.SUCCESS);
        receipt(order(OrderType.DELIVERY, OrderStatus.SERVED, start, "30"),
                start.atStartOfDay(), "30", PaymentTransaction.Status.SUCCESS);
        receipt(order(OrderType.DELIVERY, OrderStatus.COOKING, end, "40"),
                end.plusDays(1).atStartOfDay().minusNanos(1_000), "40", PaymentTransaction.Status.SUCCESS);
        receipt(order(OrderType.DELIVERY, OrderStatus.DELIVERING, end, "50"),
                end.plusDays(1).atStartOfDay(), "50", PaymentTransaction.Status.SUCCESS);
        RevenueReport days = reports.report(start, end, Granularity.DAY);
        money("30", days.timeline().get(0).revenue());
        money("40", days.timeline().get(1).revenue());
        money("70", days.totals().revenue());

        RevenueReport weeks = reports.report(start, end, Granularity.WEEK);
        assertEquals(2, weeks.timeline().size());
        assertEquals(start, weeks.timeline().getFirst().from());
        assertEquals(start, weeks.timeline().getFirst().to());
        assertEquals(end, weeks.timeline().getLast().from());
        money("40", weeks.timeline().getLast().revenue());
        RevenueReport months = reports.report(start.minusDays(1), end, Granularity.MONTH);
        assertEquals(2, months.timeline().size());
        money("20", months.timeline().getFirst().revenue());
        money("70", months.timeline().getLast().revenue());
    }

    @Test
    void legacyDuplicateReceiptsCountOnlyFirstEvenAcrossReportBoundaries() {
        Order delivery = order(OrderType.DELIVERY, OrderStatus.DELIVERED, DAY, "55000");
        receipt(delivery, DAY.atStartOfDay(), "55000", PaymentTransaction.Status.SUCCESS);
        receipt(delivery, DAY.atStartOfDay(), "55000", PaymentTransaction.Status.SUCCESS);
        receipt(delivery, DAY.plusDays(1).atStartOfDay(), "55000", PaymentTransaction.Status.SUCCESS);
        RevenueReport report = reports.report(DAY, DAY.plusDays(1), Granularity.DAY);
        assertEquals(1, report.totals().paidOrders());
        money("55000", report.totals().revenue());
        money("0", report.timeline().getLast().revenue());
        money("0", reports.report(DAY.plusDays(1), DAY.plusDays(1), Granularity.DAY).totals().revenue());
    }

    @Test
    void cashActionsRecordOneReceiptAndItsExactAmount() throws Exception {
        LocalDate today = LocalDate.now(VN);
        RevenueReport before = reports.report(today, today, Granularity.DAY);
        Order dinner = order(OrderType.DINE_IN, OrderStatus.SERVED, today, "66000.25");
        String operator = token(Role.STAFF);
        mvc.perform(put("/api/admin/orders/" + dinner.getId() + "/status").param("status", "PAID")
                .header("Authorization", operator)).andExpect(status().isOk());
        mvc.perform(put("/api/orders/" + dinner.getId() + "/pay-cash").header("Authorization", operator))
                .andExpect(status().isOk());

        var receipts = payments.findAll().stream().filter(tx -> tx.getOrder().getId().equals(dinner.getId())).toList();
        assertEquals(1, receipts.size());
        assertEquals(PaymentTransaction.Status.SUCCESS, receipts.getFirst().getStatus());
        assertEquals(today, receipts.getFirst().getPaidAt().toLocalDate());
        assertNull(receipts.getFirst().getGatewayTransactionNo());
        money("66000.25", receipts.getFirst().getAmount());
        RevenueReport after = reports.report(today, today, Granularity.DAY);
        assertEquals(before.totals().paidOrders() + 1, after.totals().paidOrders());
        money("66000.25", after.totals().revenue().subtract(before.totals().revenue()));
    }

    @Test
    void repeatedValidVnpayIpnAndLaterDeliveryDoNotChangeRevenueTwice() throws Exception {
        LocalDate today = LocalDate.now(VN);
        RevenueReport before = reports.report(today, today, Granularity.DAY);
        Order delivery = order(OrderType.DELIVERY, OrderStatus.SERVED, today, "17000");
        PaymentTransaction tx = receipt(delivery, null, "17000", PaymentTransaction.Status.PENDING);
        Map<String, String> fields = new HashMap<>(Map.of(
                "vnp_TxnRef", tx.getReference(), "vnp_Amount", "1700000",
                "vnp_TmnCode", testPaymentConfig.getTmnCode(), "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00", "vnp_TransactionNo", "735129"));
        fields.put("vnp_SecureHash", VNPayConfig.hmacSHA512(testPaymentConfig.getHashSecret(),
                VNPayConfig.buildHashDataAndQuery(fields)[0]));
        var params = new LinkedMultiValueMap<String, String>();
        fields.forEach(params::add);
        mvc.perform(get("/api/payment/vnpay_ipn").params(params))
                .andExpect(status().isOk()).andExpect(jsonPath("$.RspCode").value("00"));
        mvc.perform(get("/api/payment/vnpay_ipn").params(params))
                .andExpect(status().isOk()).andExpect(jsonPath("$.RspCode").value("02"));
        delivery.setStatus(OrderStatus.DELIVERED);

        RevenueReport after = reports.report(today, today, Granularity.DAY);
        assertEquals(before.totals().paidOrders() + 1, after.totals().paidOrders());
        money("17000", after.totals().revenue().subtract(before.totals().revenue()));
        assertEquals(today, tx.getPaidAt().toLocalDate());
    }

    @Test
    void topFiveUsesSoldQuantitiesAndHistoricalLinePrices() {
        Product rice = product("Cơm thử nghiệm");
        Product soup = product("Canh thử nghiệm");
        Order first = order(OrderType.DELIVERY, OrderStatus.DELIVERED, DAY, "220000");
        receipt(first, DAY.atTime(9, 0), "220000", PaymentTransaction.Status.SUCCESS);
        line(first, rice, 4, "10000"); line(first, soup, 2, "30000");
        for (int i = 0; i < 5; i++) line(first, product("Món khác " + i), 1, "24000");
        Order second = order(OrderType.DINE_IN, OrderStatus.PAID, DAY, "60000");
        receipt(second, DAY.atTime(10, 0), "60000", PaymentTransaction.Status.SUCCESS);
        line(second, rice, 3, "20000");
        Order open = order(OrderType.DELIVERY, OrderStatus.PENDING, DAY, "90000");
        line(open, soup, 90, "1000");

        var report = reports.report(DAY, DAY, Granularity.DAY);
        var top = report.topProducts();
        money("280000", report.totals().revenue());
        assertEquals(5, top.size());
        assertEquals(rice.getId(), top.getFirst().productId());
        assertEquals(7, top.getFirst().quantity());
        money("100000", top.getFirst().sales());
        assertEquals(soup.getId(), top.get(1).productId());
        assertEquals(2, top.get(1).quantity());
    }

    @Test
    void rejectsNonAdminIncludingInvalidQueriesAndRejectsInvalidDatesFromAdmin() throws Exception {
        mvc.perform(get(API)).andExpect(status().isUnauthorized());
        mvc.perform(get(API).header("Authorization", "Bearer invalid")).andExpect(status().isUnauthorized());
        for (Role role : new Role[]{Role.STAFF, Role.CUSTOMER, Role.DRIVER}) {
            mvc.perform(get(API).header("Authorization", token(role)).param("from", "invalid"))
                    .andExpect(status().isForbidden());
        }
        String admin = token(Role.ADMIN);
        mvc.perform(get(API).header("Authorization", admin).param("from", DAY.toString())).andExpect(status().isBadRequest());
        mvc.perform(get(API).header("Authorization", admin).param("to", "2026-02-30")).andExpect(status().isBadRequest());
        mvc.perform(get(API).header("Authorization", admin).param("from", DAY.toString())
                .param("to", DAY.minusDays(1).toString())).andExpect(status().isBadRequest());
        mvc.perform(get(API).header("Authorization", admin).param("from", DAY.toString())
                .param("to", DAY.plusDays(366).toString())).andExpect(status().isBadRequest());
        mvc.perform(get(API).header("Authorization", admin).param("granularity", "INVALID")).andExpect(status().isBadRequest());
    }

    private String token(Role role) {
        Account account = new Account();
        account.setUsername("report_" + UUID.randomUUID().toString().substring(0, 8));
        account.setRole(role);
        account.setPassword("test-account-not-used-for-login");
        accounts.saveAndFlush(account);
        return "Bearer " + jwt.generateToken(account.getUsername(), role.name());
    }

    private Order order(OrderType type, OrderStatus status, LocalDate created, String amount) {
        Order order = new Order();
        order.setOrderType(type);
        order.setStatus(status);
        order.setOrderTime(created.atTime(12, 0));
        order.setTotalPrice(new BigDecimal(amount));
        return orders.save(order);
    }

    private PaymentTransaction receipt(Order order, LocalDateTime paidAt, String amount, PaymentTransaction.Status status) {
        PaymentTransaction transaction = new PaymentTransaction();
        LocalDateTime created = paidAt == null ? LocalDateTime.now(VN) : paidAt.minusMinutes(1);
        transaction.setReference(UUID.randomUUID().toString().replace("-", ""));
        transaction.setOrder(order);
        transaction.setStatus(status);
        transaction.setAmount(new BigDecimal(amount));
        transaction.setCreatedAt(created);
        transaction.setExpiresAt(created.plusMinutes(15));
        transaction.setPaidAt(paidAt);
        return payments.save(transaction);
    }

    private Product product(String name) {
        Category category = new Category();
        category.setName(name);
        categories.save(category);
        return products.save(Product.builder().name(name).price(new BigDecimal("99999"))
                .category(category).status(ProductStatus.AVAILABLE).build());
    }

    private void line(Order order, Product product, int quantity, String price) {
        OrderDetail detail = new OrderDetail();
        detail.setOrder(order);
        detail.setProduct(product);
        detail.setQuantity(quantity);
        detail.setPrice(new BigDecimal(price));
        details.save(detail);
    }

    private RevenueReport.TypeSummary type(RevenueReport report, OrderType type) {
        return report.byType().stream().filter(row -> row.type() == type).findFirst().orElseThrow();
    }

    private void money(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), () -> expected + " != " + actual);
    }
}
