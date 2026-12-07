package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.service.PaymentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

@RestController @RequestMapping("/api/payment")
public class PaymentController {
    @Autowired private PaymentService payments;
    @GetMapping("/create_url")
    public ResponseEntity<String> createPaymentUrl(@RequestParam Integer orderId, HttpServletRequest request) {
        return ResponseEntity.ok(payments.createUrl(orderId, request.getRemoteAddr()));
    }
    @PostMapping("/wallet_pay")
    public ResponseEntity<String> payWithLinkedWallet(@RequestParam Integer orderId, @RequestParam Integer walletId,
                                                      HttpServletRequest request) {
        return ResponseEntity.ok(payments.createWalletUrl(orderId, walletId, request.getRemoteAddr()));
    }
    @GetMapping("/vnpay_ipn")
    public Map<String,String> ipn(HttpServletRequest request) { return payments.handleIpn(fields(request)); }
    @GetMapping("/vnpay_return")
    public void vnpayReturn(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.sendRedirect(payments.returnLocation(fields(request)));
    }
    private Map<String,String> fields(HttpServletRequest request) {
        Map<String,String> result = new HashMap<>();
        request.getParameterMap().forEach((name, values) -> {
            if (values.length != 1 || !name.startsWith("vnp_")) throw new IllegalArgumentException("Tham số thanh toán không hợp lệ.");
            result.put(name, values[0]);
        });
        return result;
    }
}
