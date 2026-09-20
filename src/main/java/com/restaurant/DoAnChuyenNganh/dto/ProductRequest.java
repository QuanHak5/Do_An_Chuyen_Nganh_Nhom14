package com.restaurant.DoAnChuyenNganh.dto;

import com.restaurant.DoAnChuyenNganh.entity.enums.ProductStatus;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;

@Getter
@Setter
public class ProductRequest {
    private String name;
    private BigDecimal price;
    private String imageUrl;
    private ProductStatus status;
    private Integer categoryId; // Chỉ cần nhận ID của danh mục từ Swagger
}