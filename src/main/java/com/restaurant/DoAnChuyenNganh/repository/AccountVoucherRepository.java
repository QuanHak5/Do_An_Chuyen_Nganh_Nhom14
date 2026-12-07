package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.AccountVoucher;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AccountVoucherRepository extends JpaRepository<AccountVoucher, Integer> {
    List<AccountVoucher> findByAccountIdOrderByUsedAscClaimedAtDesc(Integer accountId);
    Optional<AccountVoucher> findFirstByAccountIdAndVoucherCodeIgnoreCaseAndUsedFalse(Integer accountId, String code);
    boolean existsByAccountIdAndVoucherIdAndUsedFalse(Integer accountId, Integer voucherId);
    boolean existsByAccountIdAndVoucherId(Integer accountId, Integer voucherId);
}
