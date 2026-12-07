package com.restaurant.DoAnChuyenNganh.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Cấu hình + tiện ích VNPay Sandbox. Các giá trị thật (TmnCode, HashSecret...)
 * lấy từ application.properties - KHÔNG hardcode trong code (tránh lộ secret
 * khi đẩy code lên Git, và dễ đổi sang production sau này).
 */
@Component
public class VNPayConfig {

    @Value("${vnpay.tmn-code}")
    private String tmnCode;

    @Value("${vnpay.hash-secret}")
    private String hashSecret;

    @Value("${vnpay.pay-url}")
    private String payUrl;

    @Value("${vnpay.return-url}")
    private String returnUrl;

    public String getTmnCode() { return tmnCode; }
    public String getHashSecret() { return hashSecret; }
    public String getPayUrl() { return payUrl; }
    public String getReturnUrl() { return returnUrl; }

    /** Ký HMAC-SHA512 - đúng thuật toán VNPay yêu cầu để tạo/kiểm tra vnp_SecureHash */
    public static String hmacSHA512(String key, String data) {
        try {
            Mac hmac512 = Mac.getInstance("HmacSHA512");
            hmac512.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] result = hmac512.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(2 * result.length);
            for (byte b : result) sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException("Không tạo được chữ ký VNPay", e);
        }
    }

    /**
     * Sort tham số theo tên field (BẮT BUỘC theo chuẩn VNPay, sai thứ tự = sai chữ ký),
     * trả về [0]=hashData (để ký), [1]=query (để ghép URL).
     */
    public static String[] buildHashDataAndQuery(Map<String, String> params) {
        List<String> fieldNames = new ArrayList<>(params.keySet());
        Collections.sort(fieldNames);
        StringBuilder hashData = new StringBuilder();
        StringBuilder query = new StringBuilder();
        try {
            for (Iterator<String> it = fieldNames.iterator(); it.hasNext(); ) {
                String name = it.next();
                String value = params.get(name);
                if (value != null && !value.isEmpty()) {
                    if (!hashData.isEmpty()) { hashData.append('&'); query.append('&'); }
                    hashData.append(name).append('=').append(URLEncoder.encode(value, StandardCharsets.US_ASCII.toString()));
                    query.append(URLEncoder.encode(name, StandardCharsets.US_ASCII.toString())).append('=')
                         .append(URLEncoder.encode(value, StandardCharsets.US_ASCII.toString()));
                }
            }
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
        return new String[]{hashData.toString(), query.toString()};
    }

    public static String getClientIp(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        return (ip == null || ip.isEmpty()) ? request.getRemoteAddr() : ip;
    }
}
