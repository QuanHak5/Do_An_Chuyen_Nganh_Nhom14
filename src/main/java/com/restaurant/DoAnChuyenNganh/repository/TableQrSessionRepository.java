package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.TableQrSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface TableQrSessionRepository extends JpaRepository<TableQrSession, Long> {
    Optional<TableQrSession> findByTableIdAndActiveMarker(Integer tableId, Integer activeMarker);
    Optional<TableQrSession> findByPublicToken(String publicToken);

    @Query("select s.tableId from TableQrSession s where s.publicToken = :token")
    Optional<Integer> findTableId(String token);

    @Modifying
    @Query("update TableQrSession s set s.activeMarker = null where s.tableId = :tableId and s.activeMarker = 1")
    void closeForTable(Integer tableId);
}
