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
