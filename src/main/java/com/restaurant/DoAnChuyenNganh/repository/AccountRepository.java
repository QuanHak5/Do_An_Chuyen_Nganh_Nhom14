package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AccountRepository extends JpaRepository<Account, Integer> {
    
    // Tìm tài khoản theo username (Dùng cho chức năng Đăng nhập sau này)
    Account findByUsername(String username);

    // Kiểm tra xem username đã tồn tại chưa (Dùng cho chức năng Đăng ký)
    boolean existsByUsername(String username);
}