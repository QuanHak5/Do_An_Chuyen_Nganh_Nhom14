package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.config.VNPayConfig;
import com.restaurant.DoAnChuyenNganh.entity.*;
import com.restaurant.DoAnChuyenNganh.entity.enums.*;
import com.restaurant.DoAnChuyenNganh.repository.PaymentTransactionRepository;
import com.restaurant.DoAnChuyenNganh.repository.PaymentMethodRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class PaymentService {
    @Autowired private VNPayConfig config;
    @Autowired private PaymentTransactionRepository payments;
    @Autowired private PaymentMethodRepository paymentMethods;
    @Autowired private OrderService orders;
    @Autowired private OrderAccessService access;
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    @Transactional
    public String createWalletUrl(Integer orderId, Integer walletId, String ip) {
        Account user = access.requireAccount(SecurityUtils.getCurrentUsername());
        if (user.getRole() != Role.CUSTOMER || paymentMethods.findByIdAndAccountId(walletId, user.getId()).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Phương thức thanh toán không thuộc tài khoản của bạn.");
        }
        return createUrl(orderId, ip);
    }

    @Transactional
    public String createUrl(Integer orderId, String ip) {
        if (config.getTmnCode().isBlank() || config.getHashSecret().isBlank())
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình VNPay.");
        Order order = orders.lockForUpdate(orderId);
        Account user = access.requireAccount(SecurityUtils.getCurrentUsername());
        if (user.getRole() == Role.DRIVER || !access.canAccess(order, user))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền thanh toán đơn này.");
        if (order.isPaid() || order.getStatus() == OrderStatus.CANCELLED || order.getOrderType() == OrderType.RESERVATION
                || order.getTotalPrice() == null || order.getTotalPrice().signum() <= 0)
            throw new IllegalArgumentException("Đơn đã thanh toán hoặc không thể thanh toán.");
        LocalDateTime now = LocalDateTime.now(ZONE);
        PaymentTransaction tx = payments.findFirstByOrderIdAndStatusAndExpiresAtAfterOrderByCreatedAtDesc(
                orderId, PaymentTransaction.Status.PENDING, now).orElseGet(() -> {
            PaymentTransaction created = new PaymentTransaction();
            created.setReference(UUID.randomUUID().toString().replace("-", ""));
            created.setOrder(order); created.setAmount(order.getTotalPrice()); created.setCreatedAt(now);
            created.setExpiresAt(now.plusMinutes(15)); return payments.save(created);
        });
        Map<String,String> fields = new HashMap<>();
        fields.put("vnp_Version", "2.1.0"); fields.put("vnp_Command", "pay");
        fields.put("vnp_TmnCode", config.getTmnCode()); fields.put("vnp_Amount", tx.getAmount().movePointRight(2).toBigIntegerExact().toString());
        fields.put("vnp_CurrCode", "VND"); fields.put("vnp_TxnRef", tx.getReference());
        fields.put("vnp_OrderInfo", "Thanh toan don hang " + orderId); fields.put("vnp_OrderType", "other");
        fields.put("vnp_Locale", "vn"); fields.put("vnp_ReturnUrl", config.getReturnUrl()); fields.put("vnp_IpAddr", ip);
        fields.put("vnp_CreateDate", FORMAT.format(tx.getCreatedAt())); fields.put("vnp_ExpireDate", FORMAT.format(tx.getExpiresAt()));
        String[] encoded = VNPayConfig.buildHashDataAndQuery(fields);
        return config.getPayUrl() + "?" + encoded[1] + "&vnp_SecureHash=" + VNPayConfig.hmacSHA512(config.getHashSecret(), encoded[0]);
    }

    public boolean verify(Map<String,String> incoming) {
        if (config.getHashSecret().isBlank()) return false;
        String signature = incoming.get("vnp_SecureHash");
        if (signature == null || !signature.matches("(?i)[0-9a-f]{128}")) return false;
        Map<String,String> fields = new HashMap<>(incoming);
        fields.remove("vnp_SecureHash"); fields.remove("vnp_SecureHashType");
        String expected = VNPayConfig.hmacSHA512(config.getHashSecret(), VNPayConfig.buildHashDataAndQuery(fields)[0]);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII), signature.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII))
                && config.getTmnCode().equals(incoming.get("vnp_TmnCode"));
    }

    @Transactional
    public Map<String,String> handleIpn(Map<String,String> fields) {
        if (!verify(fields)) return reply("97", "Invalid signature");
        Integer id = payments.findOrderIdByReference(fields.get("vnp_TxnRef")).orElse(null);
        if (id == null) return reply("01", "Transaction not found");
        Order order = orders.lockForUpdate(id);
        PaymentTransaction tx = payments.findById(fields.get("vnp_TxnRef")).orElseThrow();
        String amount = fields.get("vnp_Amount");
        if (!tx.getAmount().movePointRight(2).toBigIntegerExact().toString().equals(amount)
                || tx.getAmount().compareTo(order.getTotalPrice()) != 0) return reply("04", "Invalid amount");
        if (tx.getStatus() != PaymentTransaction.Status.PENDING || order.isPaid()) return reply("02", "Already processed");
        if (order.getStatus() == OrderStatus.CANCELLED || order.getOrderType() == OrderType.RESERVATION) return reply("99", "Order cannot be settled");
        if ("00".equals(fields.get("vnp_ResponseCode")) && "00".equals(fields.get("vnp_TransactionStatus"))) {
            String transactionNo = fields.get("vnp_TransactionNo");
            if (transactionNo == null || !transactionNo.matches("[0-9]{1,32}") || transactionNo.equals("0")) return reply("99", "Missing transaction number");
            orders.completePayment(order); tx.setStatus(PaymentTransaction.Status.SUCCESS);
            tx.setGatewayTransactionNo(transactionNo); tx.setPaidAt(LocalDateTime.now(ZONE));
        } else tx.setStatus(PaymentTransaction.Status.FAILED);
        payments.save(tx);
        return reply("00", "Confirm success");
    }

    @Transactional(readOnly = true)
    public String returnLocation(Map<String,String> fields) {
        if (!verify(fields)) return "/?paymentStatus=error";
        PaymentTransaction tx = payments.findById(fields.get("vnp_TxnRef")).orElse(null);
        if (tx == null || !tx.getAmount().movePointRight(2).toBigIntegerExact().toString().equals(fields.get("vnp_Amount")))
            return "/?paymentStatus=error";
        // Return URL is display-only. Only the server-to-server IPN settles an order.
        String status = tx.getStatus() == PaymentTransaction.Status.SUCCESS ? "success"
                : tx.getStatus() == PaymentTransaction.Status.FAILED ? "failed" : "pending";
        return "/?paymentStatus=" + status + "&orderId=" + tx.getOrder().getId();
    }
    private Map<String,String> reply(String code, String message) { return Map.of("RspCode", code, "Message", message); }
}
