package com.restaurant.DoAnChuyenNganh.dto;

import com.restaurant.DoAnChuyenNganh.entity.LoyaltyTransaction;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record LoyaltyWalletResponse(int balance, long totalEarned, long totalSpent, int vndPerPoint,
                                    int vipCost, int page, boolean hasNext, List<Entry> transactions) {
    public record Entry(Long id, Integer orderId, LoyaltyTransaction.Type type, int pointsDelta,
                        BigDecimal paidAmount, OffsetDateTime createdAt) {}
}
