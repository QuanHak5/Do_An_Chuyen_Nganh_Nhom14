package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.service.CustomerProfileService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
public class CustomerProfileController {

    @Autowired
    private CustomerProfileService customerProfileService;

    @GetMapping("/me")
    public ResponseEntity<?> getMyProfile() {
        try {
            return ResponseEntity.ok(customerProfileService.getProfilePayload());
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping("/me")
    public ResponseEntity<?> updateMyProfile(@RequestBody Map<String, Object> body) {
        try {
            Double defaultLat = body.get("defaultLat") != null ? Double.valueOf(String.valueOf(body.get("defaultLat"))) : null;
            Double defaultLng = body.get("defaultLng") != null ? Double.valueOf(String.valueOf(body.get("defaultLng"))) : null;
            return ResponseEntity.ok(customerProfileService.updateProfile(
                    body.get("fullName") != null ? String.valueOf(body.get("fullName")) : null,
                    body.get("phoneNumber") != null ? String.valueOf(body.get("phoneNumber")) : null,
                    body.get("email") != null ? String.valueOf(body.get("email")) : null,
                    body.get("defaultAddress") != null ? String.valueOf(body.get("defaultAddress")) : null,
                    defaultLat,
                    defaultLng,
                    body.get("defaultLocationNote") != null ? String.valueOf(body.get("defaultLocationNote")) : null
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, String> body) {
        try {
            customerProfileService.changePassword(body.get("currentPassword"), body.get("newPassword"));
            return ResponseEntity.ok("Đổi mật khẩu thành công!");
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/wallets")
    public ResponseEntity<?> getMyWallets() {
        try {
            return ResponseEntity.ok(customerProfileService.getMyWallets());
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/wallets")
    public ResponseEntity<?> linkWallet(@RequestBody Map<String, Object> body) {
        try {
            String methodType = body.get("methodType") != null ? String.valueOf(body.get("methodType")) : "";
            String providerName = body.get("providerName") != null ? String.valueOf(body.get("providerName")) : "";
            String accountLabel = body.get("accountLabel") != null ? String.valueOf(body.get("accountLabel")) : "";
            String accountNumber = body.get("accountNumber") != null ? String.valueOf(body.get("accountNumber")) : "";
            boolean setDefault = Boolean.parseBoolean(String.valueOf(body.getOrDefault("setDefault", false)));
            return ResponseEntity.ok(customerProfileService.linkWallet(methodType, providerName, accountLabel, accountNumber, setDefault));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping("/wallets/{id}/default")
    public ResponseEntity<?> setDefaultWallet(@PathVariable Integer id) {
        try {
            return ResponseEntity.ok(customerProfileService.setDefaultWallet(id));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @DeleteMapping("/wallets/{id}")
    public ResponseEntity<?> unlinkWallet(@PathVariable Integer id) {
        try {
            customerProfileService.unlinkWallet(id);
            return ResponseEntity.ok("Đã hủy liên kết phương thức thanh toán.");
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
