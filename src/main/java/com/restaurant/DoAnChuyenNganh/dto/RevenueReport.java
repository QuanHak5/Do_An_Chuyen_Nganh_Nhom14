package com.restaurant.DoAnChuyenNganh.dto;

import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RevenueReport(
        LocalDate from, LocalDate to, String timeZone, Granularity granularity,
        Totals totals, List<PeriodRevenue> timeline, List<TypeSummary> byType,
        List<StatusCount> byStatus, List<TopProduct> topProducts
) {
    public enum Granularity { DAY, WEEK, MONTH }

    public record Totals(BigDecimal revenue, long paidOrders, BigDecimal averagePaidOrder,
                         long ordersCreated, long processingOrders, long cancelledOrders,
                         long deliveryOrders, long dineInOrders, long legacyPaidOrdersWithoutReceipt) {}

    public record PeriodRevenue(LocalDate from, LocalDate to, BigDecimal revenue, long paidOrders) {}
    public record TypeSummary(OrderType type, BigDecimal revenue, long paidOrders, long ordersCreated) {}
    public record StatusCount(OrderStatus status, long count) {}
    public record TopProduct(Integer productId, String name, long quantity, BigDecimal sales) {}
}
