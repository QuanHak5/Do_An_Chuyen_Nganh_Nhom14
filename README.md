tên của csdl là: restaurant_db
[huongdan.docx](https://github.com/user-attachments/files/32258178/huongdan.docx)
[Deploy on Render (gói Free)]

1. Push mã nguồn lên GitHub.
2. Trên Render chọn **New → Web Service**, kết nối repository này. Render sẽ nhận `Dockerfile` để build.
3. Chọn **Free** cho gói dịch vụ.
4. Trong **Environment**, thêm `SPRING_PROFILES_ACTIVE=cloud` cùng các biến `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` và `JWT_SECRET`. Nếu dùng VNPay/Cloudinary, thêm `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
5. Deploy. Render tự cấp `PORT`; ứng dụng đã được cấu hình để lắng nghe cổng đó.

Ứng dụng đọc thông tin kết nối MySQL và khóa từ biến môi trường; không đưa thông tin bí mật vào Git. `DB_URL` là JDBC URL của MySQL Clever Cloud (dạng `jdbc:mysql://host:3306/database?useSSL=false&serverTimezone=UTC`). Database Clever Cloud phải còn hoạt động và cho phép kết nối từ Render. Gói Free sẽ sleep sau 15 phút không có traffic và cần khoảng một phút để khởi động lại.

## Doanh thu và thanh toán

Tài khoản ADMIN có thể mở **Doanh thu** tại `/admin/revenue`. Dashboard tổng hợp các biên nhận thành công theo giờ Việt Nam. Đơn cũ thiếu ngày thu được báo riêng.

Trong môi trường VNPay Sandbox, cấu hình địa chỉ trả về tại `/api/payment/vnpay_return` và địa chỉ IPN tại `/api/payment/vnpay_ipn`. IPN hợp lệ ghi nhận thanh toán, còn trang trả về hiển thị kết quả đã xác minh. Phương thức đã lưu dẫn khách sang VNPay để hoàn tất thanh toán.
