package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.dto.ReceiptDto;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.OrderDetail;
import com.restaurant.DoAnChuyenNganh.entity.PaymentTransaction;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import com.restaurant.DoAnChuyenNganh.repository.PaymentTransactionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;

@Service
public class ReceiptService {
    private final OrderAccessService access;
    private final PaymentTransactionRepository payments;

    public ReceiptService(OrderAccessService access, PaymentTransactionRepository payments) {
        this.access = access;
        this.payments = payments;
    }

    @Transactional(readOnly = true)
    public ReceiptDto getReceipt(Integer id) {
        Order order = access.requireAccess(id, SecurityUtils.getCurrentUsername());
        if (!order.isPaid() || order.getStatus() == OrderStatus.CANCELLED || order.getOrderType() == OrderType.RESERVATION) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Đơn hàng chưa có phiếu xác nhận thanh toán.");
        }
        var payment = payments.findFirstByOrderIdAndStatusOrderByPaidAtDescCreatedAtDesc(id, PaymentTransaction.Status.SUCCESS);
        var total = payment.map(PaymentTransaction::getAmount).orElse(order.getTotalPrice());
        if (total == null || total.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Không xác định được số tiền thực thu.");
        }
        List<ReceiptDto.Item> items = order.getOrderDetails().stream().map(ReceiptService::toItem).toList();
        var discount = BigDecimal.valueOf(order.getDiscountAmount());
        var subtotal = order.getSubtotalPrice() != null ? BigDecimal.valueOf(order.getSubtotalPrice()) : total.add(discount);
        String orderType = order.getOrderType() == OrderType.DELIVERY ? "Giao tận nơi"
                : order.getReservationTime() == null ? "Tại bàn" : "Đặt bàn đã phục vụ";
        return new ReceiptDto(id, "BB-" + id, order.getOrderTime(),
                payment.map(PaymentTransaction::getPaidAt).orElse(null), orderType,
                order.getDiningTable() == null ? null : order.getDiningTable().getName(),
                order.getCustomerName(), items, subtotal, order.getVoucherCode(), discount, total,
                payment.map(tx -> tx.getGatewayTransactionNo() != null ? "VNPay" : "Tiền mặt").orElse("Chưa ghi nhận"));
    }

    private static ReceiptDto.Item toItem(OrderDetail detail) {
        String name = detail.getProductName();
        if (name == null) name = detail.getProduct() == null ? "Món đã xóa" : detail.getProduct().getName();
        return new ReceiptDto.Item(name, detail.getQuantity(), detail.getPrice(),
                detail.getPrice().multiply(BigDecimal.valueOf(detail.getQuantity())));
    }
}
