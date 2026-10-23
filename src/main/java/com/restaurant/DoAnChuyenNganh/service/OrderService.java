package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.enums.*;
import com.restaurant.DoAnChuyenNganh.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

@Service
public class OrderService {

    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private ProductRepository productRepository;
    @Autowired
    private AccountRepository accountRepository; 
    @Autowired
    private DiningTableRepository diningTableRepository; 

    // Tiêm công cụ gửi tin nhắn WebSocket
    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    // Hàm phát sóng tín hiệu cập nhật giao diện
    private void notifyFrontend() {
        messagingTemplate.convertAndSend("/topic/orders", "REFRESH");
    }

    public List<Order> getAllOrders() {
        String currentUsername = SecurityUtils.getCurrentUsername();
        Account currentUser = accountRepository.findByUsername(currentUsername);

        if (currentUser != null && currentUser.getRole() == Role.DRIVER) {
            return orderRepository.findByDriverUsername(currentUsername);
        }
        return orderRepository.findAll();
    }

    @Transactional 
    public Order createOrder(OrderRequest request) {
        Order order = null;

        if (request.getOrderType() == OrderType.DINE_IN && request.getTableId() != null) {
            List<OrderStatus> activeStatuses = Arrays.asList(OrderStatus.PENDING, OrderStatus.COOKING, OrderStatus.SERVED);
            Optional<Order> existingOrder = orderRepository.findFirstByDiningTableIdAndStatusIn(request.getTableId(), activeStatuses);
            if (existingOrder.isPresent()) {
                order = existingOrder.get(); 
            }
        }

        if (order == null) {
            order = new Order();
            order.setOrderType(request.getOrderType() != null ? request.getOrderType() : OrderType.DINE_IN);
            order.setNote(request.getNote());
            order.setCustomerName(request.getCustomerName());
            order.setCustomerPhone(request.getCustomerPhone());
            order.setDeliveryAddress(request.getDeliveryAddress());
            order.setTotalPrice(0.0);
            order.setOrderDetails(new ArrayList<>());

            String currentUsername = SecurityUtils.getCurrentUsername();
            Account currentAccount = accountRepository.findByUsername(currentUsername);
            order.setCustomer(currentAccount);

            if (request.getTableId() != null) {
                DiningTable table = diningTableRepository.findById(request.getTableId())
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + request.getTableId()));
                order.setDiningTable(table);
            }
        }

        if (request.getItems() != null) {
            for (OrderRequest.ItemRequest item : request.getItems()) {
                if (item.getQuantity() <= 0) {
                    throw new RuntimeException("Số lượng món ăn phải lớn hơn 0");
                }
                Product product = productRepository.findById(item.getProductId())
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm ID: " + item.getProductId()));

                OrderDetail detail = new OrderDetail();
                detail.setOrder(order);
                detail.setProduct(product);
                detail.setQuantity(item.getQuantity());
                detail.setPrice(product.getPrice().doubleValue());

                order.getOrderDetails().add(detail);
                order.setTotalPrice(order.getTotalPrice() + (product.getPrice().doubleValue() * item.getQuantity()));
            }
        }
        
        Order savedOrder = orderRepository.save(order);
        notifyFrontend(); // Báo cập nhật
        return savedOrder;
    }

    public List<Order> getMyOrders() {
        String currentUsername = SecurityUtils.getCurrentUsername();
        return orderRepository.findByCustomerUsername(currentUsername);
    }

    public Page<Order> getAllOrdersForAdmin(Pageable pageable) {
        return orderRepository.findAll(pageable);
    }

    public Order updateOrder(Order order) {
        Order savedOrder = orderRepository.save(order);
        notifyFrontend();
        return savedOrder;
    }

    public void deleteOrder(Integer id) {
        orderRepository.deleteById(id);
        notifyFrontend();
    }

    public Order updateOrderStatus(Integer orderId, OrderStatus newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));
        order.setStatus(newStatus);
        Order savedOrder = orderRepository.save(order);
        notifyFrontend();
        return savedOrder;
    }

    public Order assignDriverToOrder(Integer orderId, Integer driverId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));
        Account driver = accountRepository.findById(driverId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài xế mã: " + driverId));

        if (driver.getRole() != Role.DRIVER) {
            throw new RuntimeException("Tài khoản này không phải là Tài xế!");
        }
        order.setDriver(driver);
        order.setStatus(OrderStatus.DELIVERING);
        Order savedOrder = orderRepository.save(order);
        notifyFrontend();
        return savedOrder;
    }

    public Order confirmDelivery(Integer orderId, Integer driverId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));

        if (order.getDriver() == null) {
            throw new RuntimeException("Đơn hàng này chưa được phân công!");
        }
        if (!order.getDriver().getId().equals(driverId)) {
            throw new RuntimeException("Bạn không có quyền xác nhận đơn hàng của người khác!");
        }
        order.setStatus(OrderStatus.DELIVERED);
        Order savedOrder = orderRepository.save(order);
        notifyFrontend();
        return savedOrder;
    }
    public List<Order> getCustomerOrders() {
        String currentUsername = SecurityUtils.getCurrentUsername();
        return orderRepository.findByCustomerUsername(currentUsername);
    }
    public Order payOrderWithCash(Integer orderId) {
    // 1. Tìm đơn hàng
    Order order = orderRepository.findById(orderId)
            .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã #" + orderId));

    // 2. Cập nhật trạng thái thành Đã thanh toán bằng chuẩn Enum
    order.setStatus(OrderStatus.PAID); 

    // 3. Lưu sự thay đổi xuống Database
    return orderRepository.save(order);
}
}