package com.restaurant.DoAnChuyenNganh.service;
import java.util.List;
import com.restaurant.DoAnChuyenNganh.config.JwtUtil;
import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.dto.RegisterRequest;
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

    public Account register(RegisterRequest request) {
        if (request.username() == null || !request.username().matches("[A-Za-z0-9_.-]{3,50}"))
            throw new IllegalArgumentException("Tên đăng nhập từ 3 đến 50 ký tự: chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.");
        if (request.password() == null || request.password().length() < 6
                || request.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Mật khẩu tối thiểu 6 ký tự và tối đa 72 byte.");
        if (request.fullName() == null || request.fullName().isBlank() || request.fullName().length() > 100
                || request.phoneNumber() == null || !request.phoneNumber().matches("[+0-9 ()-]{8,20}"))
            throw new IllegalArgumentException("Họ tên hoặc số điện thoại không hợp lệ.");
        Account account = new Account();
        account.setUsername(request.username()); account.setPassword(request.password());
        account.setFullName(request.fullName().trim()); account.setPhoneNumber(request.phoneNumber().trim());
        if (accountRepository.existsByUsername(account.getUsername())) {
            throw new IllegalArgumentException("Tên đăng nhập đã tồn tại!");
        }

        // BẢO MẬT: Ép cứng quyền CUSTOMER, không cho phép client tự gửi quyền lên
        account.setRole(Role.CUSTOMER);

        // MÃ HÓA MẬT KHẨU
        String rawPassword = account.getPassword();
        account.setPassword(passwordEncoder.encode(rawPassword));

        return accountRepository.save(account);
    }
    
    public String login(String username, String password) {
        if (username == null || password == null || username.isBlank() || password.isBlank())
            throw new IllegalArgumentException("Vui lòng nhập tên đăng nhập và mật khẩu.");
        // 1. Tìm tài khoản trong Database
        Account account = accountRepository.findByUsername(username);
        if (account == null) {
            throw new IllegalArgumentException("Tên đăng nhập hoặc mật khẩu không đúng.");
        }

        // 2. So sánh mật khẩu người dùng nhập với mật khẩu đã mã hóa trong DB
        if (!passwordEncoder.matches(password, account.getPassword())) {
            throw new IllegalArgumentException("Tên đăng nhập hoặc mật khẩu không đúng.");
        }

        // 3. Nếu đúng hết, tạo và trả về JWT Token
        return jwtUtil.generateToken(account.getUsername(), account.getRole().name());
    }

    // TÍNH NĂNG MỚI: Dành cho ADMIN nâng cấp/hạ cấp quyền nhân viên
    public Account changeAccountRole(Integer accountId, Role newRole) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản có ID: " + accountId));
        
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
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản có ID: " + id));
    }

    // Xóa tài khoản theo ID
    public void deleteAccount(Integer id) {
        if (!accountRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy tài khoản có ID: " + id);
        }
        accountRepository.deleteById(id);
    }
}
