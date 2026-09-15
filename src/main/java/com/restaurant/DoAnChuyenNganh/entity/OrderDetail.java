package com.restaurant.DoAnChuyenNganh.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "order_details")
public class OrderDetail {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false)
    private Integer quantity; // Số lượng

    @Column(nullable = false)
    private Double price; // Giá tại thời điểm đặt (để đề phòng sau này món ăn tăng giá)

    // Liên kết với bảng Order
    @ManyToOne
    @JoinColumn(name = "order_id")
    private Order order;

    // Liên kết với bảng Product (Món ăn)
    @ManyToOne
    @JoinColumn(name = "product_id")
    private Product product;

    // --- GETTER / SETTER ---
    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }
    public Order getOrder() { return order; }
    public void setOrder(Order order) { this.order = order; }
    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }
}