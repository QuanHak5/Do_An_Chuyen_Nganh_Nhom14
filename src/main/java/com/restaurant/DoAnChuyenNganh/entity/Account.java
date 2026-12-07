package com.restaurant.DoAnChuyenNganh.entity;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.entity.enums.RoleConverter;
import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "accounts")
public class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, unique = true)
    private String username;

    // SỬA: trước đây API /register trả nguyên object Account ra ngoài,
    // bao gồm cả password (dù đã bcrypt) -> lộ hash mật khẩu cho client.
    // WRITE_ONLY: vẫn cho phép nhận password khi client gửi lên (JSON -> Object),
    // nhưng KHÔNG BAO GIỜ trả password ra lại (Object -> JSON).
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(nullable = false)
    private String password;

    @Column(name = "full_name")
    private String fullName;

    @Column(name = "phone_number")
    private String phoneNumber;

    @Column(length = 120)
    private String email;

    @Column(name = "default_address", length = 255)
    private String defaultAddress;

    @Column(name = "default_lat")
    private Double defaultLat;

    @Column(name = "default_lng")
    private Double defaultLng;

    @Column(name = "default_location_note", length = 200)
    private String defaultLocationNote;

    @Column(name = "login_streak")
    private Integer loginStreak = 0;

    @Column(name = "last_checkin_date")
    private LocalDate lastCheckInDate;

    @Column(name = "loyalty_points")
    private Integer loyaltyPoints = 0;

    @Convert(converter = RoleConverter.class)
    @Column(nullable = false)
    private Role role = Role.CUSTOMER;

    // --- GETTER & SETTER ---
    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getDefaultAddress() { return defaultAddress; }
    public void setDefaultAddress(String defaultAddress) { this.defaultAddress = defaultAddress; }

    public Double getDefaultLat() { return defaultLat; }
    public void setDefaultLat(Double defaultLat) { this.defaultLat = defaultLat; }

    public Double getDefaultLng() { return defaultLng; }
    public void setDefaultLng(Double defaultLng) { this.defaultLng = defaultLng; }

    public String getDefaultLocationNote() { return defaultLocationNote; }
    public void setDefaultLocationNote(String defaultLocationNote) { this.defaultLocationNote = defaultLocationNote; }

    public Integer getLoginStreak() { return loginStreak != null ? loginStreak : 0; }
    public void setLoginStreak(Integer loginStreak) { this.loginStreak = loginStreak; }

    public LocalDate getLastCheckInDate() { return lastCheckInDate; }
    public void setLastCheckInDate(LocalDate lastCheckInDate) { this.lastCheckInDate = lastCheckInDate; }

    public Integer getLoyaltyPoints() { return loyaltyPoints != null ? loyaltyPoints : 0; }
    public void setLoyaltyPoints(Integer loyaltyPoints) { this.loyaltyPoints = loyaltyPoints; }

    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
}