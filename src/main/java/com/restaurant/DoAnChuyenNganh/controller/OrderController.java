package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.service.OrderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @Autowired
    private OrderService orderService;

    // API Lấy danh sách toàn bộ đơn hàng
    @GetMapping
    public List<Order> getAllOrders() {
        return orderService.getAllOrders();
    }

    // API Đặt hàng (Lên đơn)
    @PostMapping
    public Order createOrder(@RequestBody OrderRequest request) {
        return orderService.createOrder(request);
    }

    // API Cập nhật trạng thái đơn hàng
    @PutMapping("/{id}/status")
    public Order updateOrderStatus(@PathVariable Integer id, @RequestParam OrderStatus status) {
        return orderService.updateOrderStatus(id, status);
    }

    // API Phân công tài xế
    @PutMapping("/{id}/assign-driver")
    public Order assignDriver(@PathVariable Integer id, @RequestParam Integer driverId) {
        return orderService.assignDriverToOrder(id, driverId);
    }
    // API Tài xế xác nhận giao hàng thành công
    @PutMapping("/{id}/delivered")
    public Order confirmDelivery(@PathVariable Integer id, @RequestParam Integer driverId) {
        return orderService.confirmDelivery(id, driverId);
    }
}