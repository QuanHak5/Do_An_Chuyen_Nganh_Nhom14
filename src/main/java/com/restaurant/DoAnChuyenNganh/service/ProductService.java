package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.ProductRequest;
import com.restaurant.DoAnChuyenNganh.entity.Category;
import com.restaurant.DoAnChuyenNganh.entity.Product;
import com.restaurant.DoAnChuyenNganh.repository.CategoryRepository;
import com.restaurant.DoAnChuyenNganh.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ProductService {

    @Autowired
    private ProductRepository productRepository;

    // 1. Gọi thêm kho Danh mục để xử lý
    @Autowired
    private CategoryRepository categoryRepository; 

    public List<Product> getAllProducts() {
        return productRepository.findAll();
    }

    public Product createProduct(ProductRequest request) {
        // Rút danh mục thật từ Database
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Danh mục có ID: " + request.getCategoryId()));

        // Nặn ra món ăn mới
        Product product = Product.builder()
                .name(request.getName())
                .price(request.getPrice())
                .imageUrl(request.getImageUrl())
                .status(request.getStatus())
                .category(category)
                .build();
            return productRepository.save(product);
    }
    
    // 2. Hàm cập nhật sản phẩm đã có (Dùng cho PUT)
    public Product updateProduct(Integer id, ProductRequest request) {
        // Tìm món ăn cũ trong Database
        Product existingProduct = productRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Sản phẩm có ID: " + id));

        // Rút danh mục thật từ Database
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Danh mục có ID: " + request.getCategoryId()));

        // Cập nhật thông tin mới
        existingProduct.setName(request.getName());
        existingProduct.setPrice(request.getPrice());
        existingProduct.setStatus(request.getStatus());
        existingProduct.setCategory(category);

        // FIX BUG 3: Chỉ cập nhật link ảnh nếu client có gửi link mới lên
        String newImageUrl = request.getImageUrl();
        if (newImageUrl != null && !newImageUrl.trim().isEmpty()) {
            existingProduct.setImageUrl(newImageUrl.trim());
        }

        return productRepository.save(existingProduct);
    }
    
    public void deleteProduct(Integer id) {
        productRepository.deleteById(id);
    }
}