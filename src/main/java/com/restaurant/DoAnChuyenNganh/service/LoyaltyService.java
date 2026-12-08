package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.LoyaltyWalletResponse;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.LoyaltyTransaction;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.LoyaltyTransactionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;

import static com.restaurant.DoAnChuyenNganh.entity.LoyaltyTransaction.Type.EARN;
import static com.restaurant.DoAnChuyenNganh.entity.LoyaltyTransaction.Type.REDEEM;

@Service
public class LoyaltyService {
    public static final int VIP_COST = 100;
    private static final int VND_PER_POINT = 10_000;
    private static final int PAGE_SIZE = 20;
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final AccountRepository accounts;
    private final LoyaltyTransactionRepository ledger;

    public LoyaltyService(AccountRepository accounts, LoyaltyTransactionRepository ledger) {
        this.accounts = accounts;
        this.ledger = ledger;
    }

    // OrderService holds the order lock until the successful payment and this entry commit together.
    @Transactional(propagation = Propagation.MANDATORY)
    public void awardPaidOrder(Order order) {
        Account owner = order.getCustomer();
        if (!order.isPaid() || owner == null) return;

        BigDecimal amount = order.getTotalPrice();
        int points = amount.divideToIntegralValue(BigDecimal.valueOf(VND_PER_POINT)).intValueExact();
        if (points > 0 && accounts.adjustLoyaltyPoints(owner.getId(), Role.CUSTOMER, points, 0) == 1) {
            ledger.save(new LoyaltyTransaction(owner, order, EARN, points, amount, LocalDateTime.now(ZONE)));
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public int spendForVipVoucher(Account owner) {
        // This update also serializes VIP issuance for the account before checking for an unused voucher.
        if (accounts.adjustLoyaltyPoints(owner.getId(), Role.CUSTOMER, -VIP_COST, VIP_COST) != 1) {
            throw new IllegalArgumentException("Bạn cần ít nhất 100 Xu để đổi voucher VIP50K.");
        }
        ledger.save(new LoyaltyTransaction(owner, null, REDEEM, -VIP_COST, null, LocalDateTime.now(ZONE)));
        return accounts.getLoyaltyBalance(owner.getId());
    }

    @Transactional(readOnly = true)
    public LoyaltyWalletResponse getWallet(Account owner, int page) {
        if (owner.getRole() != Role.CUSTOMER) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (page < 0 || page > Integer.MAX_VALUE / PAGE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Số trang không hợp lệ.");
        }
        Integer id = owner.getId();
        var entries = ledger.findByAccountIdOrderByIdDesc(id, PageRequest.of(page, PAGE_SIZE));
        var totals = ledger.getTotals(id);
        return new LoyaltyWalletResponse(accounts.getLoyaltyBalance(id), totals.getEarned(), totals.getSpent(),
                VND_PER_POINT, VIP_COST, page, entries.hasNext(), entries.map(this::toEntry).getContent());
    }

    public void includeEarnedPoints(Integer accountId, List<Order> orders) {
        if (orders.isEmpty()) return;
        var byOrder = new HashMap<Integer, Integer>();
        for (var entry : ledger.findByAccountIdAndType(accountId, EARN)) {
            byOrder.put(entry.getOrder().getId(), entry.getDelta());
        }
        orders.forEach(order -> order.setLoyaltyPointsEarned(order.isPaid() ? byOrder.get(order.getId()) : null));
    }

    private LoyaltyWalletResponse.Entry toEntry(LoyaltyTransaction transaction) {
        var order = transaction.getOrder();
        return new LoyaltyWalletResponse.Entry(transaction.getId(), order == null ? null : order.getId(),
                transaction.getType(), transaction.getDelta(), transaction.getPaidAmount(),
                transaction.getCreatedAt().atZone(ZONE).toOffsetDateTime());
    }
}
