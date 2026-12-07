package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.AccountVoucher;
import com.restaurant.DoAnChuyenNganh.entity.Voucher;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.AccountVoucherRepository;
import com.restaurant.DoAnChuyenNganh.repository.VoucherRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class VoucherService {

    @Autowired
    private VoucherRepository voucherRepository;

    @Autowired
    private AccountVoucherRepository accountVoucherRepository;

    @Autowired
    private AccountRepository accountRepository;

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
            buildVoucher("DIEMDANH1N", "Quà Điểm Danh Ngày 1",
                "Tặng ngay 10.000đ cho đơn từ 60.000đ khi điểm danh ngày đầu.",
                "FIXED", 10000.0, null, 60000.0, "CHECKIN", farExpiry),
            buildVoucher("DIEMDANH3N", "Quà Điểm Danh Mốc 3 Ngày",
                "Giảm 20% (tối đa 50.000đ) cho đơn từ 120.000đ.",
                "PERCENT", 20.0, 50000.0, 120000.0, "CHECKIN", farExpiry),
            buildVoucher("DIEMDANH7N", "Siêu Voucher Mốc 7 Ngày",
                "Giảm thẳng 50.000đ cho đơn từ 200.000đ — quà chuỗi 7 ngày.",
                "FIXED", 50000.0, null, 200000.0, "CHECKIN", farExpiry),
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
        result.put("checkInStatus", buildCheckInStatus(account));
        return result;
    }

    public Map<String, Object> buildCheckInStatus(Account account) {
        LocalDate today = LocalDate.now();
        LocalDate last = account.getLastCheckInDate();
        boolean checkedInToday = today.equals(last);
        int rawStreak = account.getLoginStreak();
        int effectiveStreak = (checkedInToday || today.minusDays(1).equals(last)) ? rawStreak : 0;
        int cycleDay = effectiveStreak == 0 ? 0 : ((effectiveStreak - 1) % 7) + 1;

        List<Map<String, Object>> milestones = List.of(
            Map.of("day", 1, "points", 20, "voucherCode", "DIEMDANH1N", "rewardLabel", "+20 Xu & Voucher 10K"),
            Map.of("day", 2, "points", 20, "voucherCode", "", "rewardLabel", "+20 Xu"),
            Map.of("day", 3, "points", 50, "voucherCode", "DIEMDANH3N", "rewardLabel", "+50 Xu & Voucher 20%"),
            Map.of("day", 4, "points", 25, "voucherCode", "", "rewardLabel", "+25 Xu"),
            Map.of("day", 5, "points", 30, "voucherCode", "FREESHIP15K", "rewardLabel", "+30 Xu & Freeship 15K"),
            Map.of("day", 6, "points", 35, "voucherCode", "", "rewardLabel", "+35 Xu"),
            Map.of("day", 7, "points", 100, "voucherCode", "DIEMDANH7N", "rewardLabel", "+100 Xu & Voucher 50K")
        );

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("streak", effectiveStreak);
        status.put("cycleDay", cycleDay);
        status.put("checkedInToday", checkedInToday);
        status.put("lastCheckInDate", last);
        status.put("loyaltyPoints", account.getLoyaltyPoints());
        status.put("milestones", milestones);
        return status;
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
            throw new RuntimeException("Mã \"" + cleanCode + "\" chỉ nhận được qua sự kiện Điểm danh hằng ngày!");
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
    public Map<String, Object> dailyCheckIn(Account account) {
        LocalDate today = LocalDate.now();
        if (today.equals(account.getLastCheckInDate())) {
            throw new RuntimeException("Hôm nay bạn đã điểm danh nhận quà rồi. Hẹn gặp lại vào ngày mai!");
        }

        boolean consecutive = today.minusDays(1).equals(account.getLastCheckInDate());
        int newStreak = consecutive ? account.getLoginStreak() + 1 : 1;
        int cycleDay = ((newStreak - 1) % 7) + 1;

        int basePoints = switch (cycleDay) {
            case 3 -> 50;
            case 4 -> 25;
            case 5 -> 30;
            case 6 -> 35;
            case 7 -> 100;
            default -> 20;
        };

        String rewardCode = switch (cycleDay) {
            case 1 -> "DIEMDANH1N";
            case 3 -> "DIEMDANH3N";
            case 5 -> "FREESHIP15K";
            case 7 -> "DIEMDANH7N";
            default -> null;
        };

        Voucher awardedVoucher = null;
        int bonusPoints = 0;
        if (rewardCode != null) {
            Voucher v = voucherRepository.findByCodeIgnoreCase(rewardCode).orElse(null);
            if (v != null && v.getActive()) {
                if (!accountVoucherRepository.existsByAccountIdAndVoucherIdAndUsedFalse(account.getId(), v.getId())) {
                    AccountVoucher av = new AccountVoucher();
                    av.setAccount(account);
                    av.setVoucher(v);
                    av.setClaimedAt(LocalDateTime.now());
                    av.setUsed(false);
                    accountVoucherRepository.save(av);
                    awardedVoucher = v;
                } else {
                    bonusPoints = 15;
                }
            }
        }

        int totalEarned = basePoints + bonusPoints;
        account.setLoginStreak(newStreak);
        account.setLastCheckInDate(today);
        account.setLoyaltyPoints(account.getLoyaltyPoints() + totalEarned);
        accountRepository.save(account);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("streak", newStreak);
        res.put("cycleDay", cycleDay);
        res.put("earnedPoints", totalEarned);
        res.put("loyaltyPoints", account.getLoyaltyPoints());
        res.put("awardedVoucher", awardedVoucher);
        res.put("message", awardedVoucher != null
                ? "Điểm danh ngày " + cycleDay + " thành công! Nhận +" + totalEarned + " Xu & Voucher " + awardedVoucher.getCode() + "."
                : "Điểm danh ngày " + cycleDay + " thành công! Bạn nhận được +" + totalEarned + " Xu Bếp & Bàn.");
        return res;
    }

    @Transactional
    public Map<String, Object> redeemPointsForVipVoucher(Account account) {
        final int cost = 100;
        if (account.getLoyaltyPoints() < cost) {
            throw new RuntimeException("Bạn cần tối thiểu " + cost + " Xu để đổi Voucher VIP 50K (hiện có " + account.getLoyaltyPoints() + " Xu).");
        }
        Voucher vip = voucherRepository.findByCodeIgnoreCase("VIP50K")
                .orElseThrow(() -> new RuntimeException("Chưa cấu hình Voucher VIP50K."));
        if (accountVoucherRepository.existsByAccountIdAndVoucherIdAndUsedFalse(account.getId(), vip.getId())) {
            throw new RuntimeException("Bạn đang có sẵn một mã VIP50K chưa dùng trong ví voucher.");
        }

        account.setLoyaltyPoints(account.getLoyaltyPoints() - cost);
        accountRepository.save(account);

        AccountVoucher av = new AccountVoucher();
        av.setAccount(account);
        av.setVoucher(vip);
        av.setClaimedAt(LocalDateTime.now());
        av.setUsed(false);
        accountVoucherRepository.save(av);

        return Map.of(
            "loyaltyPoints", account.getLoyaltyPoints(),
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
        Voucher v = resolveValidVoucherForCustomer(account, cleanCode, subtotal, false);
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
        Voucher v = resolveValidVoucherForCustomer(account, cleanCode, subtotal, true);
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

    private Voucher resolveValidVoucherForCustomer(Account account, String cleanCode, double subtotal, boolean consumeMode) {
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
