package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.PaymentMethod;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.PaymentMethodRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class CustomerProfileService {

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private PaymentMethodRepository paymentMethodRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    public Account getCurrentAccount() {
        String username = SecurityUtils.getCurrentUsername();
        Account acc = accountRepository.findByUsername(username);
        if (acc == null) {
            throw new RuntimeException("Không tìm thấy tài khoản hiện tại.");
        }
        return acc;
    }

    public Map<String, Object> getProfilePayload() {
        Account acc = getCurrentAccount();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", acc.getId());
        data.put("username", acc.getUsername());
        data.put("fullName", acc.getFullName());
        data.put("phoneNumber", acc.getPhoneNumber());
        data.put("email", acc.getEmail());
        data.put("defaultAddress", acc.getDefaultAddress());
        data.put("defaultLat", acc.getDefaultLat());
        data.put("defaultLng", acc.getDefaultLng());
        data.put("defaultLocationNote", acc.getDefaultLocationNote());
        data.put("role", acc.getRole().name());
        data.put("loginStreak", acc.getLoginStreak());
        data.put("lastCheckInDate", acc.getLastCheckInDate());
        data.put("checkedInToday", LocalDate.now().equals(acc.getLastCheckInDate()));
        data.put("loyaltyPoints", acc.getLoyaltyPoints());
        return data;
    }

    @Transactional
    public Map<String, Object> updateProfile(String fullName, String phoneNumber, String email,
                                             String defaultAddress, Double defaultLat, Double defaultLng,
                                             String defaultLocationNote) {
        Account acc = getCurrentAccount();
        if (fullName != null) acc.setFullName(fullName.trim());
        if (phoneNumber != null) acc.setPhoneNumber(phoneNumber.trim());
        if (email != null) acc.setEmail(email.trim());
        if (defaultAddress != null) acc.setDefaultAddress(defaultAddress.trim());
        acc.setDefaultLat(defaultLat);
        acc.setDefaultLng(defaultLng);
        if (defaultLocationNote != null) acc.setDefaultLocationNote(defaultLocationNote.trim());
        accountRepository.save(acc);
        return getProfilePayload();
    }

    @Transactional
    public void changePassword(String currentPassword, String newPassword) {
        if (currentPassword == null || currentPassword.isBlank()) {
            throw new RuntimeException("Vui lòng nhập mật khẩu hiện tại.");
        }
        if (newPassword == null || newPassword.length() < 6) {
            throw new RuntimeException("Mật khẩu mới phải có ít nhất 6 ký tự.");
        }
        Account acc = getCurrentAccount();
        if (!passwordEncoder.matches(currentPassword, acc.getPassword())) {
            throw new RuntimeException("Mật khẩu hiện tại không chính xác.");
        }
        acc.setPassword(passwordEncoder.encode(newPassword));
        accountRepository.save(acc);
    }

    public List<PaymentMethod> getMyWallets() {
        Account acc = getCurrentAccount();
        return paymentMethodRepository.findByAccountIdOrderByIsDefaultDescLinkedAtDesc(acc.getId());
    }

    @Transactional
    public PaymentMethod linkWallet(String methodType, String providerName, String accountLabel,
                                    String accountNumber, boolean setDefault) {
        Account acc = getCurrentAccount();
        String type = methodType == null ? "" : methodType.trim().toUpperCase();
        if (!List.of("MOMO", "BANK", "ZALOPAY").contains(type)) {
            throw new RuntimeException("Loại ví/thanh toán phải là MOMO, BANK hoặc ZALOPAY.");
        }
        String provider = providerName == null ? "" : providerName.trim();
        String label = accountLabel == null ? "" : accountLabel.trim();
        String rawNum = accountNumber == null ? "" : accountNumber.replaceAll("\\s+", "");
        if (provider.isEmpty() || label.isEmpty() || rawNum.length() < 6) {
            throw new RuntimeException("Vui lòng nhập đầy đủ tên nhà cung cấp, tên chủ tài khoản và số ví/STK (tối thiểu 6 ký tự).");
        }

        List<PaymentMethod> existing = paymentMethodRepository.findByAccountIdOrderByIsDefaultDescLinkedAtDesc(acc.getId());
        boolean makeDefault = setDefault || existing.isEmpty();
        if (makeDefault) {
            for (PaymentMethod pm : existing) {
                if (pm.getIsDefault()) {
                    pm.setIsDefault(false);
                    paymentMethodRepository.save(pm);
                }
            }
        }

        PaymentMethod pm = new PaymentMethod();
        pm.setAccount(acc);
        pm.setMethodType(type);
        pm.setProviderName(provider);
        pm.setAccountLabel(label);
        pm.setMaskedNumber(maskIdentifier(type, rawNum));
        pm.setIsDefault(makeDefault);
        pm.setLinkedAt(LocalDateTime.now());
        return paymentMethodRepository.save(pm);
    }

    @Transactional
    public List<PaymentMethod> setDefaultWallet(Integer walletId) {
        Account acc = getCurrentAccount();
        PaymentMethod target = paymentMethodRepository.findByIdAndAccountId(walletId, acc.getId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy phương thức thanh toán đã liên kết."));
        List<PaymentMethod> all = paymentMethodRepository.findByAccountIdOrderByIsDefaultDescLinkedAtDesc(acc.getId());
        for (PaymentMethod pm : all) {
            pm.setIsDefault(pm.getId().equals(target.getId()));
        }
        paymentMethodRepository.saveAll(all);
        return paymentMethodRepository.findByAccountIdOrderByIsDefaultDescLinkedAtDesc(acc.getId());
    }

    @Transactional
    public void unlinkWallet(Integer walletId) {
        Account acc = getCurrentAccount();
        PaymentMethod target = paymentMethodRepository.findByIdAndAccountId(walletId, acc.getId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy phương thức thanh toán để hủy liên kết."));
        boolean wasDefault = target.getIsDefault();
        paymentMethodRepository.delete(target);

        if (wasDefault) {
            List<PaymentMethod> remaining = paymentMethodRepository.findByAccountIdOrderByIsDefaultDescLinkedAtDesc(acc.getId());
            if (!remaining.isEmpty()) {
                remaining.get(0).setIsDefault(true);
                paymentMethodRepository.save(remaining.get(0));
            }
        }
    }

    private String maskIdentifier(String type, String raw) {
        if ("BANK".equals(type)) {
            return "**** " + raw.substring(raw.length() - 4);
        }
        if (raw.length() >= 9) {
            return raw.substring(0, 4) + "***" + raw.substring(raw.length() - 3);
        }
        return "***" + raw.substring(Math.max(0, raw.length() - 4));
    }
}
