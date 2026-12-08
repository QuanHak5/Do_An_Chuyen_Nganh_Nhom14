# Báo cáo kiểm thử DoAnChuyenNganh

Ngày kiểm thử 30/11/2026, múi giờ Việt Nam. Mốc đối chiếu là trạng thái workspace đầu phiên trên commit `bc82104`, bao gồm các thay đổi đã có sẵn.

## 1. Tổng quan và môi trường

Ứng dụng Spring Boot 3.3.0 chạy trên Java 21, dùng Spring Security, JWT, JPA, MySQL và Thymeleaf. Giao diện dùng Bootstrap 5.3.3 và JavaScript. Chat và cập nhật đơn dùng SockJS/STOMP. VNPay và Cloudinary là các tích hợp ngoài.

- Đã lập danh mục controllers, services, repositories, DTO, entities, cấu hình Maven và các profile, template, JavaScript, CSS, tài nguyên tĩnh và test. Kiểm tra trọng tâm các điểm vào theo vai trò, luồng trạng thái đơn, đồng bộ bàn và biên xử lý dữ liệu trên giao diện.
- Workspace đã có thay đổi chưa commit, gồm cấu hình, mã nghiệp vụ, test, tài liệu migration và `debug.log`. Tệp `target/qa/git-before.txt` lưu danh sách đường dẫn trước khi sửa. Các thay đổi ở lượt này được áp dụng theo từng đoạn mã trên bản hiện có.
- Java Temurin 21.0.12.1, Maven 3.9.16 từ bản Wrapper đã tải, Node 26.13.1. Các bài test Java dùng profile `test` và H2 trong bộ nhớ. Máy chủ thử nghiệm dùng port `18081`, tách khỏi localhost thông thường.
- Không ghi vào MySQL thật, không sửa schema/migration, không chỉnh secret hay cấu hình production, không thực hiện thanh toán thật, không upload lên Cloudinary, không commit hoặc push.

Kết quả cuối gồm 30 ca Java PASS, hai bộ JavaScript PASS, STOMP qua kết nối cục bộ PASS và JAR đóng gói thành công. Tám lỗi được ghi nhận và sửa trong phạm vi kiểm thử.

## 2. Kết quả các nhóm kiểm thử

Bảng này lưu kết quả lượt đầu. Mục 7 cập nhật các ca đã được xác minh thêm và các giới hạn còn lại.

`PASS` là có kết quả thực thi phù hợp. `FAIL` là kết quả thực thi khác kỳ vọng. `BLOCKED` là môi trường hoặc công cụ chưa cho phép kết luận. `NOT RUN` là chưa thực thi hoặc chưa có giao diện tương ứng. Kiểm thử API, mô phỏng JavaScript, kiểm thử truyền tải và kiểm thử trình duyệt được ghi riêng.

| ID | Nhóm và ca kiểm thử | Phương pháp | Kết quả |
|---|---|---|---|
| A01 | Đăng ký, trùng tên, dữ liệu trả về không chứa mật khẩu, đăng ký không ghi đè quyền | MockMvc và H2 | PASS |
| A02 | Đăng nhập đúng/sai, JWT hợp lệ/hết hạn/sai chữ ký/thiếu, API xác thực trả 200/401 | MockMvc và H2 | PASS |
| A03 | STAFF đọc danh sách tài xế, bị chặn tài khoản quản trị; CUSTOMER bị chặn quản lý bàn; người dùng không được cập nhật đơn của người khác | MockMvc và service | PASS |
| A04 | Xóa phiên ở client khi HTTP 401, giữ phiên khi HTTP 403 | Node VM | PASS |
| A05 | Đăng nhập và đăng xuất bằng giao diện cho đủ bốn vai trò | Trình duyệt | BLOCKED |
| B01 | Tạo tài khoản qua đăng ký; ADMIN đọc, đổi quyền và xóa; STAFF bị từ chối đổi quyền | MockMvc và H2 | PASS |
| B02 | Tạo/sửa/xóa danh mục và món, đọc menu công khai, từ chối giá âm, cập nhật hết hàng | MockMvc và H2 | PASS |
| B03 | Tạo/sửa/xóa bàn, sức chứa ngoài giới hạn, dữ liệu trùng tên, giải phóng bàn cũ trống sức chứa | MockMvc và H2 | PASS |
| B04 | Xóa món/danh mục/bàn đã xuất hiện trong lịch sử trên MySQL; quy tắc trùng tên danh mục/món theo nghiệp vụ | MySQL riêng | NOT RUN |
| C01 | Trang khách render trạng thái chưa có món. Giỏ hàng mở và hiển thị Offcanvas | Trình duyệt, build ban đầu trên H2 | PASS |
| C02 | JSON giỏ hỏng cấu trúc được phục hồi; dữ liệu điền sẵn theo tài khoản | Node VM | PASS |
| C03 | DELIVERY hợp lệ, từ chối thiếu địa chỉ/giỏ rỗng/món hết hàng, lịch sử chỉ có đơn của chủ tài khoản | Service, MockMvc và H2 | PASS |
| C04 | RESERVATION có/không có món, quyền hủy, mốc một giờ, trả bàn khi hủy | Service và H2 | PASS |
| C05 | Lọc danh mục có món, tìm món trong cửa sổ đặt bàn, tăng giảm/lưu giỏ qua tải lại, mở modal chi tiết và đặt bàn | Trình duyệt có dữ liệu mẫu | NOT RUN |
| D01 | DINE_IN gộp đúng đơn và tổng tiền, hai thao tác đồng thời trên cùng bàn H2 | Service và H2 | PASS |
| D02 | Xếp bàn, chặn thêm món trước check-in, check-in đổi trạng thái, thu tiền trả bàn, hủy lặp không làm trống bàn đang phục vụ | Service và H2 | PASS |
| D03 | POS chỉ cho chọn bàn thực sự trống | Node VM | FAIL trước sửa → PASS |
| D04 | Trình tự giao hàng và xác nhận chỉ bởi tài xế được giao | Service, MockMvc và H2 | PASS |
| D05 | Tương tranh đặt bàn trên MySQL và thao tác các màn hình POS/Driver đầy đủ | MySQL riêng và trình duyệt | NOT RUN |
| E01 | Link theo quyền chủ đơn, tái sử dụng giao dịch chờ, ghi nhận tiền mặt, không tạo link khi đã thanh toán | Service và H2 | PASS |
| E02 | Callback chưa ký/sai chữ ký/sai số tiền, return chỉ hiển thị, IPN hợp lệ và IPN lặp, tiền đã thu không mất khi giao | Service và MockMvc | PASS |
| E03 | Giao dịch VNPay Sandbox với IPN công khai, phản hồi đến muộn và đối soát | Dịch vụ ngoài | BLOCKED |
| F01 | Khôi phục kết nối và dừng retry khi rời trang | Node VM, socket mô phỏng | FAIL trước sửa → PASS |
| F02 | Quyền đọc/gửi/subscribe theo đơn, chặn gửi vào đơn đã kết thúc và không cho client gửi trực tiếp vào broker | Controller/interceptor và MockMvc | PASS |
| F03 | SockJS `/ws/info`, STOMP CONNECT với JWT, SUBSCRIBE, SEND, đóng/mở lại socket, lưu và đọc lịch sử | Node WebSocket nối tới Spring thật trên H2 | PASS |
| F04 | Mạng ngắt thực tế khi có hai trình duyệt, cập nhật POS giữa nhiều máy, SockJS fallback XHR | Trình duyệt | NOT RUN |
| G01 | 11 template render HTTP 200, CSS/JS và favicon tải đúng | MockMvc | FAIL favicon trước sửa → PASS |
| G02 | Cú pháp JavaScript và script inline, mã hóa dấu nháy ở ảnh, trạng thái thanh toán lấy từ server, HTTP lỗi thay cho TypeError | Node VM | PASS sau sửa |
| G03 | Upload chưa xác thực và upload file văn bản bằng ADMIN | MockMvc, trả lỗi cục bộ | PASS |
| G04 | Upload ảnh lên Cloudinary, giao diện mobile, lỗi console/CDN trên đủ vai trò | Dịch vụ ngoài và trình duyệt | NOT RUN |

## 3. Lỗi có bằng chứng và cách xác nhận lại

Không xác nhận lỗi mức Critical trong phạm vi đã chạy. Mức độ phản ánh ảnh hưởng trong luồng đã kiểm tra. Số dòng dẫn tới bản đã sửa. Tên ca trong mục này là điểm đối chiếu để chạy lại.

| Mã | Mức độ | Vị trí | Nguyên nhân, tái hiện với dữ liệu giả và bằng chứng | Bản sửa |
|---|---|---|---|---|
| QA-01 | High | `src/main/resources/static/js/customer.js:66` | Khóa lưu tên, số điện thoại và địa chỉ dùng chung giữa tài khoản. Lưu liên hệ giả ở tài khoản A rồi đọc ở B trên cùng storage. Ca JS G03 thấy giá trị A ở B trước sửa. | Đọc và lưu theo tài khoản có phiên hợp lệ. Bỏ qua khóa cũ không có chủ sở hữu. |
| QA-02 | High | `src/main/resources/static/js/pos.js:567`, `menu.js:180` | URL ảnh vào thuộc tính HTML chưa mã hóa. Ca JS G04 dùng URL giả chứa dấu nháy và kiểm tra thuộc tính được mã hóa. Kiểm tra chỉ xác nhận lỗi ranh giới HTML, không chạy mã chèn. | Mã hóa URL khi dựng thẻ ảnh ở POS và quản lý món. |
| QA-03 | Medium | `src/main/resources/static/js/pos.js:74`, `:294` | Bàn `OCCUPIED` không có đơn hoạt động vẫn được liệt kê là trống. G01 cho kết quả sai trước sửa. Giao diện cũng có nút thêm món trước check-in dù service từ chối. | Dùng điều kiện `AVAILABLE` và không có đơn. Hiển thị đúng bàn bận, nút giải phóng bàn bị kẹt và nút check-in trước thêm món. |
| QA-04 | Medium | `src/main/java/com/restaurant/DoAnChuyenNganh/service/DiningTableService.java:35` | Bàn cũ cho phép `capacity=null` nhưng validation cập nhật từ chối ngay yêu cầu STAFF giải phóng với dữ liệu giữ nguyên. Ca `staffCanReleaseStaleTableWithLegacyNullCapacity` nhận 400 thay vì 200. | Với STAFF, so sánh sức chứa an toàn khi null và chỉ cho phép chuyển về `AVAILABLE` khi không có đơn hoạt động. ADMIN vẫn phải nhập sức chứa hợp lệ khi tạo/sửa. |
| QA-05 | Medium | `src/main/resources/static/js/customer.js:50` | `JSON.parse` có thể trả object hợp lệ về cú pháp nhưng không phải mảng. G02 tái hiện giỏ từ bản lưu dạng object; render phía sau yêu cầu mảng. | Phục hồi thành mảng rỗng khi sai định dạng và giữ các dòng giỏ hợp lệ. |
| QA-06 | Medium | `src/main/resources/static/js/auth.js:149`, `driver.js:32` | Khi API trả status 503 kèm object, Driver gọi `.filter()` vào object. G05 xác nhận lỗi JavaScript thay cho thông báo HTTP. Các trang danh sách khác cùng kiểu đọc đã được rà và chỉnh. | Kiểm tra status và kiểu dữ liệu. Luồng Làm mới của Driver dùng cùng nhánh xử lý lỗi. Dữ liệu API lỗi không được chèn thành HTML. |
| QA-07 | Medium | `src/main/resources/static/js/auth.js:157`, `chat.js:70`, `pos.js:750`, `customer-orders.js:201` | Ba màn hình tạo kết nối một lần. Khi socket đóng, mã cũ chỉ báo lỗi hoặc không có callback lỗi. F01 kiểm tra kết nối mới sau lỗi và dừng timer khi rời trang. | Dùng chung cơ chế retry có giới hạn thời gian chờ. Tải lại dữ liệu khi kết nối thành công, đọc lại quyền gửi chat khi trạng thái đơn đổi và chống hiện tin nhắn trùng theo ID. |
| QA-08 | Low | `src/main/resources/static/favicon.ico` | `publicViewsAndAssetsResolve` nhận HTTP 404 khi GET `/favicon.ico`. | Bổ sung favicon tại đường dẫn Spring đã cho phép. |

## 4. Tệp đã sửa trong lượt kiểm thử này

| Tệp | Lý do |
|---|---|
| `service/DiningTableService.java` | Sửa cơ chế giải phóng bàn cũ qua STAFF, giữ ràng buộc sức chứa khi ADMIN tạo hoặc sửa. |
| `static/js/auth.js` | Đọc danh sách an toàn và quản lý reconnect, đóng socket, dừng timer. |
| `static/js/customer.js` | Phục hồi giỏ, tách dữ liệu giao hàng theo tài khoản, xử lý lỗi menu. |
| `static/js/pos.js` | Trạng thái/nút bàn bám theo backend, mã hóa ảnh, xử lý dữ liệu lỗi và đồng bộ lại khi kết nối. |
| `static/js/chat.js`, `static/js/customer-orders.js` | Khôi phục cập nhật khi kết nối lại, kiểm tra trạng thái chat, tránh tin trùng và bỏ log dữ liệu đơn. |
| `static/js/driver.js`, `static/js/menu.js`, `static/js/admin-orders.js`, `templates/employees.html` | Xử lý lỗi danh sách và nội dung hiển thị. Mã hóa thuộc tính ảnh ở quản lý món. |
| `static/favicon.ico` | Đáp ứng yêu cầu tài nguyên trình duyệt mặc định. |
| `RestaurantRegressionTests.java` | Thêm ca JWT, tài khoản, CRUD, bàn cũ, lịch sử, upload, đặt bàn và tài nguyên HTTP. Tắt dump yêu cầu MockMvc để tránh ghi header xác thực khi thất bại. |
| `src/test/js/qa-regression.cjs`, `src/test/js/local-ws-smoke.cjs` | Kiểm thử hành vi JavaScript và kiểm thử STOMP có máy chủ H2 riêng. |

## 5. Lệnh và bằng chứng

| Lệnh | Kết quả |
|---|---|
| `java -version`, `node --version`, `git status --short` | Đã đối chiếu môi trường và trạng thái ban đầu. |
| Maven cache `-o -B package` | PASS ban đầu, 20 test. Lần gọi trước đó cần chỉ rõ đường dẫn Maven cache vì shell mặc định trỏ vào ổ không ghi được. |
| Maven cache `-o -B -Dtest=RestaurantRegressionTests test` | FAIL có chủ đích trước khi sửa backend, 26 ca, hai lỗi là bàn cũ và favicon. Một lần chạy trong sandbox bị lỗi truy cập thư viện JUnit, sau đó chạy offline thành công ở ngoài sandbox. |
| `node src/test/js/frontend-regression.cjs` | PASS trước và sau sửa. |
| `node src/test/js/qa-regression.cjs` | 6 ca không đạt trước sửa. Sau sửa cả 6 PASS. |
| Maven cache `-o -B package` lượt đầu sau sửa | 27 test PASS. Đóng gói vướng phiên H2 đang mở JAR trên Windows. Đã dừng phiên đó trước lượt đóng gói tiếp theo. |
| Maven cache `-o -B -Dmaven.jar.forceCreation=true package` | BUILD SUCCESS, 30 test, 0 lỗi, 0 bỏ qua. |
| `node src/test/js/local-ws-smoke.cjs --isolated-h2` | PASS trên JAR mới, Spring Boot và H2 thật ở cổng 18081. |
| `git -c core.safecrlf=false diff --check` | PASS. |

Các log chạy nằm trong `target/qa` và báo cáo JUnit trong `target/surefire-reports`. Có thể chạy lại trên máy đã có Maven cache bằng `.\mvnw.cmd package` hoặc tìm bản Maven lưu dưới `target/review/maven-home` và truyền `-o` nếu tất cả thư viện đã được lưu.

## 6. Phần chưa xác minh và hướng dẫn tiếp tục

1. Dùng một DB thử riêng hoặc bản sao đã ẩn dữ liệu. Khởi động Spring với profile thử, mở các trình duyệt/profile riêng cho ADMIN, STAFF, CUSTOMER và DRIVER. Kiểm tra đăng ký, đăng nhập, đăng xuất, quyền từng trang và HTTP trong Network. Dùng tài khoản thử.
2. ADMIN tạo danh mục, món và bàn qua API/Swagger, thử dữ liệu không hợp lệ và bàn trùng tên. Thử sửa món hết hàng. Kiểm tra riêng hành vi xóa bản ghi có lịch sử trên DB thử. Giao diện CRUD bàn và dashboard doanh thu vẫn là phần chưa triển khai.
3. CUSTOMER mở menu, chuyển danh mục, thêm/tăng/giảm món và tải lại trang. Mở giỏ và cửa sổ đặt bàn, thử tìm món, chọn thời gian, đặt trước, mở chi tiết và hủy trước/sau mốc một giờ. Đổi sang tài khoản thử khác trên cùng trình duyệt rồi kiểm tra trường thông tin giao hàng.
4. STAFF xếp bàn, check-in, thêm món, thu tiền mặt và kiểm tra sơ đồ bàn ở cửa sổ khác. Tạo một đơn giao mới, chuyển trạng thái, gán tài xế và xác nhận bằng tài khoản được giao. Mở hai phiên chat, ngắt rồi bật lại mạng ở một phiên, kiểm tra lịch sử, tin trùng và trạng thái chỉ đọc sau khi đóng đơn.
5. Để thử VNPay Sandbox, dùng cấu hình sandbox và IPN của môi trường thử. Tạo đơn thử và xác minh trạng thái trước/sau callback, xem thêm lịch sử giao dịch thử. Giữ nguyên cấu hình production. Link trở về trình duyệt chỉ hiển thị trạng thái, không thay cho IPN.
6. Thử Cloudinary bằng tài khoản thử với ảnh hợp lệ, file sai định dạng và file vượt giới hạn. Kiểm tra console, CSS, ảnh và Bootstrap ở màn hình nhỏ. Trong phiên này xác nhận được Offcanvas trên trình duyệt, còn bước điều hướng đăng nhập mất kết nối với công cụ trình duyệt.

Để chạy smoke test STOMP ở môi trường H2, sau khi package, chạy máy chủ thử nghiệm trên một terminal:

```powershell
$qaH2 = Get-ChildItem "$HOME/.m2/repository/com/h2database/h2" -Recurse -Filter 'h2-2.2.224.jar' | Select-Object -First 1
java "-Dloader.path=$($qaH2.FullName)" -cp target/DoAnChuyenNganh-0.0.1-SNAPSHOT.jar org.springframework.boot.loader.launch.PropertiesLauncher --spring.profiles.active=test --spring.config.additional-location=file:./src/test/resources/ --server.address=127.0.0.1 --server.port=18081
```

Chạy `node src/test/js/local-ws-smoke.cjs --isolated-h2` từ terminal khác. Script tạo tài khoản và đơn giả trong H2. Dừng máy chủ bằng Ctrl+C khi xong.

## 7. Lượt kiểm thử tiếp theo — 30/11/2026

Tiếp tục từ mốc 30 test Java đạt. Danh sách thay đổi đầu lượt nằm trong `target/qa-cont/git-before.txt`. Bản thử dùng MariaDB 10.4.32 đi kèm XAMPP, JDBC MySQL và thư mục dữ liệu mới dưới `target/qa-cont`. Database `restaurant_qa` nghe trên `127.0.0.1:13316`, Spring trên `18082`. Chỉ H2 và database thử được ghi dữ liệu. Không chỉnh schema của dự án, migration, cấu hình thật hay secret.

| Ca trước | Xác minh thêm trong lượt này | Kết quả |
|---|---|---|
| A05 | Đăng ký CUSTOMER trên trình duyệt. Đăng nhập và đăng xuất CUSTOMER, STAFF, ADMIN, DRIVER; mỗi vai trò tới đúng màn hình. | PASS |
| B04 | HTTP thật trên MariaDB. Trùng tên bàn trả 409. Không xóa được món, danh mục hay bàn đã có lịch sử. Dữ liệu vẫn đọc lại được. | PASS trên MariaDB |
| C05 | Trình duyệt lọc danh mục, thêm/tăng/giảm món, giữ giỏ qua tải lại, tìm món có/không có kết quả, đặt bàn kèm món, xem lịch sử và chi tiết. Bản JAR cuối tạo DELIVERY từ giỏ với VNPay tắt, lưu đơn chưa thanh toán, đặt và hủy thêm một đặt bàn thử. HTTP xác nhận không thể hủy khi còn 30 phút. | PASS cho các thao tác đã chạy |
| D05 | Hai yêu cầu gọi món đồng thời gộp đúng một đơn, tổng tiền 64.000đ. Hai yêu cầu thu tiền trả cùng trạng thái đã thu, bàn về trống. Trình duyệt STAFF xếp bàn, check-in, thêm món, thu tiền mặt và trả bàn. Bản cuối xác nhận DELIVERY qua màn hình ADMIN và DRIVER. HTTP xác nhận cùng trạng thái ở bốn vai trò, tài xế khác bị chặn xem/sửa. | PASS trên MariaDB và trình duyệt theo phạm vi trên |
| B bổ sung | Trình duyệt ADMIN mở danh sách món, modal thêm món, danh sách nhân viên và đơn, giờ hẹn trên modal đặt bàn. Tạo món/danh mục/bàn qua HTTP. ADMIN phân công tài xế trên trình duyệt. Trang CRUD bàn riêng chưa có. | PASS cho thao tác đã chạy. NOT RUN giao diện CRUD bàn |
| F04 | CUSTOMER và DRIVER gửi và thấy tin nhắn thử trên trình duyệt. MariaDB lưu lịch sử khi ba kết nối STOMP của CUSTOMER, STAFF và DRIVER gửi và nhận cùng phòng. Trên H2, SockJS XHR mở phiên và trả STOMP CONNECTED, WebSocket đóng/mở lại và gửi được tin tiếp theo. | PASS cho các ca đã chạy. NOT RUN rút mạng thật giữa hai trình duyệt |
| G bổ sung | HTTP thật trả 401/403/404 đúng trường hợp đã thử. Kiểm tra JavaScript với response 500 giả lập trả lỗi thay vì coi là danh sách rỗng. | PASS; 500 là mô phỏng |
| E03/G04 | VNPay Sandbox với IPN đi qua nhà cung cấp, upload Cloudinary thành công, thử giao diện mobile. | BLOCKED dịch vụ ngoài; NOT RUN mobile |

Kịch bản HTTP chạy bằng `node src/test/js/local-role-e2e.cjs --isolated-db` với tài khoản thử có sẵn và `RESTAURANT_QA_PASSWORD` của môi trường thử. Chỉ dùng cổng 18082 của phiên thử. Các ca xác thực JWT, phân quyền, IPN giả lập và cách xử lý HTML tiếp tục nằm trong bộ hồi quy hiện có.

### Lỗi mới

| Mã | Mức độ | Bằng chứng trước sửa và thay đổi |
|---|---|---|
| QA-09 | Medium | Trình duyệt dùng UTC nhập giờ tối thiểu lệch 7 giờ so với backend và cho hủy khi còn 30 phút. Hai test cố định đồng hồ xác nhận. Dùng giờ Việt Nam cho form, hiển thị và phép tính hạn hủy. Vị trí `static/js/auth.js:157`, `customer.js`, `customer-orders.js`, `pos.js` và nhãn giờ trong `templates/index.html`, `templates/pos.html`. |
| QA-10 | High | Khi một yêu cầu gửi bếp đang chờ, thay nút do render lại rồi bấm lần nữa tạo hai POST trong test. Giữ trạng thái gửi theo màn hình, kể cả khi nút được vẽ lại. `static/js/pos.js:649`. Ca này bảo vệ thao tác trên một màn hình. Hai thiết bị chủ động gửi món vào một bàn vẫn được gộp đơn theo nghiệp vụ. |
| QA-11 | Medium | Modal quản trị hiển thị `RESERVATION` thành “Tại bàn” và thiếu giờ hẹn. Test modal kiểm tra nhãn và giờ đã tái hiện. Hiển thị loại “Đặt bàn”, trạng thái xếp bàn và giờ hẹn. `static/js/admin-orders.js:134`. |
| QA-12 | Low | Quan sát trình duyệt thấy CUSTOMER ở trang chat có liên kết “Về POS”. Đổi đích theo vai trò và kiểm thử ánh xạ cho cả bốn vai trò. `static/js/chat.js:120`, `templates/chat.html:22`. |

Các tệp test bổ sung là `src/test/js/qa-cont-regression.cjs` và `local-role-e2e.cjs`. `local-ws-smoke.cjs` bổ sung xác minh SockJS XHR và tái sử dụng kết nối STOMP cho kiểm thử liên vai trò.

### Hồi quy cuối

| Lệnh hoặc kịch bản | Kết quả |
|---|---|
| Maven cache `-o -B -Dmaven.jar.forceCreation=true package` | BUILD SUCCESS, 30 Java test PASS, 0 lỗi, 0 bỏ qua. |
| `node src/test/js/frontend-regression.cjs`, `node src/test/js/qa-regression.cjs`, `node src/test/js/qa-cont-regression.cjs` | PASS cả ba. Lượt mới có 6 ca, gồm bốn kiểm tra sửa lỗi ban đầu, một kiểm tra HTTP 500 giả lập và một kiểm tra đường dẫn chat. |
| `node src/test/js/local-role-e2e.cjs --isolated-db` | PASS 6 nhóm ca trên JAR cuối với MariaDB. Spring khởi động với `ddl-auto=validate` trên schema thử ở lần chạy này. |
| `node src/test/js/local-ws-smoke.cjs --isolated-h2` | PASS SockJS/XHR, STOMP gửi/nhận, lịch sử và reconnect. Lần gọi đầu đợi khởi động H2 chưa đủ thời gian, chạy lại sau khi máy chủ sẵn sàng. |
| `git -c core.safecrlf=false diff --check` | PASS. |

Có thể chuẩn bị **demo nội bộ** với menu, POS, đặt bàn, thu tiền mặt thử, giao hàng và chat. VNPay Sandbox qua IPN công khai, Cloudinary và MySQL 8 của Oracle còn `BLOCKED`. Docker Engine chưa mở và XAMPP cung cấp MariaDB, nên kết quả tương thích đã xác nhận chỉ áp dụng cho MariaDB 10.4.32 trong lượt này. Khi chuẩn bị báo cáo, chạy các bước còn lại ở mục 6 trên môi trường demo. Ưu tiên thử IPN/Cloudinary với cấu hình thử riêng, ngắt mạng trên một trong hai trình duyệt đang chat và xem lại các màn hình chính ở kích thước điện thoại.

## Tích Xu khi mua hàng

Xu được ghi cùng transaction xác nhận thanh toán. Mỗi 10.000đ thực trả sau voucher nhận 1 Xu, làm tròn xuống. Đổi VIP50K trừ 100 Xu cùng transaction phát hành voucher. Ví Xu giữ số dư cũ và thống kê theo sổ giao dịch mới. Voucher đã cấp vẫn áp dụng theo quyền sở hữu và hạn dùng hiện có. Đơn đã thanh toán trước khi nâng cấp giữ nguyên lịch sử thanh toán.

- API mới `GET /api/loyalty/me?page=0` lấy ví của CUSTOMER hiện tại. `GET /api/orders/customer` bổ sung `loyaltyPointsEarned` khi đơn đã nhận Xu. `POST /api/vouchers/redeem-points` tiếp tục phục vụ đổi VIP50K. Tuyến `POST /api/vouchers/checkin` đã gỡ.
- Migration [001-create-loyalty-transactions.sql](database/migrations/001-create-loyalty-transactions.sql) tạo bảng sổ giao dịch. Áp dụng vào schema cần nâng cấp trước khi chạy bản mới ở chế độ `ddl-auto=validate`. Đã chạy hai lần trên MariaDB thử từ schema bản trước, xác nhận giữ nguyên số dư, dữ liệu điểm danh cũ, voucher đã phát và đơn đã thanh toán. Database thật chưa được áp dụng migration.
- MariaDB tái hiện deadlock khi hai đơn của cùng khách được thu tiền đồng thời. Luồng thu tiền dùng `READ_COMMITTED` để tránh khóa khoảng của chỉ mục biên nhận. Khóa ghi theo đơn vẫn bảo vệ việc thanh toán và cộng Xu một lần.

| Kiểm thử | Kết quả |
| --- | --- |
| Maven `package` với profile `test` và H2 | PASS, 49 Java test, build thành công. Bao gồm IPN hợp lệ/thất bại/lặp, thu tiền, đơn giảm giá, quyền riêng tư, voucher cũ, đổi VIP đồng thời và Dashboard doanh thu. |
| `RestaurantRegressionTests` trên MariaDB tách riêng | PASS, 37 test. Các ca thu đồng thời trên một đơn và nhiều đơn của cùng tài khoản đều đạt. |
| Ứng dụng chạy ở chế độ `validate` sau migration, kiểm thử HTTP | PASS. Thu lặp đơn 125.000đ cộng 12 Xu một lần, doanh thu tăng đúng 125.000đ. |
| Bốn bộ JavaScript regression, `node --check` và SockJS/STOMP smoke | PASS. Bao gồm dự kiến Xu, lịch sử Xu và kết nối lại chat. |
| Trình duyệt ở 375px và 1440px | PASS trong phạm vi Ví Xu. Xác minh số dư cũ 137 Xu, đổi VIP50K còn 37 Xu, lịch sử -100 Xu và bố cục không tràn ngang. |
| VNPay Sandbox bên ngoài, MySQL production, hoàn tiền | NOT RUN. IPN được kiểm thử bằng dữ liệu giả lập có chữ ký. Dự án hiện chưa có luồng hoàn tiền. |

**Tệp mới.** `LoyaltyController.java`, `LoyaltyWalletResponse.java`, `LoyaltyTransaction.java`, `LoyaltyTransactionRepository.java`, `LoyaltyService.java` và `001-create-loyalty-transactions.sql`.

**Tệp cập nhật.** Backend gồm `VoucherController.java`, `Account.java`, `Order.java`, `AccountRepository.java`, `CustomerProfileService.java`, `OrderService.java` và `VoucherService.java`. Giao diện gồm `account.html`, `customer-orders.html`, `index.html`, `account.js`, `customer-orders.js`, `customer.js` và `style.css`. Hồi quy bổ sung trong `RestaurantRegressionTests.java` và `qa-cont-regression.cjs`.

## Phiếu thanh toán và gọi món QR tại bàn

### Hành vi và API

- Phiếu thanh toán nội bộ hiển thị cho ADMIN, STAFF và chủ đơn CUSTOMER. `GET /api/orders/{id}/receipt` lấy dữ liệu và `GET /api/orders/{id}/receipt/pdf` tải PDF A4. Trang `/receipt/{id}` có chế độ in A4 hoặc 80 mm. Phiếu dùng số tiền đã xác nhận và giá từng món lưu lúc đặt. Tên món lưu riêng cho đơn mới. Đơn cũ sử dụng tên món hiện có nếu thiếu tên lúc bán. Phiếu cũ thiếu biên nhận hiển thị thời điểm và phương thức là chưa ghi nhận.
- STAFF/ADMIN xem trạng thái tại `GET /api/table-qr/tables/{id}`, kích hoạt với `POST .../sessions`, lấy PNG với `GET .../image?origin=...` và thu hồi bằng `DELETE .../sessions/{token}`. Phiên dài 2 giờ. Nhân viên cấp riêng PIN 6 số và có thể xem lại PIN trong cùng tab POS đã kích hoạt.
- Trang `/table-order/{token}` xem thực đơn và gọi món trên điện thoại. API khách gồm `GET /api/table-qr/sessions/{token}`, `POST .../verify` và `POST .../orders`. PIN được kiểm tra ở backend, được lưu dưới dạng băm và bị giới hạn theo phiên. Khóa yêu cầu chống thêm trùng. POS và QR dùng chung khóa dòng bàn, giỏ và giá đã xác thực được gộp vào một đơn DINE_IN. Tín hiệu STOMP phát sau commit.
- Kiểm thử mô phỏng ca nhân viên đã xem tổng cũ và khách vừa thêm món. POS và trang quản lý đơn gửi `expectedTotal` vào API thu tiền. Backend so sánh dưới khóa và trả 409 nếu cần xác nhận lại. Thanh toán, hủy đơn đang phục vụ hoặc thu hồi sẽ đóng phiên. QR của khách vãng lai tạo đơn thuộc bàn. Nếu bàn phục vụ đơn đặt trước đã check-in, Xu vẫn được xét theo tài khoản đã liên kết với đơn đó.

### Migration và tệp triển khai

- [002-add-receipt-product-name.sql](database/migrations/002-add-receipt-product-name.sql) thêm cột tên món có thể để trống. [003-create-table-qr.sql](database/migrations/003-create-table-qr.sql) thêm `table_qr_sessions` và `table_qr_submissions`. Chạy `001`, `002`, `003` theo thứ tự nếu schema chưa có chức năng Ví Xu. Cả ba migration đã chạy hai lần trên schema MariaDB thử của bản trước. Ứng dụng mới khởi động thành công với `ddl-auto=validate`. Database thật chưa được áp dụng các migration trong lượt này.
- Backend mới gồm `ReceiptController`, `ReceiptDto`, `ReceiptService`, `ReceiptPdf`, `TableQrController`, `TableQrDto`, `TableQrService`, `TableQrSession`, `TableQrSubmission` và hai repository QR. Các tệp tích hợp gồm `OrderController`, `ViewController`, `SecurityConfig`, `OrderDetail`, `OrderService`, `DiningTableService`, `PaymentTransactionRepository` và `pom.xml`. Font Noto Sans và giấy phép OFL được đóng gói ở `src/main/resources/fonts`. [Apache PDFBox](https://pdfbox.apache.org/3.0/getting-started.html) · [ZXing](https://github.com/zxing/zxing/releases/tag/zxing-3.5.4) · [Noto Sans](https://github.com/notofonts/noto-fonts)
- Giao diện mới gồm `receipt.html`, `table-order.html`, `receipt.css`, `table-qr.css`, `receipt-actions.js`, `receipt.js`, `table-order.js` và `pos-qr.js`. Các màn hình tích hợp gồm `pos.html`, `admin-orders.html`, `customer-orders.html` và JS tương ứng. Kiểm thử bổ sung trong `ReceiptPdfTests`, `TableQrIntegrationTests`, `RestaurantRegressionTests`, `qa-cont-regression.cjs` và `local-receipt-qr-e2e.cjs`.

### Kết quả kiểm thử

| Kiểm thử | Kết quả |
| --- | --- |
| Kiểm thử nền trước sửa | PASS, 49 Java test và bốn bộ JavaScript regression. |
| Giai đoạn hóa đơn | PASS, 49 Java test trong nhóm đã chọn. Đã dựng và kiểm tra cả bốn trang của PDF mẫu nhiều món, gồm dấu tiếng Việt và số tiền lớn. |
| Maven Wrapper `test` trên H2 và `package` với nhóm hồi quy trên MariaDB | PASS, lần lượt 60 và 47 Java test, cả hai BUILD SUCCESS. Có quyền truy cập, IPN VNPay giả lập, kiểm tra giá và tên lúc bán, gửi lại, QR/POS đồng thời, thu tiền đồng thời, bàn đặt trước và tích Xu. |
| Bốn bộ hồi quy JavaScript và kiểm tra cú pháp | PASS, gồm trạng thái phiếu, CSS in, lần nhấn gửi trùng và thử lại cùng mã yêu cầu. |
| MariaDB E2E ở cổng 18099 | PASS. Mã QR hợp lệ, gộp món, STOMP cập nhật và kết nối lại, POS thu tiền, mã cũ bị từ chối, PDF tải được. Đơn DELIVERY 125.000đ giảm còn 106.250đ, cộng 10 Xu. Tải PDF lặp giữ đúng Xu và doanh thu. |
| `local-ws-smoke.cjs --isolated-h2` | PASS, SockJS XHR, STOMP kết nối lại, gửi và đọc lịch sử chat. |
| Trình duyệt | PASS cho bố cục QR tại 375px, 768px, 1024px, 1440px. Đã gửi và gọi thêm món, xem QR trong modal POS, thấy POS cập nhật 179.000đ, thu tiền, xem bàn trống, kiểm tra mã cũ, đổi A4/80 mm và tải PDF. |
| In vật lý, camera điện thoại, VNPay Sandbox bên ngoài | NOT RUN. Hộp thoại in không phản hồi qua trình duyệt thử. Mã PNG được giải mã bằng ZXing, giao diện điện thoại được mô phỏng. Thanh toán VNPay đã được kiểm thử với IPN giả lập có chữ ký. |

Log nằm trong `target/receipt-qr-qa`. Kịch bản `node src/test/js/local-receipt-qr-e2e.cjs --isolated-db` chỉ chạy với MariaDB thử và ứng dụng cổng 18099. Cần tạo ba tài khoản thử `receipt-staff`, `receipt-admin` và `receipt-customer` đúng vai trò, rồi cấp mật khẩu thử qua `RECEIPT_QR_QA_PASSWORD`.

### Cách demo

1. Trong POS, chọn bàn trống hoặc bàn đã check-in. Mở **Mã QR → Kích hoạt phiên**. Dùng tên miền hoặc IP LAN mà điện thoại có thể mở, bấm **Cập nhật ảnh QR**, rồi đưa PIN cho khách tại bàn.
2. Quét QR, chọn món, nhập PIN và gửi. Gọi thêm một món để thấy POS cập nhật cùng đơn. Thu tiền trên POS rồi mở lại link cũ để kiểm tra phiên đã kết thúc.
3. Chọn **Xem hóa đơn** hoặc **Tải PDF** sau khi thu tiền. Trong bản xem trước, chọn **A4** hoặc **80 mm** và bấm **In hóa đơn**. Nếu trình điều khiển máy in không tự nhận khổ, chọn khổ tương ứng trong hộp thoại in.
