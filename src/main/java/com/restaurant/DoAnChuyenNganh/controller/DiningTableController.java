package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.DiningTable;
import com.restaurant.DoAnChuyenNganh.service.DiningTableService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tables")
public class DiningTableController {

    @Autowired
    private DiningTableService diningTableService;

    @GetMapping
    public List<DiningTable> getAllTables() {
        return diningTableService.getAllTables();
    }

    @PostMapping
    public DiningTable createTable(@RequestBody DiningTable table) {
        table.setId(null);
        return diningTableService.saveTable(table);
    }

    @PutMapping("/{id}")
    public DiningTable updateTable(@PathVariable Integer id, @RequestBody DiningTable table) {
        table.setId(id);
        return diningTableService.saveTable(table);
    }

    @DeleteMapping("/{id}")
    public void deleteTable(@PathVariable Integer id) {
        diningTableService.deleteTable(id);
    }
}
