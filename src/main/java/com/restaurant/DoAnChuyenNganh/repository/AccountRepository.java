package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AccountRepository extends JpaRepository<Account, Integer> {
    
    // Tìm tài khoản theo username (Dùng cho chức năng Đăng nhập sau này)
    Account findByUsername(String username);

    // Kiểm tra xem username đã tồn tại chưa (Dùng cho chức năng Đăng ký)
    boolean existsByUsername(String username);

    // Lấy danh sách tài khoản theo Role - dùng cho dropdown "Gán tài xế" ở POS
    List<Account> findByRole(Role role);

    @Modifying
    @Query("""
            update Account a set a.loyaltyPoints = coalesce(a.loyaltyPoints, 0) + :delta
            where a.id = :accountId and a.role = :role and coalesce(a.loyaltyPoints, 0) >= :minimum
            """)
    int adjustLoyaltyPoints(Integer accountId, Role role, int delta, int minimum);

    @Query("select coalesce(a.loyaltyPoints, 0) from Account a where a.id = :accountId")
    int getLoyaltyBalance(Integer accountId);
}
