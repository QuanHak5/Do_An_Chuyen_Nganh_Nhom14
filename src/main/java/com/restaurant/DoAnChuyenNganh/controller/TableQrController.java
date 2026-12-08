package com.restaurant.DoAnChuyenNganh.controller;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.qrcode.QRCodeWriter;
import com.restaurant.DoAnChuyenNganh.dto.TableQrDto.*;
import com.restaurant.DoAnChuyenNganh.service.TableQrService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/table-qr")
public class TableQrController {
    private static final String OPERATORS = "hasAnyAuthority('ADMIN','STAFF')";
    private final TableQrService tables;

    public TableQrController(TableQrService tables) {
        this.tables = tables;
    }

    @GetMapping("/tables/{id}")
    @PreAuthorize(OPERATORS)
    public ResponseEntity<OperatorSession> getOperatorSession(@PathVariable Integer id) {
        return privateBody(tables.getOperatorSession(id));
    }

    @PostMapping("/tables/{id}/sessions")
    @PreAuthorize(OPERATORS)
    public ResponseEntity<OperatorSession> activate(@PathVariable Integer id) {
        return privateBody(tables.activate(id));
    }

    @DeleteMapping("/tables/{id}/sessions/{token}")
    @PreAuthorize(OPERATORS)
    public ResponseEntity<Void> close(@PathVariable Integer id, @PathVariable UUID token) {
        tables.close(id, token);
        return ResponseEntity.noContent().build();
    }

    @GetMapping(value = "/tables/{id}/image", produces = MediaType.IMAGE_PNG_VALUE)
    @PreAuthorize(OPERATORS)
    public ResponseEntity<byte[]> image(@PathVariable Integer id, @RequestParam String origin) throws IOException, WriterException {
        String base = validateOrigin(origin);
        var session = tables.getOperatorSession(id);
        if (session.token() == null) throw new ResponseStatusException(HttpStatus.GONE, "Bàn chưa có phiên QR hoạt động.");
        var matrix = new QRCodeWriter().encode(base + "/table-order/" + session.token(), BarcodeFormat.QR_CODE, 320, 320);
        var image = new BufferedImage(matrix.getWidth(), matrix.getHeight(), BufferedImage.TYPE_BYTE_BINARY);
        for (int y = 0; y < matrix.getHeight(); y++) {
            for (int x = 0; x < matrix.getWidth(); x++) image.setRGB(x, y, matrix.get(x, y) ? 0xFF000000 : 0xFFFFFFFF);
        }
        try (var output = new ByteArrayOutputStream()) {
            ImageIO.write(image, "png", output);
            return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).cacheControl(CacheControl.noStore()).body(output.toByteArray());
        }
    }

    @GetMapping("/sessions/{token}")
    public ResponseEntity<PublicSession> getPublicSession(@PathVariable UUID token) {
        return privateBody(tables.getPublicSession(token));
    }

    @PostMapping("/sessions/{token}/verify")
    public ResponseEntity<PublicSession> verify(@PathVariable UUID token, @RequestBody VerifyRequest request) {
        return privateBody(tables.verify(token, request.pin()));
    }

    @PostMapping("/sessions/{token}/orders")
    public ResponseEntity<CartResult> submit(@PathVariable UUID token, @RequestBody CartRequest request) {
        return privateBody(tables.submit(token, request));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ProblemDetail> statusError(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).cacheControl(CacheControl.noStore()).body(error.getBody());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<ProblemDetail> badRequest(IllegalArgumentException error) {
        return ResponseEntity.badRequest().cacheControl(CacheControl.noStore())
                .body(ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.getMessage()));
    }

    private static <T> ResponseEntity<T> privateBody(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    private static String validateOrigin(String value) {
        if (value.length() > 260) throw new IllegalArgumentException("Địa chỉ website quá dài.");
        URI origin = URI.create(value);
        if (!List.of("http", "https").contains(origin.getScheme() == null ? "" : origin.getScheme())
                || origin.getHost() == null || origin.getPort() > 65535 || origin.getUserInfo() != null
                || origin.getRawQuery() != null || origin.getRawFragment() != null
                || !List.of("", "/").contains(origin.getRawPath())) {
            throw new IllegalArgumentException("Nhập địa chỉ gốc của website, ví dụ https://bepvaban.example.");
        }
        return origin.getScheme() + "://" + origin.getRawAuthority();
    }
}
