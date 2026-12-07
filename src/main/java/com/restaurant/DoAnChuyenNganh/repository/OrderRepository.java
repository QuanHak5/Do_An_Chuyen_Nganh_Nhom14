package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Integer> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findLockedById(@Param("id") Integer id);

    @Query("select t.id from Order o left join o.diningTable t where o.id = :id")
    Optional<Integer> findTableIdById(@Param("id") Integer id);

    
    // Tìm đơn hàng chưa thanh toán của một bàn cụ thể
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findFirstByDiningTableIdAndStatusIn(Integer tableId, List<OrderStatus> statuses);

    // Lịch sử đơn hàng của 1 Account cụ thể (dùng cho getMyOrders)
    List<Order> findByCustomerUsername(String username);

    // TÌM ĐƠN HÀNG ĐƯỢC PHÂN CÔNG CHO TÀI XẾ
    List<Order> findByDriverUsername(String username);
}
