package com.restaurant.DoAnChuyenNganh.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class TableQrDto {
    private TableQrDto() {}

    public record OperatorSession(String tableName, String state, String token, OffsetDateTime expiresAt, String pin) {}
    public record PublicSession(String tableName, String state, OffsetDateTime expiresAt) {}
    public record VerifyRequest(String pin) {}
    public record CartRequest(String pin, UUID requestKey, List<OrderRequest.ItemRequest> items) {}
    public record CartResult(Integer orderId, int addedQuantity, BigDecimal orderTotal) {}
}
