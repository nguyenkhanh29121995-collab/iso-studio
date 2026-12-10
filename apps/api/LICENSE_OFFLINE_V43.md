# V43 — License offline: tự cấp license, nhập file license, chặn "xoá file để dùng thử lại"

## Vì sao trước đây bị "License is read-only"
- Dùng thử 14 ngày, tính từ lần chạy đầu. Hết hạn thì server từ chối mọi thao tác ghi (HTTP 402).
- Muốn kích hoạt phải có license server và khoá public, nhưng cả hai đều **chưa tồn tại**, nên không có cách nào
  thoát chế độ chỉ đọc.

> **Lưu ý về đường dẫn:** khi chạy `py app.py` không có `--data-dir`, thư mục dữ liệu chính là **thư mục chứa
> app.py**. File dùng thử vì vậy nằm ở `<thư mục app>\config\license.json`, không phải `%LOCALAPPDATA%` như mình
> nói ở câu trả lời trước.

## Cách dùng

### 1. Tạo cặp khoá ký (làm một lần)
```
py tools\license_admin.py keygen --out C:\secure\aew-license --install
```
- `license-private.key`: **khoá bí mật để ký license.** Giữ kín, sao lưu cẩn thận, không đưa vào app và không
  commit.
- `--install` ghi khoá public vào `app\services\license_public_key.txt`. File này **phải đi kèm mọi bản build** bạn
  phát hành. Có thể ghi đè bằng biến môi trường `API_WORKSPACE_LICENSE_PUBLIC_KEY` hoặc file
  `<data>\config\license-public-key.txt`.
- Tạo lại khoá (`--force`) thì mọi license đã cấp trước đó mất hiệu lực.

### 2. Máy của bạn (developer)
```
py tools\license_admin.py issue --key C:\secure\aew-license\license-private.key --customer "Owner" --perpetual --out owner.aewlic
py tools\license_admin.py install --file owner.aewlic
```
`install` cài license cho **cả máy** (`%APPDATA%\.com.apiengineering.workspace.license`). Mọi thư mục dữ liệu
trên máy, kể cả workspace tạm mà các test tạo ra, đều được tính là có license. Chỉ dùng license **không gắn máy**
(không có `--device`) cho việc này, và giữ file này riêng cho bạn.

### 3. Cấp license cho khách
1. Khách mở **Settings › License**, bấm **Copy device ID** rồi gửi cho bạn. Bạn cũng có thể tự xem ID trên máy
   đó bằng `py tools\license_admin.py device-id`.
2. Bạn tạo file license:
   ```
   py tools\license_admin.py issue --key ...\license-private.key --customer "Nguyen Van A" --plan personal --days 365 --device <device id> --out "Nguyen Van A.aewlic"
   ```
   Các tuỳ chọn khác: `--expires 2027-12-31`, `--perpetual`, `--features a,b`, `--grace-days 7`.
3. Khách vào **Settings › License › Import license file…** chọn file, hoặc dán nội dung rồi bấm *Apply pasted
   license*.

Kiểm tra một file: `py tools\license_admin.py verify --file x.aewlic`.

## Những gì đã thay đổi trong app
- **Không cần cài thêm gói:** ký và xác minh Ed25519 dùng `cryptography` nếu có, không thì dùng bản viết thuần
  Python `app/services/ed25519_pure.py`. Test đã đối chiếu hai bản cho ra chữ ký giống hệt nhau.
- **`POST /api/license/import`:** vẫn dùng được khi đang read-only. App từ chối file:
  - bị sửa (chữ ký sai);
  - của máy khác;
  - đã hết hạn quá thời gian ân hạn;
  - của sản phẩm khác.
- **Trạng thái license được cache 30 giây** vì mọi request ghi đều kiểm tra license.
- **Bịt lỗ hổng dùng thử:**
  - ngày bắt đầu dùng thử được ghi ở 3 nơi (`config\license.json`, `<data>\.trial`,
    `%APPDATA%\.com.apiengineering.workspace.trial`) và lấy ngày **sớm nhất**, nên xoá `license.json` không còn
    được thêm 14 ngày;
  - chỉnh đồng hồ máy lùi lại cũng không kéo dài được dùng thử hay license.
- **Settings › License:**
  - hiện đầy đủ Device ID, người được cấp, ngày hết dùng thử và lỗi license nếu có;
  - nút *Import license file…*, ô dán nội dung + *Apply pasted license*, *Copy device ID*;
  - ô license key online vẫn giữ để dùng sau khi có server.
- **Banner "Read-only"** ở đầu màn hình khi hết dùng thử / hết hạn / license không hợp lệ, có nút *Import
  license…*. Import xong, banner tự tắt và **thay đổi đang chờ được lưu ngay**, không cần tải lại nên không mất gì.

## Giới hạn cần biết
Kiểm tra license chạy trên máy người dùng, nên người cố tình vẫn có thể sửa code hoặc thay khoá public để vượt qua.
Chữ ký số chỉ ngăn **tự tạo license giả**, không ngăn sửa chương trình. Muốn chặt hơn thì cần license server
(kích hoạt và kiểm tra online định kỳ), là bước sau của `COMMERCIAL_PHASE1_IMPLEMENTATION.md`.

## Kiểm thử (`tests/check_license_offline.py`, mới)
- `keygen --install`, `device-id`, `issue`, `verify` chạy được; bản Ed25519 thuần Python và `cryptography` cho chữ
  ký giống nhau.
- Workspace đã hết dùng thử: hiện banner, lưu bị chặn (402).
- File bị sửa / khác máy / đã hết hạn đều bị từ chối, kèm thông báo rõ.
- Import qua **Settings › License** bằng ô chọn file: hiện LICENSED và "Owner", banner biến mất, sửa đổi đã gõ lúc
  read-only được lưu.
- Xoá `license.json` không có lại dùng thử.
- `install` license cho cả máy: thư mục dữ liệu được tính là có license, không có hạn.

Các test thương mại (`test_commercial_services`), P0–P7, P5, P6, P3 và các test khác vẫn pass.
