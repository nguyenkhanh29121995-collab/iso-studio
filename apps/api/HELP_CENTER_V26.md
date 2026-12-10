# V26 — Help Center cho người mới và popup mượt như phần còn lại của app

## Help Center (`frontend/public/help-center.js`)

**Cách mở**
- Nút **?** trên thanh trên cùng, cạnh chuông thông báo.
- Phím **F1**.

**Nội dung**
- Mở bằng dialog có sẵn của app (`#modal`), nên có cùng hiệu ứng và hành vi Esc / bấm nền để đóng.
- Có ô tìm kiếm. Song ngữ **EN / VI**, lựa chọn được ghi nhớ; mặc định theo ngôn ngữ của trình duyệt.
- 10 chủ đề: Getting started, Sending requests, Environments & variables, Collections, Scripts & tests,
  Collection Runner, History & comparing responses, Documentation & changelog, Keyboard shortcuts,
  Troubleshooting.
- Mỗi chủ đề có nút **Show me** để mở hướng dẫn từng bước ngay tại phần giao diện tương ứng.

**Guided tour (hướng dẫn từng bước)**
- Làm tối màn hình và khoanh sáng đúng phần giao diện thật, kèm thẻ giải thích. Các bước:
  - Collections, Tabs, Method & URL, Send, Environment;
  - Request details, Response, History, Collection Runner, Quick actions, Help.
- Điều khiển: Next / Back / Skip; phím ← → Enter Esc.
- Bước nào không có phần giao diện tương ứng trên màn hình thì tự bỏ qua.
- Thẻ tự đặt dưới, trên hoặc cạnh phần đang khoanh để không che mất.

**Lần đầu mở app**
- Hiện một thẻ nhỏ **"New here?"** ở góc dưới trái, không chặn thao tác, với 3 lựa chọn: Take the tour /
  Open Help / Not now.
- Chọn bất kỳ cái nào thì không hiện lại (`localStorage aew.onboarding.v1`).
- Không hiện khi app chạy tự động (`navigator.webdriver`), nên không ảnh hưởng test.

## Popup trong tab collection giống popup của app
Trước đây tab collection tự vẽ menu, bảng phím tắt và dùng `window.confirm()`, nên không có hiệu ứng và giao diện
khác hẳn phần còn lại. Giờ:
- **Menu ⋯ và menu ghim environment** dùng `.menu` của app:
  - cùng nền, viền, bóng và hiệu ứng `popIn`;
  - đường kẻ `<hr>`, phím tắt hiển thị bằng `.kbd`.

  Menu được mở sau handler "đóng mọi menu khi click" của app, nên không bị đóng ngay lúc vừa mở.
- **Bảng phím tắt** dùng dialog `#modal` của app (đóng bằng `?`, Esc hoặc Close).
- **Hộp xác nhận** (bỏ chỉnh sửa tài liệu, cho mọi request kế thừa auth, xoá script):
  - dùng `appConfirm()`, tức dialog của app, có nút danger;
  - Enter để đồng ý, Esc để huỷ;
  - đóng bằng cách khác (vd. bấm nền) thì tính là Huỷ.

## Kiểm thử
- **`tests/check_help_center.py` (mới):**
  - nút ? nằm cạnh chuông; mở ra có 10 chủ đề;
  - tìm "runner" thì nhảy tới chủ đề Collection Runner;
  - đổi sang VI thì tiêu đề và nội dung đổi theo;
  - tour: bước 1 → 2 làm vùng khoanh dời đi; ← → hoạt động; Esc thoát;
  - các bước sidebar / url / send / env / reqtabs / response / history / help đều tìm thấy phần giao diện thật;
  - F1 mở trợ giúp; thẻ welcome đóng được và ghi nhớ.
- **`tests/check_collection_tab.py`:**
  - bảng phím tắt mở trong `#overlay.show #modal.ct-kbd-modal` và Esc đóng;
  - menu ⋯ (class `.menu`) vẫn còn sau click.

Toàn bộ test khác vẫn pass.
