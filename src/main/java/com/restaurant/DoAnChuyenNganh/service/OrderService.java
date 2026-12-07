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

import java.time.Duration;
import java.time.LocalDateTime;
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
    @Autowired
    private VoucherService voucherService;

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
        OrderType type = request.getOrderType() != null ? request.getOrderType() : OrderType.DINE_IN;
        List<OrderStatus> activeStatuses = Arrays.asList(OrderStatus.PENDING, OrderStatus.COOKING, OrderStatus.SERVED);

        // Kiểm tra dữ liệu riêng cho đơn đặt bàn (tên, SĐT, giờ hẹn, bàn có đặt được không)
        if (type == OrderType.RESERVATION) {
            validateReservationRequest(request, activeStatuses);
        }

        Order order = null;

        if (type == OrderType.DINE_IN && request.getTableId() != null) {
            Optional<Order> existingOrder =
                    orderRepository.findFirstByDiningTableIdAndStatusIn(request.getTableId(), activeStatuses);
            if (existingOrder.isPresent()) {
                order = existingOrder.get();
            }
        }

        if (order == null) {
            order = new Order();
            order.setOrderType(type);
            order.setNote(request.getNote());
            order.setCustomerName(request.getCustomerName());
            order.setCustomerPhone(request.getCustomerPhone());
            order.setDeliveryAddress(request.getDeliveryAddress());
            order.setPaymentMethod(request.getPaymentMethod());
            order.setTotalPrice(0.0);
            order.setOrderDetails(new ArrayList<>());

            String currentUsername = SecurityUtils.getCurrentUsername();
            Account currentAccount = accountRepository.findByUsername(currentUsername);
            // Nhân viên đặt hộ khách qua điện thoại -> KHÔNG gán đơn cho tài khoản nhân viên.
            if (type != OrderType.RESERVATION
                    || (currentAccount != null && currentAccount.getRole() == Role.CUSTOMER)) {
                order.setCustomer(currentAccount);
            }

            // Lưu giờ hẹn NGAY CẢ KHI chưa có bàn (khách đặt online)
            if (type == OrderType.RESERVATION) {
                order.setReservationTime(request.getReservationTime());
            }

            if (request.getTableId() != null) {
                DiningTable table = diningTableRepository.findById(request.getTableId())
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + request.getTableId()));
                order.setDiningTable(table);

                if (type == OrderType.DINE_IN) {
                    table.setStatus(TableStatus.OCCUPIED);
                    diningTableRepository.save(table);
                } else if (type == OrderType.RESERVATION) {
                    table.setStatus(TableStatus.RESERVED);
                    diningTableRepository.save(table);
                }
            }
        }

        if (request.getItems() != null) {
            for (OrderRequest.ItemRequest item : request.getItems()) {
                if (item.getQuantity() == null || item.getQuantity() <= 0) {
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

        if (request.getVoucherCode() != null && !request.getVoucherCode().isBlank() && savedOrder.getCustomer() != null) {
            double subtotal = savedOrder.getTotalPrice() != null ? savedOrder.getTotalPrice() : 0.0;
            String cleanCode = request.getVoucherCode().trim().toUpperCase();
            double discount = voucherService.consumeVoucherForOrder(
                    savedOrder.getCustomer(), cleanCode, subtotal, savedOrder.getId());
            savedOrder.setSubtotalPrice(subtotal);
            savedOrder.setDiscountAmount(discount);
            savedOrder.setVoucherCode(cleanCode);
            savedOrder.setTotalPrice(Math.max(0.0, subtotal - discount));
            savedOrder = orderRepository.save(savedOrder);
        }

        notifyFrontend();
        return savedOrder;
    }

    private void validateReservationRequest(OrderRequest request, List<OrderStatus> activeStatuses) {
        if (request.getCustomerName() == null || request.getCustomerName().isBlank()) {
            throw new RuntimeException("Vui lòng nhập tên khách đặt bàn.");
        }
        if (request.getCustomerPhone() == null || request.getCustomerPhone().isBlank()) {
            throw new RuntimeException("Vui lòng nhập số điện thoại khách đặt bàn.");
        }
        if (request.getReservationTime() == null) {
            throw new RuntimeException("Vui lòng chọn giờ hẹn.");
        }
        if (request.getReservationTime().isBefore(LocalDateTime.now().minusMinutes(5))) {
            throw new RuntimeException("Giờ hẹn phải ở trong tương lai.");
        }
        if (request.getTableId() != null) {
            ensureTableIsBookable(request.getTableId(), activeStatuses);
        }
    }

    // Bàn chỉ đặt được khi không có đơn đang xử lý và chưa bị đặt trước
    private void ensureTableIsBookable(Integer tableId, List<OrderStatus> activeStatuses) {
        DiningTable table = diningTableRepository.findById(tableId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));
        boolean hasActiveOrder =
                orderRepository.findFirstByDiningTableIdAndStatusIn(tableId, activeStatuses).isPresent();
        if (hasActiveOrder || table.getStatus() == TableStatus.RESERVED) {
            throw new RuntimeException("\"" + table.getName() + "\" đang có khách hoặc đã được đặt trước.");
        }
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

    // Cập nhật trạng thái đơn; HỦY đơn sẽ giải phóng bàn về AVAILABLE
    @Transactional
    public Order updateOrderStatus(Integer orderId, OrderStatus newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));

        if (order.getStatus() == OrderStatus.PAID && newStatus == OrderStatus.CANCELLED) {
            throw new RuntimeException("Đơn #" + orderId + " đã thanh toán, không thể hủy.");
        }

        order.setStatus(newStatus);

        // HỦY ĐƠN -> trả bàn về AVAILABLE (đơn giao hàng không có bàn nên bỏ qua)
        if (newStatus == OrderStatus.CANCELLED && order.getDiningTable() != null) {
            DiningTable table = order.getDiningTable();
            table.setStatus(TableStatus.AVAILABLE);
            diningTableRepository.save(table);
        }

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

        // FIX BUG 1: Giải phóng bàn khi đã thanh toán xong
        if (order.getDiningTable() != null) {
            DiningTable table = order.getDiningTable();
            table.setStatus(TableStatus.AVAILABLE);
            diningTableRepository.save(table);
        }

        // 3. Lưu sự thay đổi xuống Database
        return orderRepository.save(order);
    }

    // MỚI: xếp bàn cho đơn đặt bàn ONLINE (khách chưa chọn bàn)
    @Transactional
    public Order assignTableToReservation(Integer orderId, Integer tableId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));

        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING) {
            throw new RuntimeException("Chỉ xếp bàn được cho đơn đặt bàn đang chờ.");
        }
        if (order.getDiningTable() != null) {
            throw new RuntimeException("Đơn này đã được xếp bàn rồi.");
        }

        List<OrderStatus> activeStatuses = Arrays.asList(OrderStatus.PENDING, OrderStatus.COOKING, OrderStatus.SERVED);
        ensureTableIsBookable(tableId, activeStatuses);

        DiningTable table = diningTableRepository.findById(tableId).get();
        table.setStatus(TableStatus.RESERVED);
        diningTableRepository.save(table);

        order.setDiningTable(table);
        Order saved = orderRepository.save(order);
        notifyFrontend();
        return saved;
    }

    // MỚI: khách đã đến -> chuyển RESERVATION thành DINE_IN, bàn thành OCCUPIED
    // (sau bước này đơn hoạt động như đơn tại bàn bình thường: thêm món, thanh toán...)
    @Transactional
    public Order checkInReservation(Integer orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));

        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING) {
            throw new RuntimeException("Đơn này không phải đơn đặt bàn đang chờ.");
        }
        if (order.getDiningTable() == null) {
            throw new RuntimeException("Đơn chưa được xếp bàn, hãy xếp bàn trước khi check-in.");
        }

        order.setOrderType(OrderType.DINE_IN);
        DiningTable table = order.getDiningTable();
        table.setStatus(TableStatus.OCCUPIED);
        diningTableRepository.save(table);

        Order saved = orderRepository.save(order);
        notifyFrontend();
        return saved;
    }

    // Hạn chót hủy: phải còn ít nhất bằng ngần này phút trước giờ hẹn
    private static final long CUSTOMER_CANCEL_DEADLINE_MINUTES = 60;

    @Transactional
    public Order cancelReservationByCustomer(Integer orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng mã: " + orderId));

        // 1. Chỉ chủ đơn mới được hủy (không tin tham số từ client, lấy từ JWT)
        String currentUsername = SecurityUtils.getCurrentUsername();
        if (order.getCustomer() == null || !order.getCustomer().getUsername().equals(currentUsername)) {
            throw new RuntimeException("Bạn không có quyền hủy đơn này.");
        }

        // 2. Chỉ hủy được đơn đặt bàn còn đang chờ (chưa check-in, chưa hủy, chưa thanh toán)
        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING) {
            throw new RuntimeException("Chỉ có thể hủy đơn đặt bàn đang chờ khách đến.");
        }

        // 3. Quy tắc 1 giờ
        if (order.getReservationTime() == null) {
            throw new RuntimeException("Đơn không có giờ hẹn, vui lòng liên hệ nhà hàng để hủy.");
        }
        long minutesLeft = Duration.between(LocalDateTime.now(), order.getReservationTime()).toMinutes();
        if (minutesLeft < CUSTOMER_CANCEL_DEADLINE_MINUTES) {
            throw new RuntimeException(
                "Đã quá hạn hủy online: cần hủy trước giờ hẹn ít nhất 1 giờ. Vui lòng gọi nhà hàng để được hỗ trợ.");
        }

        // 4. Hủy + giải phóng bàn (nếu nhân viên đã xếp bàn)
        order.setStatus(OrderStatus.CANCELLED);
        if (order.getDiningTable() != null) {
            DiningTable table = order.getDiningTable();
            table.setStatus(TableStatus.AVAILABLE);
            diningTableRepository.save(table);
        }

        Order saved = orderRepository.save(order);
        notifyFrontend();
        return saved;
    }
}
