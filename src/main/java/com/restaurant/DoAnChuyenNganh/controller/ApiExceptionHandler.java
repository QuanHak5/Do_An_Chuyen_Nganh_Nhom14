package com.restaurant.DoAnChuyenNganh.controller;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<String> invalid(IllegalArgumentException error) { return ResponseEntity.badRequest().body(error.getMessage()); }
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<String> conflict(DataIntegrityViolationException error) {
        return ResponseEntity.status(409).body("Dữ liệu trùng hoặc đang được sử dụng. Vui lòng kiểm tra lại.");
    }
    @ExceptionHandler(PessimisticLockingFailureException.class)
    public ResponseEntity<String> busy(PessimisticLockingFailureException error) {
        return ResponseEntity.status(409).body("Dữ liệu vừa thay đổi. Vui lòng tải lại và thử lại.");
    }
}
