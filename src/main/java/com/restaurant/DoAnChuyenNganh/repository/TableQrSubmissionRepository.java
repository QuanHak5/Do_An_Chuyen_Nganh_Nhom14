package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.TableQrSubmission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface TableQrSubmissionRepository extends JpaRepository<TableQrSubmission, Long> {
    Optional<TableQrSubmission> findBySessionIdAndRequestKey(Long sessionId, String requestKey);
}
