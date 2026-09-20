package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.ProductRequest;
import com.restaurant.DoAnChuyenNganh.entity.Product;
import com.restaurant.DoAnChuyenNganh.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    @Autowired
    private ProductService productService;

    @GetMapping
    public List<Product> getAllProducts() {
        return productService.getAllProducts();
    }

    // API Thêm món ăn mới
    @PostMapping
    public Product createProduct(@RequestBody ProductRequest request) {
        return productService.createProduct(request); // Gọi hàm createProduct
    }
    
    // API Cập nhật món ăn
    @PutMapping("/{id}")
    public Product updateProduct(@PathVariable Integer id, @RequestBody ProductRequest request) {
        return productService.updateProduct(id, request); // Gọi hàm updateProduct
    }

// API Xóa sản phẩm (Phương thức DELETE)
@DeleteMapping("/{id}")
public void deleteProduct(@PathVariable Integer id) {
    productService.deleteProduct(id);
}
}