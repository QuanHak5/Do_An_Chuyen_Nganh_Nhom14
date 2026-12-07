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
        validate(request);
        // Rút danh mục thật từ Database
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy Danh mục có ID: " + request.getCategoryId()));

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
        validate(request);
        // Tìm món ăn cũ trong Database
        Product existingProduct = productRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy Sản phẩm có ID: " + id));

        // Rút danh mục thật từ Database
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy Danh mục có ID: " + request.getCategoryId()));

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

    private void validate(ProductRequest request) {
        if (request.getName() == null || request.getName().isBlank() || request.getName().length() > 255
                || request.getCategoryId() == null || request.getStatus() == null
                || request.getPrice() == null || request.getPrice().signum() <= 0
                || request.getPrice().compareTo(new java.math.BigDecimal("99999999.99")) > 0 || request.getPrice().scale() > 2)
            throw new IllegalArgumentException("Tên món, danh mục, trạng thái và giá dương (tối đa 2 chữ số thập phân) là bắt buộc.");
        if (request.getImageUrl() != null && !request.getImageUrl().isBlank()
                && (request.getImageUrl().length() > 255 || !request.getImageUrl().startsWith("https://")))
            throw new IllegalArgumentException("Ảnh phải có URL HTTPS hợp lệ, tối đa 255 ký tự.");
    }
}
