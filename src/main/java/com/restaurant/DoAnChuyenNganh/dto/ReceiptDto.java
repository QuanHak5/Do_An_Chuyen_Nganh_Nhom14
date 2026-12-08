package com.restaurant.DoAnChuyenNganh.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ReceiptDto(Integer orderId, String receiptNumber, LocalDateTime orderedAt, LocalDateTime paidAt,
                         String orderType, String tableName, String customerName, List<Item> items,
                         BigDecimal subtotal, String voucherCode, BigDecimal discount, BigDecimal total,
                         String paymentMethod) {
    public record Item(String name, int quantity, BigDecimal unitPrice, BigDecimal total) {}
}
