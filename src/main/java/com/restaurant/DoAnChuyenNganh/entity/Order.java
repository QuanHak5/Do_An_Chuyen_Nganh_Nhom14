package com.restaurant.DoAnChuyenNganh.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "order_time")
    private LocalDateTime orderTime = LocalDateTime.now();

    @Column(name = "total_amount")
    private Double totalAmount = 0.0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderStatus status = OrderStatus.PENDING;

    // --- CÁC TRƯỜNG MỚI ĐỂ HỖ TRỢ BÁN ONLINE ---
    @Enumerated(EnumType.STRING)
    @Column(name = "order_type", nullable = false)
    private OrderType orderType = OrderType.DINE_IN; // Mặc định là đơn tại quán

    @Column(name = "customer_name")
    private String customerName; // Tên khách hàng (cho đơn online)

    @Column(name = "customer_phone")
    private String customerPhone; // Số điện thoại (cho đơn online)

    @Column(name = "delivery_address")
    private String deliveryAddress; // Địa chỉ giao hàng (cho đơn online)

    // --- SỬA ĐỔI: Cho phép ID bàn bị trống (nullable = true) ---
    @ManyToOne
    @JoinColumn(name = "table_id", nullable = true)
    private DiningTable diningTable;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    @JsonIgnore
    private List<OrderDetail> orderDetails;
    // Liên kết với bảng Account để lưu thông tin Tài xế giao hàng
    @ManyToOne
    @JoinColumn(name = "driver_id", nullable = true)
    private Account driver;
    @Column(length = 500) // Cho phép ghi chú dài tối đa 500 ký tự
    private String note;
    private Double totalPrice;

    // --- GETTER & SETTER ---
    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    
    public LocalDateTime getOrderTime() { return orderTime; }
    public void setOrderTime(LocalDateTime orderTime) { this.orderTime = orderTime; }
    
    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }
    
    public OrderStatus getStatus() { return status; }
    public void setStatus(OrderStatus status) { this.status = status; }

    public OrderType getOrderType() { return orderType; }
    public void setOrderType(OrderType orderType) { this.orderType = orderType; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }

    public String getDeliveryAddress() { return deliveryAddress; }
    public void setDeliveryAddress(String deliveryAddress) { this.deliveryAddress = deliveryAddress; }

    public DiningTable getDiningTable() { return diningTable; }
    public void setDiningTable(DiningTable diningTable) { this.diningTable = diningTable; }
    
    public List<OrderDetail> getOrderDetails() { return orderDetails; }
    public void setOrderDetails(List<OrderDetail> orderDetails) { this.orderDetails = orderDetails; }
    public Account getDriver() { return driver; }
    public void setDriver(Account driver) { this.driver = driver; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Double getTotalPrice() { return totalPrice; }
    public void setTotalPrice(Double totalPrice) { this.totalPrice = totalPrice; }
}