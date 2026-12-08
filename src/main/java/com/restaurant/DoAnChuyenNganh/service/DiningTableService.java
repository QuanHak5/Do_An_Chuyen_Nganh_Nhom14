package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.DiningTable;
import com.restaurant.DoAnChuyenNganh.repository.DiningTableRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import com.restaurant.DoAnChuyenNganh.config.SecurityUtils;
import com.restaurant.DoAnChuyenNganh.entity.enums.Role;
import com.restaurant.DoAnChuyenNganh.entity.enums.TableStatus;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import com.restaurant.DoAnChuyenNganh.repository.TableQrSessionRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class DiningTableService {

    @Autowired
    private DiningTableRepository diningTableRepository;
    @Autowired private OrderRepository orders;
    @Autowired private OrderAccessService access;
    @Autowired private TableQrSessionRepository qrSessions;

    public List<DiningTable> getAllTables() {
        return diningTableRepository.findAll();
    }

    @Transactional
    public DiningTable saveTable(DiningTable table) {
        Role role = access.requireAccount(SecurityUtils.getCurrentUsername()).getRole();
        if (table.getId() != null) {
            DiningTable existing = diningTableRepository.findLockedById(table.getId()).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bàn."));
            if (role == Role.STAFF && (!existing.getName().equals(table.getName()) || !Objects.equals(existing.getCapacity(), table.getCapacity())
                    || table.getStatus() != TableStatus.AVAILABLE))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Nhân viên chỉ được giải phóng bàn trống bị kẹt trạng thái.");
            if (role != Role.STAFF) validate(table);
            boolean active = orders.findFirstByDiningTableIdAndStatusIn(table.getId(), OrderService.ACTIVE_STATUSES).isPresent();
            if (active && existing.getStatus() != table.getStatus()) throw new IllegalArgumentException("Bàn có đơn đang hoạt động, hãy xử lý đơn trước.");
            if (existing.getStatus() != table.getStatus()) qrSessions.closeForTable(table.getId());
            existing.setName(table.getName().trim()); existing.setCapacity(table.getCapacity()); existing.setStatus(table.getStatus());
            return diningTableRepository.save(existing);
        }
        if (role != Role.ADMIN) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        validate(table);
        table.setName(table.getName().trim());
        table.setStatus(TableStatus.AVAILABLE);
        return diningTableRepository.save(table);
    }

    private void validate(DiningTable table) {
        if (table.getName() == null || table.getName().isBlank() || table.getName().length() > 50
                || table.getCapacity() == null || table.getCapacity() < 1 || table.getCapacity() > 100 || table.getStatus() == null) {
            throw new IllegalArgumentException("Tên bàn, sức chứa từ 1 đến 100 và trạng thái là bắt buộc.");
        }
    }

    @Transactional
    public void deleteTable(Integer id) {
        diningTableRepository.findLockedById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bàn."));
        if (orders.findFirstByDiningTableIdAndStatusIn(id, OrderService.ACTIVE_STATUSES).isPresent())
            throw new IllegalArgumentException("Không thể xóa bàn đang có đơn.");
        qrSessions.closeForTable(id);
        diningTableRepository.deleteById(id);
    }
}
