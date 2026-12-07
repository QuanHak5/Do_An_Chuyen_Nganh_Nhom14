package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Account;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.repository.AccountRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderAccessService {
    @Autowired private AccountRepository accounts;
    @Autowired private OrderRepository orders;
    public Account requireAccount(String username) {
        Account account = username == null ? null : accounts.findByUsername(username);
        if (account == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Vui lòng đăng nhập.");
        return account;
    }
    public Order requireAccess(Integer orderId, String username) {
        Account account = requireAccount(username);
        Order order = orders.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng."));
        if (!canAccess(order, account)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập đơn này.");
        return order;
    }
    public boolean canAccess(Order order, Account account) {
        return account.getRole() == Role.ADMIN || account.getRole() == Role.STAFF
                || (account.getRole() == Role.CUSTOMER && order.getCustomer() != null
                    && order.getCustomer().getId().equals(account.getId()))
                || (account.getRole() == Role.DRIVER && order.getDriver() != null
                    && order.getDriver().getId().equals(account.getId()));
    }
}
