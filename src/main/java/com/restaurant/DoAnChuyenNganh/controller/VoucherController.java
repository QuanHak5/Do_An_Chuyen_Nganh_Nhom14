package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.service.CustomerProfileService;
import com.restaurant.DoAnChuyenNganh.service.VoucherService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/vouchers")
public class VoucherController {

    @Autowired
    private VoucherService voucherService;

    @Autowired
    private CustomerProfileService customerProfileService;

    @GetMapping("/events")
    public ResponseEntity<?> getPublicEvents() {
        return ResponseEntity.ok(voucherService.getPublicClaimableVouchers());
    }

    @GetMapping("/my")
    public ResponseEntity<?> getMyVouchersAndEvents() {
        try {
            Account account = customerProfileService.getCurrentAccount();
            return ResponseEntity.ok(voucherService.getCustomerVoucherHub(account));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/claim/{code}")
    public ResponseEntity<?> claimVoucher(@PathVariable String code) {
        try {
            Account account = customerProfileService.getCurrentAccount();
            return ResponseEntity.ok(voucherService.claimVoucher(account, code));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/checkin")
    public ResponseEntity<?> dailyCheckIn() {
        try {
            Account account = customerProfileService.getCurrentAccount();
            return ResponseEntity.ok(voucherService.dailyCheckIn(account));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/redeem-points")
    public ResponseEntity<?> redeemPoints() {
        try {
            Account account = customerProfileService.getCurrentAccount();
            return ResponseEntity.ok(voucherService.redeemPointsForVipVoucher(account));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/preview")
    public ResponseEntity<?> previewVoucher(@RequestBody Map<String, Object> req) {
        try {
            Account account = customerProfileService.getCurrentAccount();
            String code = req.get("code") != null ? String.valueOf(req.get("code")) : "";
            double subtotal = req.get("subtotal") != null ? Double.parseDouble(String.valueOf(req.get("subtotal"))) : 0.0;
            return ResponseEntity.ok(voucherService.previewVoucher(account, code, subtotal));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
