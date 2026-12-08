package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.ReceiptDto;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Component
public class ReceiptPdf {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    public byte[] render(ReceiptDto receipt) throws IOException {
        try (var doc = new PDDocument();
             var fontStream = new ClassPathResource("fonts/NotoSans-Regular.ttf").getInputStream();
             var output = new ByteArrayOutputStream()) {
            doc.getDocumentInformation().setTitle("Phiếu thanh toán " + receipt.receiptNumber());
            try (var layout = new Layout(doc, PDType0Font.load(doc, fontStream), receipt.receiptNumber())) {
                layout.newPage();
                layout.paragraph("Đơn #" + receipt.orderId() + " · " + receipt.orderType());
                layout.paragraph("Đặt lúc " + date(receipt.orderedAt()) + " · Thanh toán lúc " + date(receipt.paidAt()));
                if (receipt.tableName() != null) layout.paragraph("Bàn: " + receipt.tableName());
                if (receipt.customerName() != null && !receipt.customerName().isBlank()) {
                    layout.paragraph("Khách hàng: " + receipt.customerName());
                }
                layout.paragraph("Phương thức: " + receipt.paymentMethod() + " · Đã thanh toán");
                layout.tableHeader();
                for (var item : receipt.items()) layout.item(item);
                layout.totals(receipt);
            }
            doc.save(output);
            return output.toByteArray();
        }
    }

    private static String date(LocalDateTime time) {
        return time == null ? "Chưa ghi nhận" : DATE.format(time);
    }

    private static final class Layout implements AutoCloseable {
        private static final float LEFT = 45;
        private static final float RIGHT = PDRectangle.A4.getWidth() - 45;
        private static final float QUANTITY = 282;
        private static final float UNIT_PRICE = 402;
        private static final float LINE_HEIGHT = 15;
        private final PDDocument doc;
        private final PDType0Font font;
        private final String receiptNumber;
        private final DecimalFormat money = new DecimalFormat("#,##0.##",
                DecimalFormatSymbols.getInstance(Locale.forLanguageTag("vi-VN")));
        private PDPageContentStream page;
        private float y;

        Layout(PDDocument doc, PDType0Font font, String receiptNumber) {
            this.doc = doc;
            this.font = font;
            this.receiptNumber = receiptNumber;
        }

        void newPage() throws IOException {
            close();
            var sheet = new PDPage(PDRectangle.A4);
            doc.addPage(sheet);
            page = new PDPageContentStream(doc, sheet);
            y = PDRectangle.A4.getHeight() - 56;
            page.setNonStrokingColor(0.18f, 0.27f, 0.22f);
            text(LEFT, y, "Bếp & Bàn", 23);
            y -= 26;
            text(LEFT, y, "Phiếu thanh toán " + receiptNumber, 15);
            y -= 27;
        }

        void paragraph(String value) throws IOException {
            for (String line : lines(value, RIGHT - LEFT, 10)) {
                text(LEFT, y, line, 10);
                y -= LINE_HEIGHT;
            }
        }

        void tableHeader() throws IOException {
            y -= 13;
            page.setStrokingColor(0.76f, 0.68f, 0.60f);
            page.moveTo(LEFT, y + 14);
            page.lineTo(RIGHT, y + 14);
            page.stroke();
            text(LEFT, y, "Món", 10);
            right(QUANTITY, y, "SL", 10);
            right(UNIT_PRICE, y, "Đơn giá", 10);
            right(RIGHT, y, "Thành tiền", 10);
            y -= 20;
        }

        void item(ReceiptDto.Item item) throws IOException {
            var name = lines(item.name(), QUANTITY - LEFT - 35, 10);
            if (y - LINE_HEIGHT * name.size() < 58) {
                newPage();
                tableHeader();
            }
            right(QUANTITY, y, Integer.toString(item.quantity()), 10);
            right(UNIT_PRICE, y, format(item.unitPrice()), 10);
            right(RIGHT, y, format(item.total()), 10);
            for (String line : name) {
                text(LEFT, y, line, 10);
                y -= LINE_HEIGHT;
            }
            y -= 3;
        }

        void totals(ReceiptDto receipt) throws IOException {
            if (y < 150) newPage();
            y -= 12;
            text(LEFT, y, "Tổng trước giảm", 10);
            right(RIGHT, y, format(receipt.subtotal()), 10);
            if (receipt.voucherCode() != null || receipt.discount().signum() > 0) {
                y -= 18;
                String voucher = receipt.voucherCode() == null ? "" : " (" + receipt.voucherCode() + ")";
                text(LEFT, y, "Giảm giá" + voucher, 10);
                right(RIGHT, y, "- " + format(receipt.discount()), 10);
            }
            y -= 24;
            text(LEFT, y, "Tổng thực thanh toán", 13);
            right(RIGHT, y, format(receipt.total()), 13);
            text(LEFT, y - 28, "Cảm ơn bạn đã dùng bữa tại Bếp & Bàn.", 10);
            text(LEFT, y - 44, "Phiếu thanh toán nội bộ", 9);
        }

        private String format(BigDecimal amount) {
            return money.format(amount) + " đ";
        }

        private List<String> lines(String raw, float maxWidth, int size) throws IOException {
            List<String> result = new ArrayList<>();
            String line = "";
            for (String word : safe(raw).split(" +")) {
                String next = line.isEmpty() ? word : line + " " + word;
                if (width(next, size) <= maxWidth) {
                    line = next;
                    continue;
                }
                if (!line.isEmpty()) result.add(line);
                line = "";
                for (int point : word.codePoints().toArray()) {
                    String character = Character.toString(point);
                    if (width(line + character, size) > maxWidth) {
                        result.add(line);
                        line = "";
                    }
                    line += character;
                }
            }
            result.add(line);
            return result;
        }

        private String safe(String raw) throws IOException {
            String value = Normalizer.normalize(raw, Normalizer.Form.NFC).replaceAll("[\\p{Cc}\\p{Cf}]", " ");
            try {
                font.encode(value);
                return value;
            } catch (IllegalArgumentException unsupported) {
                StringBuilder result = new StringBuilder();
                for (int codePoint : value.codePoints().toArray()) {
                    String character = Character.toString(codePoint);
                    try {
                        font.encode(character);
                        result.append(character);
                    } catch (IllegalArgumentException noGlyph) {
                        result.append('?');
                    }
                }
                return result.toString();
            }
        }

        private float width(String value, int size) throws IOException {
            return font.getStringWidth(value) * size / 1000;
        }

        private void right(float right, float baseline, String raw, int size) throws IOException {
            String value = safe(raw);
            text(right - width(value, size), baseline, value, size);
        }

        private void text(float x, float baseline, String raw, int size) throws IOException {
            page.beginText();
            page.setFont(font, size);
            page.newLineAtOffset(x, baseline);
            page.showText(safe(raw));
            page.endText();
        }

        @Override
        public void close() throws IOException {
            if (page != null) {
                page.close();
                page = null;
            }
        }
    }
}
