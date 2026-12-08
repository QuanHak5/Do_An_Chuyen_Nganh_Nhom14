package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.AccountVoucher;
import com.restaurant.DoAnChuyenNganh.entity.Voucher;
import com.restaurant.DoAnChuyenNganh.repository.AccountVoucherRepository;
import com.restaurant.DoAnChuyenNganh.repository.VoucherRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class VoucherService {

    @Autowired
    private VoucherRepository voucherRepository;

    @Autowired
    private AccountVoucherRepository accountVoucherRepository;

    @Autowired
    private LoyaltyService loyalty;

    @PostConstruct
    public void seedDefaultVouchers() {
        LocalDateTime farExpiry = LocalDateTime.now().plusMonths(6);
        List<Voucher> defaults = List.of(
            buildVoucher("CHAOBANMOI", "Ưu đãi Chào Bạn Mới 15%",
                "Giảm 15% (tối đa 40.000đ) cho đơn hàng từ 100.000đ.",
                "PERCENT", 15.0, 40000.0, 100000.0, "WELCOME", farExpiry),
            buildVoucher("FREESHIP15K", "Hỗ trợ Phí Giao Hàng 15K",
                "Giảm ngay 15.000đ cho đơn giao tận nơi từ 80.000đ.",
                "FIXED", 15000.0, null, 80000.0, "WELCOME", farExpiry),
            buildVoucher("MOMO25K", "Ưu đãi Ví MoMo & Ngân hàng 25K",
                "Giảm 25.000đ cho đơn từ 150.000đ khi liên kết ví thanh toán.",
                "FIXED", 25000.0, null, 150000.0, "PAYMENT", farExpiry),
            buildVoucher("VIP50K", "Voucher Đổi Xu Thành Viên 50K",
                "Đổi bằng 100 Xu Bếp & Bàn — giảm 50.000đ cho đơn từ 180.000đ.",
                "FIXED", 50000.0, null, 180000.0, "VIP", farExpiry)
        );

        for (Voucher v : defaults) {
            if (voucherRepository.findByCodeIgnoreCase(v.getCode()).isEmpty()) {
                voucherRepository.save(v);
            }
        }
    }

    private Voucher buildVoucher(String code, String title, String desc, String type,
                                 Double val, Double maxDisc, Double minOrder, String tag, LocalDateTime expiry) {
        Voucher v = new Voucher();
        v.setCode(code);
        v.setTitle(title);
        v.setDescription(desc);
        v.setDiscountType(type);
        v.setDiscountValue(val);
        v.setMaxDiscount(maxDisc);
        v.setMinOrderValue(minOrder);
        v.setEventTag(tag);
        v.setActive(true);
        v.setExpiryDate(expiry);
        return v;
    }

    public List<Voucher> getPublicClaimableVouchers() {
        LocalDateTime now = LocalDateTime.now();
        return voucherRepository.findByActiveTrueOrderByIdAsc().stream()
                .filter(v -> v.getExpiryDate() == null || v.getExpiryDate().isAfter(now))
                .filter(v -> !"CHECKIN".equals(v.getEventTag()) && !"VIP".equals(v.getEventTag()))
                .toList();
    }

    public Map<String, Object> getCustomerVoucherHub(Account account) {
        List<AccountVoucher> myVouchers = accountVoucherRepository.findByAccountIdOrderByUsedAscClaimedAtDesc(account.getId());
        Set<Integer> unusedVoucherIds = new HashSet<>();
        Set<Integer> allOwnedIds = new HashSet<>();
        for (AccountVoucher av : myVouchers) {
            allOwnedIds.add(av.getVoucher().getId());
            if (!av.getUsed()) {
                unusedVoucherIds.add(av.getVoucher().getId());
            }
        }

        List<Map<String, Object>> eventVouchers = new ArrayList<>();
        for (Voucher v : getPublicClaimableVouchers()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("voucher", v);
            item.put("claimedUnused", unusedVoucherIds.contains(v.getId()));
            item.put("alreadyClaimedBefore", allOwnedIds.contains(v.getId()));
            eventVouchers.add(item);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("myVouchers", myVouchers);
        result.put("eventVouchers", eventVouchers);
        return result;
    }

    @Transactional
    public AccountVoucher claimVoucher(Account account, String code) {
        String cleanCode = code == null ? "" : code.trim().toUpperCase();
        Voucher voucher = voucherRepository.findByCodeIgnoreCase(cleanCode)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy mã voucher \"" + cleanCode + "\"."));

        if (!voucher.getActive() || (voucher.getExpiryDate() != null && voucher.getExpiryDate().isBefore(LocalDateTime.now()))) {
            throw new RuntimeException("Voucher \"" + cleanCode + "\" đã hết hạn hoặc tạm ngưng.");
        }
        if ("CHECKIN".equals(voucher.getEventTag())) {
            throw new IllegalArgumentException("Ưu đãi này đã ngừng phát hành.");
        }
        if ("VIP".equals(voucher.getEventTag())) {
            throw new RuntimeException("Mã \"" + cleanCode + "\" cần đổi bằng 100 Xu Bếp & Bàn!");
        }
        if (accountVoucherRepository.existsByAccountIdAndVoucherIdAndUsedFalse(account.getId(), voucher.getId())) {
            throw new RuntimeException("Bạn đã lưu mã \"" + cleanCode + "\" trong ví voucher rồi.");
        }
        if (accountVoucherRepository.existsByAccountIdAndVoucherId(account.getId(), voucher.getId())) {
            throw new RuntimeException("Bạn đã sử dụng mã ưu đãi sự kiện \"" + cleanCode + "\" trước đó.");
        }

        AccountVoucher av = new AccountVoucher();
        av.setAccount(account);
        av.setVoucher(voucher);
        av.setClaimedAt(LocalDateTime.now());
        av.setUsed(false);
        return accountVoucherRepository.save(av);
    }

    @Transactional
    public Map<String, Object> redeemPointsForVipVoucher(Account account) {
        int balance = loyalty.spendForVipVoucher(account);
        Voucher vip = voucherRepository.findByCodeIgnoreCase("VIP50K")
                .orElseThrow(() -> new RuntimeException("Chưa cấu hình Voucher VIP50K."));
        if (!vip.getActive() || (vip.getExpiryDate() != null && !vip.getExpiryDate().isAfter(LocalDateTime.now()))) {
            throw new IllegalArgumentException("Voucher VIP50K đã hết hạn hoặc tạm ngưng.");
        }
        if (accountVoucherRepository.existsByAccountIdAndVoucherIdAndUsedFalse(account.getId(), vip.getId())) {
            throw new RuntimeException("Bạn đang có sẵn một mã VIP50K chưa dùng trong ví voucher.");
        }

        AccountVoucher av = new AccountVoucher();
        av.setAccount(account);
        av.setVoucher(vip);
        av.setClaimedAt(LocalDateTime.now());
        av.setUsed(false);
        accountVoucherRepository.save(av);

        return Map.of(
            "loyaltyPoints", balance,
            "accountVoucher", av,
            "message", "Đổi thành công 100 Xu lấy Voucher VIP50K (giảm 50.000đ)!"
        );
    }

    public double calculateDiscount(Voucher v, double subtotal) {
        if (subtotal <= 0) return 0.0;
        double discount;
        if ("PERCENT".equalsIgnoreCase(v.getDiscountType())) {
            discount = subtotal * (v.getDiscountValue() / 100.0);
            if (v.getMaxDiscount() != null && v.getMaxDiscount() > 0) {
                discount = Math.min(discount, v.getMaxDiscount());
            }
        } else {
            discount = v.getDiscountValue();
        }
        return Math.min(subtotal, Math.max(0.0, Math.round(discount)));
    }

    public Map<String, Object> previewVoucher(Account account, String code, double subtotal) {
        String cleanCode = code == null ? "" : code.trim().toUpperCase();
        if (cleanCode.isEmpty()) {
            throw new RuntimeException("Vui lòng nhập hoặc chọn mã voucher.");
        }
        Voucher v = resolveValidVoucherForCustomer(account, cleanCode, subtotal);
        double discount = calculateDiscount(v, subtotal);
        return Map.of(
            "code", v.getCode(),
            "title", v.getTitle(),
            "discountAmount", discount,
            "finalTotal", Math.max(0.0, subtotal - discount),
            "message", "Áp dụng mã " + v.getCode() + ": giảm " + String.format("%,.0f", discount) + " đ"
        );
    }

    @Transactional
    public double consumeVoucherForOrder(Account account, String code, double subtotal, Integer orderId) {
        String cleanCode = code == null ? "" : code.trim().toUpperCase();
        if (cleanCode.isEmpty()) return 0.0;
        Voucher v = resolveValidVoucherForCustomer(account, cleanCode, subtotal);
        double discount = calculateDiscount(v, subtotal);

        Optional<AccountVoucher> ownedOpt =
                accountVoucherRepository.findFirstByAccountIdAndVoucherCodeIgnoreCaseAndUsedFalse(account.getId(), cleanCode);
        AccountVoucher av = ownedOpt.orElseGet(() -> {
            AccountVoucher created = new AccountVoucher();
            created.setAccount(account);
            created.setVoucher(v);
            created.setClaimedAt(LocalDateTime.now());
            return created;
        });
        av.setUsed(true);
        av.setUsedAt(LocalDateTime.now());
        av.setOrderId(orderId);
        accountVoucherRepository.save(av);
        return discount;
    }

    private Voucher resolveValidVoucherForCustomer(Account account, String cleanCode, double subtotal) {
        Optional<AccountVoucher> ownedOpt =
                accountVoucherRepository.findFirstByAccountIdAndVoucherCodeIgnoreCaseAndUsedFalse(account.getId(), cleanCode);

        Voucher v;
        if (ownedOpt.isPresent()) {
            v = ownedOpt.get().getVoucher();
        } else {
            v = voucherRepository.findByCodeIgnoreCase(cleanCode)
                    .orElseThrow(() -> new RuntimeException("Mã voucher \"" + cleanCode + "\" không tồn tại."));
            if ("CHECKIN".equals(v.getEventTag()) || "VIP".equals(v.getEventTag())) {
                throw new RuntimeException("Bạn chưa sở hữu mã \"" + cleanCode + "\". Hãy nhận trong mục Sự kiện / Đổi Xu!");
            }
            if (accountVoucherRepository.existsByAccountIdAndVoucherId(account.getId(), v.getId())) {
                throw new RuntimeException("Bạn đã sử dụng hết lượt dùng mã \"" + cleanCode + "\".");
            }
        }

        if (!v.getActive() || (v.getExpiryDate() != null && v.getExpiryDate().isBefore(LocalDateTime.now()))) {
            throw new RuntimeException("Mã voucher \"" + cleanCode + "\" đã hết hạn hoặc tạm ngưng.");
        }
        if (subtotal < v.getMinOrderValue()) {
            throw new RuntimeException("Mã \"" + cleanCode + "\" áp dụng cho đơn từ "
                    + String.format("%,.0f", v.getMinOrderValue()) + " đ.");
        }
        return v;
    }
}
