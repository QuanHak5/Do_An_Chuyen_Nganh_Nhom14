package com.restaurant.DoAnChuyenNganh.dto;

// Only these fields can be supplied to the public registration endpoint.
public record RegisterRequest(String username, String password, String fullName, String phoneNumber) { }
