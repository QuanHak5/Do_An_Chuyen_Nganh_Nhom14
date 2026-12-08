package com.restaurant.DoAnChuyenNganh.entity;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatusConverter;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "orders", indexes = @Index(name = "idx_orders_table_status", columnList = "table_id,status"))
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "order_time")
    private LocalDateTime orderTime = LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));

    @Convert(converter = OrderStatusConverter.class)
    @Column(nullable = false)
    private OrderStatus status = OrderStatus.PENDING;

    // --- CÁC TRƯỜNG HỖ TRỢ BÁN ONLINE ---
    @Enumerated(EnumType.STRING)
    @Column(name = "order_type", nullable = false)
    private OrderType orderType = OrderType.DINE_IN; // Mặc định là đơn tại quán
    
    @Column(name = "reservation_time")
    private LocalDateTime reservationTime;

    @Column(name = "customer_name")
    private String customerName;

    @Column(name = "customer_phone")
    private String customerPhone;

    @Column(name = "delivery_address")
    private String deliveryAddress;

    // Cho phép ID bàn bị trống (đơn giao hàng không cần bàn)
    @ManyToOne
    @JoinColumn(name = "table_id", nullable = true)
    private DiningTable diningTable;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL)
    
    private List<OrderDetail> orderDetails;

    // Liên kết với bảng Account để lưu thông tin Tài xế giao hàng
    @ManyToOne
    @JoinColumn(name = "driver_id", nullable = true)
    private Account driver;

    // Liên kết tới Account để biết CHÍNH XÁC ai sở hữu đơn - thay vì chỉ dựa
    // vào customerName (chuỗi text tự do, không đáng tin cậy).
    @ManyToOne
    @JoinColumn(name = "customer_id", nullable = true)
    private Account customer;

    @Column(length = 500)
    private String note;

    // SỬA: trước đây có CẢ "totalAmount" (mặc định 0.0, không hề được set ở đâu
    // trong OrderService) VÀ "totalPrice" (được set khi tạo đơn) -> 2 field trùng
    // ý nghĩa, "totalAmount" luôn = 0 trong DB gây nhầm lẫn khi đọc dữ liệu.
    // Giờ chỉ giữ lại 1 field duy nhất: totalPrice.
    @Column(name = "total_price", precision = 15, scale = 2)
    private BigDecimal totalPrice = BigDecimal.ZERO;

    @Column(name = "payment_completed")
    private Boolean paymentCompleted = false;

    @Column(name = "subtotal_price")
    private Double subtotalPrice;

    @Column(name = "discount_amount")
    private Double discountAmount = 0.0;

    @Column(name = "voucher_code", length = 40)
    private String voucherCode;

    @Column(name = "payment_method", length = 40)
    private String paymentMethod;

    @Transient
    private Integer loyaltyPointsEarned;

    // --- GETTER & SETTER ---
    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }

    public LocalDateTime getOrderTime() { return orderTime; }
    public void setOrderTime(LocalDateTime orderTime) { this.orderTime = orderTime; }

    public OrderStatus getStatus() { return status; }
    public void setStatus(OrderStatus status) {
        if (this.status == OrderStatus.PAID || status == OrderStatus.PAID) paymentCompleted = true;
        this.status = status;
    }
    public boolean isPaid() { return Boolean.TRUE.equals(paymentCompleted) || status == OrderStatus.PAID; }
    public void markPaid() { paymentCompleted = true; }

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

    public Account getCustomer() { return customer; }
    public void setCustomer(Account customer) { this.customer = customer; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }

    public BigDecimal getTotalPrice() { return totalPrice; }
    public void setTotalPrice(BigDecimal totalPrice) { this.totalPrice = totalPrice; }

    public Double getSubtotalPrice() { return subtotalPrice; }
    public void setSubtotalPrice(Double subtotalPrice) { this.subtotalPrice = subtotalPrice; }

    public Double getDiscountAmount() { return discountAmount != null ? discountAmount : 0.0; }
    public void setDiscountAmount(Double discountAmount) { this.discountAmount = discountAmount; }

    public String getVoucherCode() { return voucherCode; }
    public void setVoucherCode(String voucherCode) { this.voucherCode = voucherCode; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public Integer getLoyaltyPointsEarned() { return loyaltyPointsEarned; }
    public void setLoyaltyPointsEarned(Integer loyaltyPointsEarned) { this.loyaltyPointsEarned = loyaltyPointsEarned; }

    public LocalDateTime getReservationTime() { return reservationTime; }
    public void setReservationTime(LocalDateTime reservationTime) { this.reservationTime = reservationTime; }
}
