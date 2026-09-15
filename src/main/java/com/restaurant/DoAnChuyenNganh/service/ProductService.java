package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.entity.Product;
import com.restaurant.DoAnChuyenNganh.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ProductService {

    @Autowired
    private ProductRepository productRepository;

    // Lấy danh sách tất cả sản phẩm
    public List<Product> getAllProducts() {
        return productRepository.findAll();
    }

    // Lưu mới hoặc cập nhật một sản phẩm
    public Product saveProduct(Product product) {
        return productRepository.save(product);
    }
    
    // Xóa một sản phẩm theo ID
    public void deleteProduct(Integer id) {
        productRepository.deleteById(id);
    }
}