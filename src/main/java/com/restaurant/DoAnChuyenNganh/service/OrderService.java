package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.OrderDetail;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class OrderService {

    @Autowired
    private OrderRepository orderRepository;

    // Lấy danh sách tất cả đơn hàng
    public List<Order> getAllOrders() {
        return orderRepository.findAll();
    }

    // Tạo mới một đơn hàng (Lưu Đơn hàng + Lưu luôn Chi tiết món)
    public Order createOrder(Order order) {
        // Kiểm tra xem đơn hàng có danh sách món ăn không
        if (order.getOrderDetails() != null) {
            // Duyệt qua từng món ăn và gắn nó vào đơn hàng này
            for (OrderDetail detail : order.getOrderDetails()) {
                detail.setOrder(order);
            }
        }
        // Hàm save này sẽ tự động lưu cả Order và các OrderDetail bên trong 
        // nhờ thuộc tính CascadeType.ALL mà chúng ta đã cài đặt ở Entity
        return orderRepository.save(order);
    }

    // Cập nhật đơn hàng
    public Order updateOrder(Order order) {
        return orderRepository.save(order);
    }

    // Xóa đơn hàng
    public void deleteOrder(Integer id) {
        orderRepository.deleteById(id);
    }
}