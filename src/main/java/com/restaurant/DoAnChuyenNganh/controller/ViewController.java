package com.restaurant.DoAnChuyenNganh.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * ViewController KHÔNG xử lý dữ liệu, chỉ đóng vai trò "router" trả về khung
 * HTML (Thymeleaf template). Toàn bộ dữ liệu vẫn do JavaScript trong các file
 * HTML tự gọi sang các @RestController khác (dưới /api/**) bằng JWT lấy từ
 * localStorage - y hệt cơ chế cũ, không có gì thay đổi ở tầng đó.
 *
 * QUAN TRỌNG: dùng @Controller (không phải @RestController) và trả về String
 * là TÊN của template (không có đuôi .html, không có dấu "/" ở đầu) - Spring
 * sẽ tự tìm file tương ứng trong src/main/resources/templates/.
 */
@Controller
public class ViewController {
    @GetMapping("/receipt/{id}")
    public String receipt() {
        return "receipt";
    }

    @GetMapping("/table-order/{token}")
    public String tableOrder() {
        return "table-order";
    }

    @GetMapping("/")
    public String index() {
        // -> templates/index.html (trang khách hàng đặt Delivery - Phase 4)
        return "index";
    }

    @GetMapping("/login")
    public String login() {
        return "login";
    }

    @GetMapping("/register")
    public String register() {
        return "register";
    }

    @GetMapping("/dashboard")
    public String dashboard() {
        return "dashboard";
    }

    @GetMapping("/admin/revenue")
    public String revenue() {
        return "admin-revenue";
    }

    @GetMapping("/pos")
    public String pos() {
        return "pos";
    }

    @GetMapping("/menu")
    public String menu() {
        return "menu";
    }

    @GetMapping("/driver")
    public String driver() {
        return "driver";
    }

    @GetMapping("/admin/employees")
    public String employees() {
        // -> templates/employees.html (Quản lý nhân viên - chỉ ADMIN)
        return "employees";
    }

    @GetMapping("/chat")
    public String chat() {
        // -> templates/chat.html (Chat Box theo đơn hàng - dùng chung mọi role)
        return "chat";
    }
    @GetMapping("/admin/orders")
    public String adminOrders() {
        return "admin-orders";
    }
    @GetMapping("/customer-orders")
    public String customerOrders() {
        return "customer-orders"; // Trả về file customer-orders.html
    }

    @GetMapping("/account")
    public String customerAccount() {
        return "account";
    }
}
