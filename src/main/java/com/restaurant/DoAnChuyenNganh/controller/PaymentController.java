package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.config.VNPayConfig;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.*;

@RestController
@RequestMapping("/api/payment")
public class PaymentController {

    @Autowired
    private VNPayConfig vnPayConfig;

    @Autowired
    private OrderRepository orderRepository;

    @GetMapping("/create_url")
    public ResponseEntity<?> createPaymentUrl(@RequestParam Integer orderId, HttpServletRequest request) {
        Order order = orderRepository.findById(orderId).orElse(null);
        if (order == null) {
            return ResponseEntity.badRequest().body("Không tìm thấy đơn hàng #" + orderId);
        }
        if (order.getStatus() == OrderStatus.PAID) {
            return ResponseEntity.badRequest().body("Đơn hàng #" + orderId + " đã thanh toán trước đó.");
        }

        long vnpAmount = Math.round(order.getTotalPrice() * 100); // VNPay yêu cầu x100, không thập phân

        SimpleDateFormat formatter = new SimpleDateFormat("yyyyMMddHHmmss");
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Etc/GMT+7"));
        String createDate = formatter.format(cal.getTime());
        cal.add(Calendar.MINUTE, 15);
        String expireDate = formatter.format(cal.getTime());

        Map<String, String> params = new HashMap<>();
        params.put("vnp_Version", "2.1.0");
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", vnPayConfig.getTmnCode());
        params.put("vnp_Amount", String.valueOf(vnpAmount));
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", String.valueOf(orderId)); // dùng orderId làm mã GD, dễ đối chiếu lúc return
        params.put("vnp_OrderInfo", "Thanh toan don hang " + orderId); // KHONG dau tieng Viet - dễ lỗi sai chữ ký
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale", "vn");
        params.put("vnp_ReturnUrl", vnPayConfig.getReturnUrl());
        params.put("vnp_IpAddr", VNPayConfig.getClientIp(request));
        params.put("vnp_CreateDate", createDate);
        params.put("vnp_ExpireDate", expireDate);

        String[] hashDataAndQuery = VNPayConfig.buildHashDataAndQuery(params);
        String secureHash = VNPayConfig.hmacSHA512(vnPayConfig.getHashSecret(), hashDataAndQuery[0]);
        String paymentUrl = vnPayConfig.getPayUrl() + "?" + hashDataAndQuery[1] + "&vnp_SecureHash=" + secureHash;

        return ResponseEntity.ok(paymentUrl); // trả text thuần, giống cách /login trả token
    }

    @GetMapping("/vnpay_return")
    public void vnpayReturn(HttpServletRequest request, HttpServletResponse response) throws IOException {
        Map<String, String> fields = new HashMap<>();
        for (Enumeration<String> e = request.getParameterNames(); e.hasMoreElements(); ) {
            String name = e.nextElement();
            String value = request.getParameter(name);
            if (value != null && !value.isEmpty()) fields.put(name, value);
        }

        String receivedHash = fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");

        String computedHash = VNPayConfig.hmacSHA512(
            vnPayConfig.getHashSecret(),
            VNPayConfig.buildHashDataAndQuery(fields)[0]
        );

        boolean validSignature = computedHash.equalsIgnoreCase(receivedHash);
        String responseCode = fields.get("vnp_ResponseCode");
        String txnRef = fields.get("vnp_TxnRef");
        String status;

        if (validSignature && "00".equals(responseCode)) {
            try {
                Order order = orderRepository.findById(Integer.valueOf(txnRef)).orElse(null);
                if (order != null && order.getStatus() != OrderStatus.PAID) {
                    order.setStatus(OrderStatus.PAID);
                    orderRepository.save(order);
                }
                status = "success";
            } catch (NumberFormatException ex) {
                status = "error";
            }
        } else {
            // Chữ ký sai (dữ liệu có thể bị giả mạo) hoặc khách huỷ/thanh toán thất bại
            status = "failed";
        }

        response.sendRedirect("/?paymentStatus=" + status + "&orderId=" + txnRef);
    }
}