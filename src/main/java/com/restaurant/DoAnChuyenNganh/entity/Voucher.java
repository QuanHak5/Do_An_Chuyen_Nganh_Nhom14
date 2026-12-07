package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "vouchers")
public class Voucher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, unique = true, length = 40)
    private String code;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 255)
    private String description;

    @Column(name = "discount_type", nullable = false, length = 20)
    private String discountType; // PERCENT hoặc FIXED

    @Column(name = "discount_value", nullable = false)
    private Double discountValue = 0.0;

    @Column(name = "max_discount")
    private Double maxDiscount;

    @Column(name = "min_order_value", nullable = false)
    private Double minOrderValue = 0.0;

    @Column(name = "event_tag", length = 30)
    private String eventTag;

    @Column(name = "is_active", nullable = false)
    private Boolean active = true;

    @Column(name = "expiry_date")
    private LocalDateTime expiryDate;

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getDiscountType() { return discountType; }
    public void setDiscountType(String discountType) { this.discountType = discountType; }

    public Double getDiscountValue() { return discountValue != null ? discountValue : 0.0; }
    public void setDiscountValue(Double discountValue) { this.discountValue = discountValue; }

    public Double getMaxDiscount() { return maxDiscount; }
    public void setMaxDiscount(Double maxDiscount) { this.maxDiscount = maxDiscount; }

    public Double getMinOrderValue() { return minOrderValue != null ? minOrderValue : 0.0; }
    public void setMinOrderValue(Double minOrderValue) { this.minOrderValue = minOrderValue; }

    public String getEventTag() { return eventTag; }
    public void setEventTag(String eventTag) { this.eventTag = eventTag; }

    public Boolean getActive() { return Boolean.TRUE.equals(active); }
    public void setActive(Boolean active) { this.active = Boolean.TRUE.equals(active); }

    public LocalDateTime getExpiryDate() { return expiryDate; }
    public void setExpiryDate(LocalDateTime expiryDate) { this.expiryDate = expiryDate; }
}
