package com.restaurant.DoAnChuyenNganh.entity.enums;

public enum OrderStatus {
    PENDING,    // Chờ xử lý / Mới đặt
    COOKING,    // Đang chế biến
    SERVED,     // Đã lên món
    PAID,       // Đã thanh toán
    CANCELLED,   // Đã hủy
    DELIVERING,  // Đang giao hàng
    DELIVERED   // Đã giao hàng
}