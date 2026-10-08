package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Integer> {
    
    // Tìm đơn hàng chưa thanh toán của một bàn cụ thể
    Optional<Order> findFirstByDiningTableIdAndStatusIn(Integer tableId, List<OrderStatus> statuses);

    // Lịch sử đơn hàng của 1 Account cụ thể (dùng cho getMyOrders)
    List<Order> findByCustomerUsername(String username);

    // TÌM ĐƠN HÀNG ĐƯỢC PHÂN CÔNG CHO TÀI XẾ
    List<Order> findByDriverUsername(String username);
}