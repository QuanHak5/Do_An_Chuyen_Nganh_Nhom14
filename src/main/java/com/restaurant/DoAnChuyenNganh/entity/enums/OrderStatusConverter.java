package com.restaurant.DoAnChuyenNganh.entity.enums;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class OrderStatusConverter implements AttributeConverter<OrderStatus, String> {

    @Override
    public String convertToDatabaseColumn(OrderStatus status) {
        if (status == null) {
            return null;
        }
        // Keep supporting databases whose completed state predates PAID.
        return status == OrderStatus.PAID ? "COMPLETED" : status.name();
    }

    @Override
    public OrderStatus convertToEntityAttribute(String storedStatus) {
        if (storedStatus == null) {
            return null;
        }
        if ("COMPLETED".equalsIgnoreCase(storedStatus)) {
            return OrderStatus.PAID;
        }
        return OrderStatus.valueOf(storedStatus);
    }
}
