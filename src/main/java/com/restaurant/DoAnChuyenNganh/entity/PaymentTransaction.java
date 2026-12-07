package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity @Table(name = "payment_transactions", indexes = @Index(name = "idx_payment_order_status", columnList = "order_id,status,expires_at"))
@Getter @Setter
public class PaymentTransaction {
    public enum Status { PENDING, SUCCESS, FAILED }
    @Id @Column(length = 32) private String reference;
    @ManyToOne(optional = false, fetch = FetchType.LAZY) @JoinColumn(name = "order_id") private Order order;
    @Column(nullable = false, precision = 15, scale = 2) private BigDecimal amount;
    @Column(nullable = false) private LocalDateTime createdAt;
    @Column(name = "expires_at", nullable = false) private LocalDateTime expiresAt;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private Status status = Status.PENDING;
    @Column(unique = true) private String gatewayTransactionNo;
    private LocalDateTime paidAt;
}
