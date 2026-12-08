package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.enums.*;
import com.restaurant.DoAnChuyenNganh.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class OrderService {
    private static final java.time.ZoneId ZONE = java.time.ZoneId.of("Asia/Ho_Chi_Minh");
    public static final List<OrderStatus> ACTIVE_STATUSES = List.of(OrderStatus.PENDING, OrderStatus.COOKING, OrderStatus.SERVED);
    @Autowired private OrderRepository orderRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private AccountRepository accountRepository;
    @Autowired private DiningTableRepository diningTableRepository;
    @Autowired private PaymentTransactionRepository payments;
    @Autowired private OrderAccessService access;
    @Autowired private VoucherService voucherService;
    @Autowired private LoyaltyService loyaltyService;
    @Autowired private TableQrSessionRepository qrSessions;
    @Autowired private SimpMessagingTemplate messagingTemplate;

    private Account currentAccount() { return access.requireAccount(SecurityUtils.getCurrentUsername()); }
    private void requireOperator() {
        Role role = currentAccount().getRole();
        if (role != Role.ADMIN && role != Role.STAFF) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Chỉ nhân viên được thao tác.");
    }
    private IllegalArgumentException invalid(String message) { return new IllegalArgumentException(message); }

    public void notifyFrontend() {
        Runnable send = () -> messagingTemplate.convertAndSend("/topic/orders", "REFRESH");
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { send.run(); }
            });
        } else send.run();
    }

    // All mutations acquire table then order, so adding dishes and settling cannot race.
    @Transactional
    public Order lockForUpdate(Integer id) {
        orderRepository.findTableIdById(id).ifPresent(this::lockTable);
        return orderRepository.findLockedById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng."));
    }
    DiningTable lockTable(Integer id) {
        return diningTableRepository.findLockedById(id)
                .orElseThrow(() -> invalid("Không tìm thấy bàn."));
    }

    public List<Order> getAllOrders() {
        Account user = currentAccount();
        if (user.getRole() == Role.DRIVER) return orderRepository.findByDriverUsername(user.getUsername());
        requireOperator();
        return orderRepository.findAll();
    }
    public Page<Order> getAllOrdersForAdmin(Pageable pageable) { requireOperator(); return orderRepository.findAll(pageable); }
    @Transactional(readOnly = true)
    public List<Order> getCustomerOrders() {
        Account customer = currentAccount();
        List<Order> orders = orderRepository.findByCustomerUsername(customer.getUsername());
        loyaltyService.includeEarnedPoints(customer.getId(), orders);
        return orders;
    }

    @Transactional
    public Order createOrder(OrderRequest request) {
        Account user = currentAccount();
        OrderType type = request.getOrderType() == null ? OrderType.DINE_IN : request.getOrderType();
        String voucherCode = request.getVoucherCode();
        boolean hasVoucher = voucherCode != null && !voucherCode.isBlank();
        if (user.getRole() == Role.CUSTOMER) {
            if (type == OrderType.DINE_IN || request.getTableId() != null)
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Khách chỉ được đặt giao hàng hoặc đặt bàn online.");
        } else requireOperator();
        if (type != OrderType.RESERVATION && (request.getItems() == null || request.getItems().isEmpty()))
            throw invalid("Vui lòng chọn ít nhất một món.");
        if (hasVoucher && (type != OrderType.DELIVERY || user.getRole() != Role.CUSTOMER))
            throw invalid("Voucher chỉ áp dụng cho đơn giao hàng của khách hàng.");
        if (request.getPaymentMethod() != null && request.getPaymentMethod().length() > 40)
            throw invalid("Tên phương thức thanh toán quá dài.");
        if (request.getNote() != null && request.getNote().length() > 500) throw invalid("Ghi chú tối đa 500 ký tự.");
        if (type == OrderType.DELIVERY || type == OrderType.RESERVATION) {
            requireText(request.getCustomerName(), "Tên khách hàng", 100);
            requireText(request.getCustomerPhone(), "Số điện thoại", 20);
            if (!request.getCustomerPhone().matches("[+0-9 ()-]{8,20}")) throw invalid("Số điện thoại không hợp lệ.");
        }
        if (type == OrderType.DELIVERY) {
            requireText(request.getDeliveryAddress(), "Địa chỉ giao hàng", 255);
            if (request.getTableId() != null) throw invalid("Đơn giao hàng không có bàn.");
        }
        if (type == OrderType.DINE_IN && request.getTableId() == null) throw invalid("Vui lòng chọn bàn.");
        if (type == OrderType.RESERVATION && (request.getReservationTime() == null
                || !request.getReservationTime().isAfter(LocalDateTime.now(ZONE)))) throw invalid("Giờ hẹn phải ở trong tương lai.");

        DiningTable table = request.getTableId() == null ? null : lockTable(request.getTableId());
        Order order = null;
        if (table != null) {
            if (type == OrderType.RESERVATION) ensureBookable(table);
            else {
                order = orderRepository.findFirstByDiningTableIdAndStatusIn(table.getId(), ACTIVE_STATUSES).orElse(null);
                if (order != null && order.getOrderType() == OrderType.RESERVATION) throw invalid("Hãy check-in đặt bàn trước khi thêm món.");
                if (order == null && table.getStatus() != TableStatus.AVAILABLE) throw invalid("Bàn chưa sẵn sàng phục vụ.");
            }
        }
        if (order == null) {
            order = new Order(); order.setOrderType(type); order.setNote(request.getNote());
            order.setCustomerName(request.getCustomerName()); order.setCustomerPhone(request.getCustomerPhone());
            order.setDeliveryAddress(request.getDeliveryAddress()); order.setOrderDetails(new ArrayList<>());
            order.setPaymentMethod(request.getPaymentMethod());
            if (user.getRole() == Role.CUSTOMER) order.setCustomer(user);
            if (type == OrderType.RESERVATION) order.setReservationTime(request.getReservationTime());
            order.setDiningTable(table);
            if (table != null) {
                table.setStatus(type == OrderType.RESERVATION ? TableStatus.RESERVED : TableStatus.OCCUPIED);
                if (type == OrderType.RESERVATION) qrSessions.closeForTable(table.getId());
                diningTableRepository.save(table);
            }
        } else {
            if (order.isPaid()) throw invalid("Đơn đã thanh toán, không thể thêm món.");
            ensureNoPendingPayment(order);
        }
        if (request.getItems() != null) addItems(order, request.getItems());
        if (hasVoucher) {
            String code = voucherCode.trim().toUpperCase(Locale.ROOT);
            BigDecimal subtotal = order.getTotalPrice();
            orderRepository.saveAndFlush(order); // Voucher usage stores the new order's ID.
            BigDecimal discount;
            try {
                discount = BigDecimal.valueOf(voucherService.consumeVoucherForOrder(
                        user, code, subtotal.doubleValue(), order.getId()));
            } catch (RuntimeException error) {
                throw invalid(error.getMessage());
            }
            order.setSubtotalPrice(subtotal.doubleValue());
            order.setDiscountAmount(discount.doubleValue());
            order.setVoucherCode(code);
            order.setTotalPrice(subtotal.subtract(discount).max(BigDecimal.ZERO));
        }
        return save(order);
    }

    // The QR service owns the table and current order locks before calling this method.
    Order addTableQrItems(DiningTable table, Order order, List<OrderRequest.ItemRequest> items) {
        if (order == null) {
            order = new Order();
            order.setDiningTable(table);
            order.setOrderDetails(new ArrayList<>());
            table.setStatus(TableStatus.OCCUPIED);
            diningTableRepository.save(table);
        } else {
            ensureNoPendingPayment(order);
        }
        addItems(order, items);
        return save(order);
    }

    private void addItems(Order order, List<OrderRequest.ItemRequest> items) {
        if (items.size() > 200) throw invalid("Quá nhiều món trong một yêu cầu.");
        for (OrderRequest.ItemRequest item : items) {
            if (item == null || item.getProductId() == null || item.getQuantity() == null || item.getQuantity() < 1 || item.getQuantity() > 999)
                throw invalid("Số lượng mỗi món phải từ 1 đến 999.");
            Product product = productRepository.findById(item.getProductId()).orElseThrow(() -> invalid("Không tìm thấy món ăn."));
            if (product.getStatus() != ProductStatus.AVAILABLE || product.getPrice() == null || product.getPrice().signum() <= 0)
                throw invalid("Món ăn đã hết hoặc chưa có giá hợp lệ: " + product.getName());
            OrderDetail detail = new OrderDetail(); detail.setOrder(order); detail.setProduct(product);
            detail.setQuantity(item.getQuantity()); detail.setPrice(product.getPrice());
            detail.setProductName(product.getName());
            order.getOrderDetails().add(detail);
            order.setTotalPrice(order.getTotalPrice().add(product.getPrice().multiply(BigDecimal.valueOf(item.getQuantity()))));
        }
    }

    private void requireText(String value, String label, int max) {
        if (value == null || value.isBlank() || value.length() > max) throw invalid(label + " là bắt buộc, tối đa " + max + " ký tự.");
    }
    private void ensureBookable(DiningTable table) {
        if (table.getStatus() != TableStatus.AVAILABLE
                || orderRepository.findFirstByDiningTableIdAndStatusIn(table.getId(), ACTIVE_STATUSES).isPresent())
            throw invalid("Bàn đang có khách hoặc đã được đặt trước.");
    }
    public void ensureNoPendingPayment(Order order) {
        if (payments.findFirstByOrderIdAndStatusAndExpiresAtAfterOrderByCreatedAtDesc(order.getId(), PaymentTransaction.Status.PENDING,
                LocalDateTime.now(ZONE)).isPresent())
            throw invalid("Đơn đang chờ VNPay xử lý. Vui lòng hoàn tất hoặc đợi link thanh toán hết hạn.");
    }
    private Order save(Order order) { Order saved = orderRepository.save(order); notifyFrontend(); return saved; }
    private void releaseTable(Order order) {
        if (order.getDiningTable() != null && orderRepository.findFirstByDiningTableIdAndStatusIn(
                order.getDiningTable().getId(), ACTIVE_STATUSES).isEmpty()) {
            qrSessions.closeForTable(order.getDiningTable().getId());
            order.getDiningTable().setStatus(TableStatus.AVAILABLE);
            diningTableRepository.save(order.getDiningTable());
        }
    }

    // PAID also uses the cash path in this transaction.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Order updateOrderStatus(Integer id, OrderStatus next) {
        requireOperator(); Order order = lockForUpdate(id); OrderStatus old = order.getStatus();
        if (next == null) throw invalid("Thiếu trạng thái.");
        if (old == next) return order; // Repeated cancellation must not touch today's table.
        if (next == OrderStatus.PAID) return payOrderWithCash(id);
        boolean valid = switch (old) {
            case PENDING -> next == OrderStatus.COOKING || next == OrderStatus.CANCELLED;
            case COOKING -> next == OrderStatus.SERVED || next == OrderStatus.CANCELLED;
            case SERVED -> next == OrderStatus.CANCELLED;
            default -> false;
        };
        if (order.getOrderType() == OrderType.RESERVATION && next != OrderStatus.CANCELLED) valid = false;
        if (next == OrderStatus.CANCELLED) {
            if (order.isPaid()) valid = false;
            ensureNoPendingPayment(order);
        }
        if (!valid) throw invalid("Không thể chuyển từ " + old + " sang " + next + ". Dùng chức năng xếp tài xế/check-in/thanh toán tương ứng.");
        order.setStatus(next); if (next == OrderStatus.CANCELLED) releaseTable(order);
        return save(order);
    }

    @Transactional
    public Order assignDriverToOrder(Integer id, Integer driverId) {
        requireOperator(); Order order = lockForUpdate(id);
        if (order.getOrderType() != OrderType.DELIVERY || !List.of(OrderStatus.SERVED, OrderStatus.PAID).contains(order.getStatus()))
            throw invalid("Chỉ giao đơn đã chuẩn bị xong.");
        Account driver = accountRepository.findById(driverId).orElseThrow(() -> invalid("Không tìm thấy tài xế."));
        if (driver.getRole() != Role.DRIVER) throw invalid("Tài khoản không phải tài xế.");
        order.setDriver(driver); order.setStatus(OrderStatus.DELIVERING); return save(order);
    }

    @Transactional
    public Order confirmDelivery(Integer id) {
        Account user = currentAccount(); Order order = lockForUpdate(id);
        if (user.getRole() != Role.DRIVER || order.getDriver() == null || !order.getDriver().getId().equals(user.getId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không được phân công đơn này.");
        if (order.getOrderType() != OrderType.DELIVERY || order.getStatus() != OrderStatus.DELIVERING) throw invalid("Đơn không ở trạng thái đang giao.");
        order.setStatus(OrderStatus.DELIVERED); return save(order);
    }

    // The order lock prevents duplicates. READ_COMMITTED avoids a gap lock on another order's receipt.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Order payOrderWithCash(Integer id) {
        return payOrderWithCash(id, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Order payOrderWithCash(Integer id, BigDecimal expectedTotal) {
        requireOperator(); Order order = lockForUpdate(id);
        if (order.isPaid()) return order;
        if (expectedTotal != null && (order.getTotalPrice() == null || expectedTotal.compareTo(order.getTotalPrice()) != 0)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tổng tiền đã thay đổi. Vui lòng kiểm tra đơn trước khi thu tiền.");
        }
        ensureNoPendingPayment(order);
        completePayment(order);

        LocalDateTime paidAt = LocalDateTime.now(ZONE);
        PaymentTransaction receipt = new PaymentTransaction();
        receipt.setReference(UUID.randomUUID().toString().replace("-", ""));
        receipt.setOrder(order);
        receipt.setAmount(order.getTotalPrice());
        receipt.setCreatedAt(paidAt);
        receipt.setExpiresAt(paidAt);
        receipt.setPaidAt(paidAt);
        receipt.setStatus(PaymentTransaction.Status.SUCCESS);
        payments.save(receipt);
        return order;
    }
    // Called by PaymentService within the same transaction after locking the order.
    public void completePayment(Order order) {
        if (order.isPaid()) throw invalid("Đơn đã thanh toán.");
        if (order.getStatus() == OrderStatus.CANCELLED || order.getOrderType() == OrderType.RESERVATION
                || order.getTotalPrice() == null || order.getTotalPrice().signum() <= 0) throw invalid("Đơn không thể thanh toán.");
        order.markPaid();
        if (order.getOrderType() == OrderType.DINE_IN) { order.setStatus(OrderStatus.PAID); releaseTable(order); }
        loyaltyService.awardPaidOrder(order);
        save(order);
    }

    @Transactional
    public Order assignTableToReservation(Integer id, Integer tableId) {
        requireOperator(); DiningTable table = lockTable(tableId); Order order = lockForUpdate(id);
        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING || order.getDiningTable() != null)
            throw invalid("Chỉ xếp bàn cho đặt bàn đang chờ và chưa có bàn.");
        ensureBookable(table); order.setDiningTable(table); table.setStatus(TableStatus.RESERVED);
        qrSessions.closeForTable(tableId);
        diningTableRepository.save(table); return save(order);
    }
    @Transactional
    public Order checkInReservation(Integer id) {
        requireOperator(); Order order = lockForUpdate(id);
        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING || order.getDiningTable() == null)
            throw invalid("Đặt bàn phải đang chờ và đã xếp bàn trước khi check-in.");
        order.setOrderType(OrderType.DINE_IN); order.getDiningTable().setStatus(TableStatus.OCCUPIED);
        diningTableRepository.save(order.getDiningTable()); return save(order);
    }
    @Transactional
    public Order cancelReservationByCustomer(Integer id) {
        Account user = currentAccount(); Order order = lockForUpdate(id);
        if (user.getRole() != Role.CUSTOMER || order.getCustomer() == null || !order.getCustomer().getId().equals(user.getId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền hủy đơn này.");
        if (order.getOrderType() != OrderType.RESERVATION || order.getStatus() != OrderStatus.PENDING || order.isPaid())
            throw invalid("Chỉ hủy được đặt bàn đang chờ.");
        if (order.getReservationTime() == null || Duration.between(LocalDateTime.now(ZONE), order.getReservationTime()).toMinutes() < 60)
            throw invalid("Cần hủy trước giờ hẹn ít nhất 1 giờ. Vui lòng liên hệ nhà hàng.");
        order.setStatus(OrderStatus.CANCELLED); releaseTable(order); return save(order);
    }
}
