package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Category;
import com.restaurant.DoAnChuyenNganh.repository.CategoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CategoryService {

    @Autowired
    private CategoryRepository categoryRepository;

    // Lấy danh sách tất cả danh mục
    public List<Category> getAllCategories() {
        return categoryRepository.findAll();
    }

    // Lưu mới hoặc cập nhật một danh mục
    public Category saveCategory(Category category) {
        return categoryRepository.save(category);
    }

    // Xóa một danh mục theo ID
    public void deleteCategory(Integer id) {
        categoryRepository.deleteById(id);
    }
}