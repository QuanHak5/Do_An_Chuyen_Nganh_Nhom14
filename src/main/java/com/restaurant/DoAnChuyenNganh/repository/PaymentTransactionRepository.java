package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.PaymentTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import java.time.LocalDateTime;
import java.util.Optional;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, String> {
    @Query("select p.order.id from PaymentTransaction p where p.reference = :reference")
    Optional<Integer> findOrderIdByReference(@Param("reference") String reference);

    Optional<PaymentTransaction> findFirstByOrderIdAndStatusOrderByPaidAtDescCreatedAtDesc(
            Integer orderId, PaymentTransaction.Status status);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PaymentTransaction> findFirstByOrderIdAndStatusAndExpiresAtAfterOrderByCreatedAtDesc(
            Integer orderId, PaymentTransaction.Status status, LocalDateTime time);
}
