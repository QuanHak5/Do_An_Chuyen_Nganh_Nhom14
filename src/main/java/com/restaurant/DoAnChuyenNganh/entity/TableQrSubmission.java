package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Entity
@Table(name = "table_qr_submissions", uniqueConstraints =
        @UniqueConstraint(name = "uk_qr_submission_key", columnNames = {"session_id", "request_key"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TableQrSubmission {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "session_id", nullable = false)
    private Long sessionId;
    @Column(name = "request_key", length = 36, nullable = false)
    private String requestKey;
    @Column(name = "payload_hash", length = 64, nullable = false)
    private String payloadHash;
    @Column(name = "order_id", nullable = false)
    private Integer orderId;
    @Column(name = "added_quantity", nullable = false)
    private int addedQuantity;
    @Column(name = "order_total", precision = 15, scale = 2, nullable = false)
    private BigDecimal orderTotal;

    public TableQrSubmission(Long sessionId, String requestKey, String payloadHash, Integer orderId,
                             int addedQuantity, BigDecimal orderTotal) {
        this.sessionId = sessionId;
        this.requestKey = requestKey;
        this.payloadHash = payloadHash;
        this.orderId = orderId;
        this.addedQuantity = addedQuantity;
        this.orderTotal = orderTotal;
    }
}
