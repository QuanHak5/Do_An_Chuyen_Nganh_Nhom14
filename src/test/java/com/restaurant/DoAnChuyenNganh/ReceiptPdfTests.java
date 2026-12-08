package com.restaurant.DoAnChuyenNganh;

import com.restaurant.DoAnChuyenNganh.dto.ReceiptDto;
import com.restaurant.DoAnChuyenNganh.service.ReceiptPdf;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class ReceiptPdfTests {
    @Test void pdfPaginatesAndPreservesVietnameseAndLargeAmounts() throws Exception {
        var amount = new BigDecimal("123456789.25");
        var items = IntStream.rangeClosed(1, 70)
                .mapToObj(n -> new ReceiptDto.Item(n + ". Cơm tấm sườn nướng và bánh mì trứng ốp la", 2, amount, amount.multiply(BigDecimal.TWO)))
                .toList();
        var subtotal = items.stream().map(ReceiptDto.Item::total).reduce(BigDecimal.ZERO, BigDecimal::add);
        var receipt = new ReceiptDto(58, "BB-58", LocalDateTime.of(2026, 12, 7, 17, 20),
                LocalDateTime.of(2026, 12, 7, 19, 20), "Tại bàn", "Bàn số 3", "Nguyễn Hoàng Ánh",
                items, subtotal, null, BigDecimal.ZERO, subtotal, "Tiền mặt");
        try (var document = Loader.loadPDF(new ReceiptPdf().render(receipt))) {
            assertTrue(document.getNumberOfPages() > 1);
            String extracted = new PDFTextStripper().getText(document);
            assertTrue(extracted.contains("Nguyễn Hoàng Ánh"));
            assertTrue(extracted.contains("70. Cơm tấm sườn nướng"));
            assertTrue(extracted.contains("17.283.950.495 đ"));
            var renderer = new PDFRenderer(document);
            for (int page = 0; page < document.getNumberOfPages(); page++) {
                var image = renderer.renderImageWithDPI(page, 92);
                assertTrue(image.getWidth() > 700);
                String directory = System.getProperty("receipt.render.dir");
                if (directory != null) ImageIO.write(image, "PNG", Path.of(directory, "receipt-" + (page + 1) + ".png").toFile());
            }
        }
    }
}
