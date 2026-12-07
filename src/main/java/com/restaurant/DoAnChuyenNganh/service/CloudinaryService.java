package com.restaurant.DoAnChuyenNganh.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.util.Map;

@Service
public class CloudinaryService {

    @Autowired
    private Cloudinary cloudinary;

    public String uploadImage(MultipartFile file) throws IOException {
        if (file.isEmpty() || file.getSize() > 5 * 1024 * 1024) throw new IllegalArgumentException("Ảnh phải nhỏ hơn hoặc bằng 5MB.");
        byte[] bytes = file.getBytes();
        // Inspect the image header before decoding to reject non-images and oversized dimensions.
        try (var input = javax.imageio.ImageIO.createImageInputStream(new java.io.ByteArrayInputStream(bytes))) {
            var readers = javax.imageio.ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new IllegalArgumentException("File không phải ảnh JPEG, PNG hoặc GIF.");
            var reader = readers.next();
            try {
                String format = reader.getFormatName().toLowerCase(java.util.Locale.ROOT);
                if (!java.util.Set.of("jpeg", "jpg", "png", "gif").contains(format)) throw new IllegalArgumentException("Định dạng ảnh không hỗ trợ.");
                reader.setInput(input);
                if ((long) reader.getWidth(0) * reader.getHeight(0) > 25_000_000L) throw new IllegalArgumentException("Kích thước ảnh quá lớn.");
            } finally { reader.dispose(); }
        }
        // Tải ảnh lên Cloudinary
        Map uploadResult = cloudinary.uploader().upload(bytes, ObjectUtils.asMap("resource_type", "image"));
        // Trả về đường link URL tĩnh của bức ảnh
        return uploadResult.get("secure_url").toString();
    }
}
