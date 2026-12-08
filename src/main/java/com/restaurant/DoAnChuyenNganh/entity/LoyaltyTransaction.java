package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "loyalty_transactions",
        uniqueConstraints = @UniqueConstraint(name = "uk_loyalty_order_type", columnNames = {"order_id", "transaction_type"}),
        indexes = @Index(name = "idx_loyalty_account_id", columnList = "account_id,id"))
public class LoyaltyTransaction {
    public enum Type { EARN, REDEEM }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", foreignKey = @ForeignKey(name = "fk_loyalty_account"))
    private Account account;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", foreignKey = @ForeignKey(name = "fk_loyalty_order"))
    private Order order;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "transaction_type", nullable = false, length = 16)
    private Type type;

    @Column(name = "points_delta", nullable = false)
    private int delta;

    @Column(name = "paid_amount", precision = 15, scale = 2)
    private BigDecimal paidAmount;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    protected LoyaltyTransaction() {}

    public LoyaltyTransaction(Account account, Order order, Type type, int delta,
                              BigDecimal paidAmount, LocalDateTime createdAt) {
        this.account = account;
        this.order = order;
        this.type = type;
        this.delta = delta;
        this.paidAmount = paidAmount;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public Order getOrder() { return order; }
    public Type getType() { return type; }
    public int getDelta() { return delta; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
