package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.PaymentMethod;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentMethodRepository extends JpaRepository<PaymentMethod, Integer> {
    List<PaymentMethod> findByAccountIdOrderByIsDefaultDescLinkedAtDesc(Integer accountId);
    Optional<PaymentMethod> findByIdAndAccountId(Integer id, Integer accountId);
}
