package com.restaurant.DoAnChuyenNganh.controller;

import com.restaurant.DoAnChuyenNganh.dto.ReceiptDto;
import com.restaurant.DoAnChuyenNganh.service.ReceiptPdf;
import com.restaurant.DoAnChuyenNganh.service.ReceiptService;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

@RestController
@RequestMapping("/api/orders/{id}/receipt")
@PreAuthorize("hasAnyAuthority('ADMIN','STAFF','CUSTOMER')")
public class ReceiptController {
    private final ReceiptService receipts;
    private final ReceiptPdf pdf;

    public ReceiptController(ReceiptService receipts, ReceiptPdf pdf) {
        this.receipts = receipts;
        this.pdf = pdf;
    }

    @GetMapping
    public ResponseEntity<ReceiptDto> getReceipt(@PathVariable Integer id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(receipts.getReceipt(id));
    }

    @GetMapping(value = "/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> download(@PathVariable Integer id) throws IOException {
        byte[] content = pdf.render(receipts.getReceipt(id));
        String filename = ContentDisposition.attachment().filename("BepVaBan_HoaDon_" + id + ".pdf").build().toString();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, filename).body(content);
    }
}
