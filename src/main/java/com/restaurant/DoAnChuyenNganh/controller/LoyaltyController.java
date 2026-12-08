package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.LoyaltyWalletResponse;
import com.restaurant.DoAnChuyenNganh.service.CustomerProfileService;
import com.restaurant.DoAnChuyenNganh.service.LoyaltyService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LoyaltyController {
    private final CustomerProfileService profiles;
    private final LoyaltyService loyalty;

    public LoyaltyController(CustomerProfileService profiles, LoyaltyService loyalty) {
        this.profiles = profiles;
        this.loyalty = loyalty;
    }

    @PreAuthorize("hasAuthority('CUSTOMER')")
    @GetMapping("/api/loyalty/me")
    public LoyaltyWalletResponse getWallet(@RequestParam(defaultValue = "0") int page) {
        return loyalty.getWallet(profiles.getCurrentAccount(), page);
    }
}
