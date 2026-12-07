package com.restaurant.DoAnChuyenNganh.dto;

import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
public class OrderRequest {
    private OrderType orderType; 
    private Integer tableId;     
    
    private String customerName;
    private String customerPhone;
    private String deliveryAddress;
    private String note;
    private LocalDateTime reservationTime;
    private String voucherCode;
    private String paymentMethod;
    
    private List<ItemRequest> items;

    @Getter
    @Setter
    public static class ItemRequest {
        private Integer productId;
        private Integer quantity;
    }
}