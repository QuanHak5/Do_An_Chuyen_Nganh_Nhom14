package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.OrderChat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface OrderChatRepository extends JpaRepository<OrderChat, Integer> {
    // Lấy lịch sử chat của 1 đơn hàng, sắp theo thời gian gửi - dùng khi Frontend
    // load lại màn hình chat (chưa yêu cầu ở lượt này, nhưng cần sẵn cho sau)
    List<OrderChat> findByOrderIdOrderBySentAtAsc(Integer orderId);
}