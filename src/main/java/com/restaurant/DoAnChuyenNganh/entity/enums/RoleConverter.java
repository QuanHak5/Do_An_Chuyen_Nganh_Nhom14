package com.restaurant.DoAnChuyenNganh.entity.enums;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class RoleConverter implements AttributeConverter<Role, String> {

    @Override
    public String convertToDatabaseColumn(Role role) {
        if (role == null) {
            return null;
        }
        return role.name();
    }

    @Override
    public Role convertToEntityAttribute(String storedRole) {
        if (storedRole == null) {
            return null;
        }
        if ("EMPLOYEE".equalsIgnoreCase(storedRole)) {
            return Role.STAFF;
        }
        return Role.valueOf(storedRole);
    }
}
