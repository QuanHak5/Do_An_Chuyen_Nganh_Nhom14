package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.OrderDetail;
import com.restaurant.DoAnChuyenNganh.entity.Product;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import com.restaurant.DoAnChuyenNganh.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class OrderService {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private AccountRepository accountRepository; // Thêm repo này để tìm tài xế

    // Lấy danh sách tất cả đơn hàng
    public List<Order> getAllOrders() {
        return orderRepository.findAll();
    }

    // Tạo mới một đơn hàng sử dụng DTO
    public Order createOrder(OrderRequest request) {
        Order order = new Order();
        order.setNote(request.getNote());
        
        double totalPrice = 0.0;
        List<OrderDetail> details = new ArrayList<>();

        if (request.getItems() != null) {
            for (OrderRequest.ItemRequest item : request.getItems()) {
                Product product = productRepository.findById(item.getProductId())
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm ID: " + item.getProductId()));

                OrderDetail detail = new OrderDetail();
                detail.setOrder(order);
                detail.setProduct(product);
                detail.setQuantity(item.getQuantity());
                detail.setPrice(product.getPrice().doubleValue());

                totalPrice += (product.getPrice().doubleValue() * item.getQuantity());
                details.add(detail);
            }
        }

        order.setTotalPrice(totalPrice);
        order.setOrderDetails(details);

        return orderRepository.save(order);
    }

    // Cập nhật đơn hàng chung
    public Order updateOrder(Order order) {
        return orderRepository.save(order);
    }

    // Xóa đơn hàng
    public void deleteOrder(Integer id) {
        orderRepository.deleteById(id);
    }

    // --- CÁC HÀM MỚI BỔ SUNG CHO TÀI XẾ & TRẠNG THÁI ---

    // 1. Cập nhật trạng thái đơn hàng
    public Order updateOrderStatus(Integer orderId, OrderStatus newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));
        
        order.setStatus(newStatus);
        return orderRepository.save(order);
    }

    // 2. Phân công tài xế giao đơn hàng
    public Order assignDriverToOrder(Integer orderId, Integer driverId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));
        
        Account driver = accountRepository.findById(driverId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài xế mã: " + driverId));

        // Kiểm tra xem tài khoản này có phải là DRIVER hay không
        if (!driver.getRole().name().equals("DRIVER")) {
            throw new RuntimeException("Tài khoản này không phải là Tài xế!");
        }

        order.setDriver(driver);
        order.setStatus(OrderStatus.DELIVERING); // Tự động đổi trạng thái thành Đang giao

        return orderRepository.save(order);
    }
    // 3. Tài xế xác nhận giao hàng thành công
    public Order confirmDelivery(Integer orderId, Integer driverId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));
        
        // Kiểm tra xem đơn hàng đã có tài xế chưa
        if (order.getDriver() == null) {
            throw new RuntimeException("Đơn hàng này chưa được phân công cho tài xế nào!");
        }

        // Kiểm tra xem người đang bấm xác nhận có đúng là tài xế của đơn này không
        if (!order.getDriver().getId().equals(driverId)) {
            throw new RuntimeException("Bạn không có quyền xác nhận đơn hàng của người khác!");
        }

        // Đổi trạng thái thành Đã giao hàng
        order.setStatus(OrderStatus.DELIVERED);
        return orderRepository.save(order);
    }
}