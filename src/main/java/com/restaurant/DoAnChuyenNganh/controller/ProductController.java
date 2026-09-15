package com.restaurant.DoAnChuyenNganh.controller;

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

    @PostMapping
    public Product createProduct(@RequestBody Product product) {
        return productService.saveProduct(product);
    }
    // API Cập nhật sản phẩm (Phương thức PUT)
@PutMapping("/{id}")
public Product updateProduct(@PathVariable Integer id, @RequestBody Product product) {
    product.setId(id);
    return productService.saveProduct(product);
}

// API Xóa sản phẩm (Phương thức DELETE)
@DeleteMapping("/{id}")
public void deleteProduct(@PathVariable Integer id) {
    productService.deleteProduct(id);
}
}