package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.service.OrderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @Autowired
    private OrderService orderService;

    @PreAuthorize("hasAuthority('CUSTOMER')")
    @GetMapping("/customer")
    public ResponseEntity<List<Order>> getCustomerOrders() {
        return ResponseEntity.ok(orderService.getCustomerOrders());
    }

    @PreAuthorize("hasAnyAuthority('CUSTOMER', 'ADMIN', 'STAFF')")
    @PostMapping
    public ResponseEntity<?> createOrder(@RequestBody OrderRequest request) {
        try {
            Order order = orderService.createOrder(request);
            return ResponseEntity.status(HttpStatus.CREATED).body(order);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // Khách tự hủy đặt bàn (phải hủy trước giờ hẹn >= 1 giờ - kiểm tra ở OrderService)
    @PreAuthorize("hasAuthority('CUSTOMER')")
    @PutMapping("/{id}/cancel-reservation")
    public ResponseEntity<?> cancelMyReservation(@PathVariable Integer id) {
        try {
            return ResponseEntity.ok(orderService.cancelReservationByCustomer(id));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PreAuthorize("hasAnyAuthority('ADMIN', 'STAFF', 'DRIVER')")
    @GetMapping
    public List<Order> getAllOrders() {
        return orderService.getAllOrders();
    }

    @PreAuthorize("hasAnyAuthority('ADMIN', 'STAFF')")
    @PutMapping("/{id}/assign-driver")
    public Order assignDriver(@PathVariable Integer id, @RequestParam Integer driverId) {
        return orderService.assignDriverToOrder(id, driverId);
    }

    @PreAuthorize("hasAuthority('DRIVER')")
    @PutMapping("/{id}/delivered")
    public Order confirmDelivery(@PathVariable Integer id) {
        return orderService.confirmDelivery(id);
    }
    @PreAuthorize("hasAnyAuthority('ADMIN', 'STAFF')")
    @PutMapping("/{id}/pay-cash")
    public ResponseEntity<?> payOrderWithCash(@PathVariable Integer id,
                                              @RequestParam(required = false) BigDecimal expectedTotal) {
        try {
            Order order = orderService.payOrderWithCash(id, expectedTotal);
            return ResponseEntity.ok(order);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body("Lỗi thanh toán: " + e.getMessage());
        }
    }
}
