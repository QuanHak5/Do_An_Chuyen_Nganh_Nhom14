package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "table_qr_sessions", uniqueConstraints = {
        @UniqueConstraint(name = "uk_qr_table_active", columnNames = {"table_id", "active_marker"}),
        @UniqueConstraint(name = "uk_qr_public_token", columnNames = "public_token")
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TableQrSession {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "table_id", nullable = false)
    private Integer tableId;
    @Column(name = "public_token", length = 36, nullable = false)
    private String publicToken;
    @Column(name = "pin_hash", length = 60, nullable = false)
    private String pinHash;
    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;
    @Column(name = "active_marker")
    private Integer activeMarker = 1;
    @Setter @Column(name = "order_id")
    private Integer orderId;
    @Column(name = "window_started_at")
    private LocalDateTime windowStartedAt;
    @Column(name = "attempts", nullable = false)
    private int attempts;
    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;

    public TableQrSession(Integer tableId, String publicToken, String pinHash, LocalDateTime expiresAt, Integer orderId) {
        this.tableId = tableId;
        this.publicToken = publicToken;
        this.pinHash = pinHash;
        this.expiresAt = expiresAt;
        this.orderId = orderId;
    }

    public boolean isActive(LocalDateTime now) {
        return activeMarker != null && expiresAt.isAfter(now);
    }

    public void close() {
        activeMarker = null;
    }

    public void refreshLimitWindow(LocalDateTime now) {
        if (windowStartedAt == null || !windowStartedAt.plusMinutes(1).isAfter(now)) {
            windowStartedAt = now;
            attempts = 0;
            failedAttempts = 0;
        }
    }

    public void recordAttempt(boolean correctPin) {
        attempts++;
        if (!correctPin) failedAttempts++;
    }
}
