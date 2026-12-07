package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.service.OrderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

// THAY THẾ file cũ. SecurityConfig KHÔNG cần sửa: /api/admin/orders/** đã rơi vào
// anyRequest().authenticated() + @PreAuthorize(ADMIN, STAFF) ở cấp class.
@RestController
@RequestMapping("/api/admin/orders")
@PreAuthorize("hasAnyAuthority('ADMIN', 'STAFF')")
public class AdminOrderController {

    @Autowired
    private OrderService orderService;

    @GetMapping
    public ResponseEntity<Page<Order>> getAllOrders(Pageable pageable) {
        return ResponseEntity.ok(orderService.getAllOrdersForAdmin(pageable));
    }

    // PUT /api/admin/orders/{id}/status?status=CANCELLED  -> hủy đơn + giải phóng bàn
    @PutMapping("/{id}/status")
    public ResponseEntity<?> updateStatus(@PathVariable Integer id, @RequestParam OrderStatus status) {
        try {
            return ResponseEntity.ok(orderService.updateOrderStatus(id, status));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // PUT /api/admin/orders/{id}/assign-table?tableId=3  -> xếp bàn cho đơn đặt bàn online
    @PutMapping("/{id}/assign-table")
    public ResponseEntity<?> assignTable(@PathVariable Integer id, @RequestParam Integer tableId) {
        try {
            return ResponseEntity.ok(orderService.assignTableToReservation(id, tableId));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // PUT /api/admin/orders/{id}/check-in  -> khách đã đến
    @PutMapping("/{id}/check-in")
    public ResponseEntity<?> checkIn(@PathVariable Integer id) {
        try {
            return ResponseEntity.ok(orderService.checkInReservation(id));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
