package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.entity.Category;
import com.restaurant.DoAnChuyenNganh.service.CategoryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    @Autowired
    private CategoryService categoryService;

    // API Lấy danh sách tất cả danh mục (Phương thức GET)
    @GetMapping
    public List<Category> getAllCategories() {
        return categoryService.getAllCategories();
    }

    // API Thêm mới một danh mục (Phương thức POST)
    @PostMapping
    public Category createCategory(@RequestBody Category category) {
        category.setId(null);
        return categoryService.saveCategory(category);
    }
    // API Cập nhật danh mục (Phương thức PUT)
@PutMapping("/{id}")
public Category updateCategory(@PathVariable Integer id, @RequestBody Category category) {
    category.setId(id); // Đảm bảo ID khớp với đường dẫn
    return categoryService.saveCategory(category);
}

// API Xóa danh mục (Phương thức DELETE)
@DeleteMapping("/{id}")
public void deleteCategory(@PathVariable Integer id) {
    categoryService.deleteCategory(id);
}
}
