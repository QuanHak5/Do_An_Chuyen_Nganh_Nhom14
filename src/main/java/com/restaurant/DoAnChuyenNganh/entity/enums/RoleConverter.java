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
        // Older databases stored STAFF as EMPLOYEE; keep that value compatible on writes too.
        return role == Role.STAFF ? "EMPLOYEE" : role.name();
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
