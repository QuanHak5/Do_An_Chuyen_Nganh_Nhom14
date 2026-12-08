package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.LoyaltyTransaction;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface LoyaltyTransactionRepository extends JpaRepository<LoyaltyTransaction, Long> {
    Slice<LoyaltyTransaction> findByAccountIdOrderByIdDesc(Integer accountId, Pageable pageable);

    List<LoyaltyTransaction> findByAccountIdAndType(Integer accountId, LoyaltyTransaction.Type type);

    @Query("""
            select coalesce(sum(case when t.delta > 0 then t.delta else 0 end), 0) as earned,
                   coalesce(sum(case when t.delta < 0 then -t.delta else 0 end), 0) as spent
            from LoyaltyTransaction t where t.account.id = :accountId
            """)
    Totals getTotals(Integer accountId);

    interface Totals {
        long getEarned();
        long getSpent();
    }
}
