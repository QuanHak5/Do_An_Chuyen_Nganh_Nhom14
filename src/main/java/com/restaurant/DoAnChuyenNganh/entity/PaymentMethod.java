package com.restaurant.DoAnChuyenNganh.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "payment_methods")
public class PaymentMethod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @Column(name = "method_type", nullable = false, length = 30)
    private String methodType; // MOMO, BANK, ZALOPAY

    @Column(name = "provider_name", nullable = false, length = 80)
    private String providerName;

    @Column(name = "account_label", nullable = false, length = 100)
    private String accountLabel;

    @Column(name = "masked_number", nullable = false, length = 50)
    private String maskedNumber;

    @Column(name = "is_default", nullable = false)
    private Boolean isDefault = false;

    @Column(name = "linked_at", nullable = false)
    private LocalDateTime linkedAt = LocalDateTime.now();

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }

    public Account getAccount() { return account; }
    public void setAccount(Account account) { this.account = account; }

    public String getMethodType() { return methodType; }
    public void setMethodType(String methodType) { this.methodType = methodType; }

    public String getProviderName() { return providerName; }
    public void setProviderName(String providerName) { this.providerName = providerName; }

    public String getAccountLabel() { return accountLabel; }
    public void setAccountLabel(String accountLabel) { this.accountLabel = accountLabel; }

    public String getMaskedNumber() { return maskedNumber; }
    public void setMaskedNumber(String maskedNumber) { this.maskedNumber = maskedNumber; }

    public Boolean getIsDefault() { return Boolean.TRUE.equals(isDefault); }
    public void setIsDefault(Boolean isDefault) { this.isDefault = Boolean.TRUE.equals(isDefault); }

    public LocalDateTime getLinkedAt() { return linkedAt; }
    public void setLinkedAt(LocalDateTime linkedAt) { this.linkedAt = linkedAt; }
}
