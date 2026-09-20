package com.restaurant.DoAnChuyenNganh.dto;

import lombok.Getter;
import lombok.Setter;
import java.util.List;

@Getter
@Setter
public class OrderRequest {
    private String customerName;
    private String customerPhone;
    private String deliveryAddress;
    private String note;
    
    // Danh sách các món khách đặt
    private List<ItemRequest> items;

    @Getter
    @Setter
    public static class ItemRequest {
        private Integer productId;
        private Integer quantity;
    }
}