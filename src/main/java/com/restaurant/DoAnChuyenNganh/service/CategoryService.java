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
        if (category.getName() == null || category.getName().isBlank() || category.getName().length() > 100)
            throw new IllegalArgumentException("Tên danh mục là bắt buộc, tối đa 100 ký tự.");
        category.setName(category.getName().trim());
        if (category.getId() != null) {
            Category existing = categoryRepository.findById(category.getId()).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy danh mục."));
            existing.setName(category.getName());
            return categoryRepository.save(existing);
        }
        category.setProducts(new java.util.ArrayList<>());
        return categoryRepository.save(category);
    }

    // Xóa một danh mục theo ID
    public void deleteCategory(Integer id) {
        categoryRepository.deleteById(id);
    }
}
