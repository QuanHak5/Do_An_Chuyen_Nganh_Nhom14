package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.RevenueReport;
import com.restaurant.DoAnChuyenNganh.dto.RevenueReport.Granularity;
import com.restaurant.DoAnChuyenNganh.service.RevenueReportService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/revenue")
public class RevenueReportController {
    private final RevenueReportService reports;

    public RevenueReportController(RevenueReportService reports) {
        this.reports = reports;
    }

    @GetMapping
    public ResponseEntity<RevenueReport> revenue(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") Granularity granularity) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(reports.report(from, to, granularity));
    }
}
