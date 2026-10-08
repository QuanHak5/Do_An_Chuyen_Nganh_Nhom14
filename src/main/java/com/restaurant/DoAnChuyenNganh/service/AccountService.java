package com.restaurant.DoAnChuyenNganh.service;
import java.util.List;
import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AccountService {
    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private PasswordEncoder passwordEncoder; 

    public Account register(Account account) {
        if (accountRepository.existsByUsername(account.getUsername())) {
            throw new RuntimeException("Tên đăng nhập đã tồn tại!");
        }

        // BẢO MẬT: Ép cứng quyền CUSTOMER, không cho phép client tự gửi quyền lên
        account.setRole(Role.CUSTOMER);

        // MÃ HÓA MẬT KHẨU
        String rawPassword = account.getPassword();
        account.setPassword(passwordEncoder.encode(rawPassword));

        return accountRepository.save(account);
    }
    
    public String login(String username, String password) {
        // 1. Tìm tài khoản trong Database
        Account account = accountRepository.findByUsername(username);
        if (account == null) {
            throw new RuntimeException("Tài khoản không tồn tại!");
        }

        // 2. So sánh mật khẩu người dùng nhập với mật khẩu đã mã hóa trong DB
        if (!passwordEncoder.matches(password, account.getPassword())) {
            throw new RuntimeException("Sai mật khẩu!");
        }

        // 3. Nếu đúng hết, tạo và trả về JWT Token
        return jwtUtil.generateToken(account.getUsername(), account.getRole().name());
    }

    // TÍNH NĂNG MỚI: Dành cho ADMIN nâng cấp/hạ cấp quyền nhân viên
    public Account changeAccountRole(Integer accountId, Role newRole) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản có ID: " + accountId));
        
        account.setRole(newRole);
        return accountRepository.save(account);
    }
    // Xem danh sách tất cả tài khoản
    public List<Account> getAllAccounts() {
        return accountRepository.findAll();
    }
        // Xem danh sách tài khoản theo Role - dùng cho dropdown "Gán tài xế" ở POS
    public List<Account> getAccountsByRole(Role role) {
        return accountRepository.findByRole(role);
    }

    // Xem chi tiết 1 tài khoản theo ID
    public Account getAccountById(Integer id) {
        return accountRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản có ID: " + id));
    }

    // Xóa tài khoản theo ID
    public void deleteAccount(Integer id) {
        if (!accountRepository.existsById(id)) {
            throw new RuntimeException("Không tìm thấy tài khoản có ID: " + id);
        }
        accountRepository.deleteById(id);
    }
}