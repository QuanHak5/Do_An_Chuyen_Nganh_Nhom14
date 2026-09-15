package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.DiningTable;
import com.restaurant.DoAnChuyenNganh.repository.DiningTableRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class DiningTableService {

    @Autowired
    private DiningTableRepository diningTableRepository;

    public List<DiningTable> getAllTables() {
        return diningTableRepository.findAll();
    }

    public DiningTable saveTable(DiningTable table) {
        return diningTableRepository.save(table);
    }

    public void deleteTable(Integer id) {
        diningTableRepository.deleteById(id);
    }
}