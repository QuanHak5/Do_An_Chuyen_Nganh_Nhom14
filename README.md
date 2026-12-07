# DoAnChuyenNganh — Quản lý nhà hàng

Spring Boot 3.3, Java 21, MySQL, Thymeleaf, JWT, WebSocket, VNPay và Cloudinary.

## Chạy trên máy hiện tại

1. Bật MySQL và tạo database `restaurant_db` nếu chưa có.
2. Chạy từ thư mục gốc:

   ```powershell
   .\mvnw.cmd spring-boot:run
   ```

3. Mở `http://localhost:8081`. Cấu hình mặc định dùng MySQL local, tài khoản `root`, mật khẩu trống. Đổi bằng `LOCAL_DB_URL`, `LOCAL_DB_USERNAME`, `LOCAL_DB_PASSWORD` nếu cần.

Các thông tin dịch vụ cũ trên máy này đã được chuyển vào `.local/application-secrets.properties`, được Git bỏ qua. JWT đã dùng khóa mới, cần đăng nhập lại. Không gửi hoặc commit file này. Các khóa VNPay/Cloudinary/MySQL từng được commit vẫn cần được đổi trên dịch vụ tương ứng; việc chuyển file không xóa khóa khỏi lịch sử Git.

## Thiết lập trên máy mới

Cần JDK 21 và MySQL. Maven Wrapper tự tải Maven khi chạy lần đầu. Thiết lập các biến trong `.env.example` qua terminal hoặc cấu hình Run của IDE; Spring Boot không tự đọc file `.env`.

Ví dụ PowerShell tạo khóa JWT mới và chạy:

```powershell
$jwtBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($jwtBytes)
$env:JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
$env:LOCAL_DB_USERNAME = 'root'
$env:LOCAL_DB_PASSWORD = ''
.\mvnw.cmd spring-boot:run
```

Lưu khóa JWT ổn định vào cấu hình môi trường nếu cần giữ phiên qua lần khởi động. Có thể dùng file `.local/application-secrets.properties` với các tên `local.jwt-secret`, `local.vnpay-tmn-code`, `local.vnpay-hash-secret`, `local.cloudinary-cloud-name`, `local.cloudinary-api-key`, `local.cloudinary-api-secret`. Biến môi trường có ưu tiên cao hơn các giá trị dự phòng này.

Với profile `cloud`, đặt `SPRING_PROFILES_ACTIVE=cloud` cùng `CLOUD_DB_URL`, `CLOUD_DB_USERNAME`, `CLOUD_DB_PASSWORD`. Không dùng `useSSL=false` cho DB qua mạng công cộng.

Ứng dụng vẫn chạy các chức năng nội bộ khi không cấu hình VNPay/Cloudinary; chức năng dịch vụ tương ứng cần khóa hợp lệ.

## Tài khoản và dữ liệu ban đầu

Đăng ký chỉ tạo CUSTOMER. Để thiết lập ADMIN lần đầu, đăng ký tài khoản rồi chủ database nâng quyền tài khoản đã chọn bằng SQL (thay tên trong ví dụ):

```sql
UPDATE accounts SET role = 'ADMIN' WHERE username = 'your_admin_username';
```

Đăng nhập lại sau khi đổi quyền. ADMIN có thể nâng tài khoản thành STAFF hoặc DRIVER qua `/admin/employees`, tạo danh mục/món ở `/menu`. Tạo bàn qua Swagger `/swagger-ui/index.html`, POST `/api/tables` bằng token ADMIN:

```json
{"name":"Bàn 1","capacity":4,"status":"AVAILABLE"}
```

Không có tài khoản quản trị hoặc mật khẩu mặc định được cài sẵn.

## Thanh toán VNPay

- Đặt `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL` cho merchant của bạn.
- Đăng ký IPN URL với VNPay: `https://your-public-host/api/payment/vnpay_ipn`. VNPay phải gọi được URL này từ Internet; địa chỉ localhost không dùng được cho IPN. Khi demo local cần một host/tunnel HTTPS có thể truy cập công khai.
- Return URL chỉ hiển thị trạng thái đã lưu. Chỉ IPN có chữ ký hợp lệ, đúng merchant, mã giao dịch, số tiền và kết quả thành công mới ghi nhận thanh toán.
- Mỗi lần thanh toán có mã giao dịch riêng trong `payment_transactions`; link còn hạn được tái sử dụng. Đơn đang chờ thanh toán không được thêm món hoặc thu tiền mặt để tránh lệch số tiền/thu trùng.
- Thông tin đã thanh toán nằm ở `paid`, độc lập với tiến trình chế biến/giao hàng. DELIVERY đi qua PENDING → COOKING → SERVED → DELIVERING → DELIVERED; gán tài xế ở POS sau khi chuẩn bị xong. Đơn tại bàn thanh toán xong chuyển PAID và giải phóng bàn.
- Link thanh toán tạo từ phiên bản cũ không có bản ghi giao dịch mới sẽ bị từ chối. Đối soát các giao dịch đang chạy trước khi nâng cấp.

Tài liệu giao thức: [VNPay PAY và IPN](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html).

## Cập nhật database hiện có

Local đang dùng `ddl-auto=update` để tạo bảng/cột mới. Sao lưu DB trước lần khởi động đầu tiên sau nâng cấp vì kiểu tiền chuyển sang `DECIMAL(15,2)`, thêm `orders.payment_completed`, bảng `payment_transactions` và index.

Với môi trường cần kiểm soát schema, dừng ứng dụng, sao lưu, chạy một lần [script MySQL](docs/mysql/001_payment_security.sql) trước khi triển khai và đặt `DDL_AUTO=validate`. Không chạy script thêm cột/bảng một lần nữa nếu Hibernate đã tạo chúng. Các đơn cũ còn trạng thái PAID vẫn được nhận diện là đã thanh toán; script cũng cập nhật cờ cho các đơn đó.

Những đơn DELIVERING/DELIVERED từ phiên bản cũ không còn đủ thông tin xác định đã trả tiền hay chưa. Cần đối soát ngân hàng/VNPay trước khi cập nhật `payment_completed` cho các đơn này.

## Kiểm thử

```powershell
.\mvnw.cmd test
.\mvnw.cmd package
```

Test dùng profile `test`, H2 trong bộ nhớ và khóa giả, không dùng MySQL hay gọi VNPay/Cloudinary thật. Có kiểm tra Spring Security qua MockMvc, chống ghi đè tài khoản khi đăng ký, quyền phòng chat, xác nhận tài xế, validation món/đơn, thanh toán lặp, trả bàn và gọi món đồng thời. Báo cáo JUnit nằm trong `target/surefire-reports`.

Nếu có Node.js, chạy thêm `node src/test/js/frontend-regression.cjs` để kiểm tra cú pháp JavaScript/template, giữ phiên khi API trả 403, upload có xác thực và chống chèn HTML/giả trạng thái thanh toán từ URL.

Chưa thay thế việc chạy thử giao diện và giao dịch sandbox thực tế trên host có IPN công khai. Trang `/dashboard` vẫn là màn hình demo; báo cáo doanh thu hoặc giao diện CRUD bàn cần được xây dựng nếu thuộc yêu cầu nghiệm thu của đề tài.
