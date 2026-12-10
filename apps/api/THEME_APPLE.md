# Theme "Apple" và "Apple Dark"

Chọn trong danh sách theme như các theme khác (**Apple**, **Apple Dark**). File: `frontend/public/theme-apple.js`
(tự nạp từ `index.html` và `/classic`). Ảnh chụp giao diện thật: `docs/screenshots/docs-apple-light.png`, `…-dark.png`.

## Ngôn ngữ thiết kế
- Font hệ thống: SF Pro trên máy Apple; Segoe UI Variable / Inter trên Windows. Mono: SF Mono / Cascadia / Menlo.
- Thanh trên, sidebar, rail, thanh dưới, menu: nền trong mờ ("vibrancy": blur + saturation). Tắt khi hệ điều hành
  bật *Reduce transparency*.
- Màu hệ thống Apple: xanh #0071e3 (dark #0a84ff), xanh lá, đỏ, cam; không gradient, không glow, ẩn nền
  ambient tím/xanh của Studio.
- Sub-tab (Params, Headers…) và segmented control của Engineering Center: kiểu *segmented control* với viên
  trắng nổi. Tab request kiểu Safari (bo tròn, tab đang chọn nổi nhẹ).
- Nút: nền xám nhạt bo 8px; nút chính (Send) xanh đặc. Ô nhập/dropdown: viền mảnh, **halo xanh 4px** khi focus,
  mũi tên select kiểu macOS (▴▾). Menu: kính mờ, dòng được chọn tô xanh chữ trắng.
- Màu cú pháp theo **Xcode** (light và dark) qua các contract `--code-*`, `--j-*`, `--syn-*`.
- Thanh cuộn mảnh kiểu overlay.

## Kiểm tra (đã thêm 2 theme vào cả 3 bộ test giao diện)
- Tương phản cú pháp: 880 token × 20 theme, 0 lỗi.
- Ô nhập/checkbox/dropdown trong Engineering Center giống bên ngoài: 20 theme × 6 control, 0 khác biệt
  (bắt được và đã sửa viền kép ở ô chọn ngôn ngữ Code laboratory).
- Màu trạng thái completed/error: 20 theme, 0 lỗi.
- Render giao diện thật (app server + `/classic`) cho cả Apple và Apple Dark.
Cần `npm run build` để bản React nạp `theme-apple.js`.

## Bản 2 — giống macOS hơn (sau phản hồi "chưa giống Apple")
Bản 1 chỉ đổi màu/bo góc trên bố cục cũ. Bản 2 đổi cấu trúc thị giác theo cửa sổ macOS:
- **Một sidebar duy nhất** (source list): rail icon + Collections chung một nền mờ, không còn viền chia,
  ô "W" bị ẩn, mục đang chọn là ô bo tròn tô xanh nhạt (không còn vạch dọc gradient). Tiêu đề nhóm chữ thường
  nhỏ màu xám thay cho CHỮ HOA giãn chữ; ô tìm kiếm kiểu macOS có kính lúp vẽ bằng SVG (thay emoji 🔍).
- **Toolbar thống nhất**: logo xanh đơn sắc (bỏ gradient tím), bỏ dòng "ENGINEERING WORKSPACE", bỏ vòng
  "orbit"; "local server" thành chấm xanh + chữ xám; Quick actions thành ô tìm kiếm xám; Environment thành
  pop-up button (bỏ nhãn ENVIRONMENT); icon toolbar không khung.
- **Thanh địa chỉ kiểu Safari**: method + URL trong một ô xám bo 10px, focus thành trắng có halo xanh;
  Send là nút xanh; Save/Code/Docs nút xám không viền.
- **Segmented control thật**: Params/Authorization/… và Body/Cookies/… nằm trong một rãnh xám, tab đang chọn là
  viên trắng nổi.
- **Bảng kiểu inset-grouped**: bỏ đường kẻ dọc, chỉ còn đường kẻ ngang mảnh, góc bo 10px, tiêu đề cột xám nhỏ.
- **Màu method theo màu hệ thống Apple**: GET xanh lá, POST cam, PUT xanh dương, PATCH tím, DELETE đỏ.
- Phím tắt hiển thị như keycap macOS; thanh trạng thái dưới mảnh, chữ hệ thống.
Ảnh chụp mới là **giao diện React thật** (app server + bundle hiện có), không phải `/classic`.

## Bản 3 — cấu trúc cửa sổ macOS (Big Sur trở lên)
- **Sidebar chạy hết chiều cao cửa sổ**, nút đóng/thu nhỏ/phóng to (đỏ/vàng/xanh) ở trên cùng sidebar;
  **toolbar chỉ nằm trên vùng nội dung**; thanh Console/Monitor nằm dưới vùng nội dung. Làm bằng CSS grid trên
  `#root` + `display:contents` cho `.body` — không đổi DOM, các theme khác không bị ảnh hưởng.
- **Thanh chọn navigator kiểu Xcode**: dãy icon (Collections, Environments, History, Flows…) nằm ngang ở đầu
  sidebar thay vì cột dọc riêng. Khi thu sidebar về 50px, icon tự quay lại dạng dọc (container query).
- Toolbar: tiêu đề "API Studio" đậm 15px kiểu tiêu đề cửa sổ, tên workspace xám nhỏ bên cạnh.
- Ba chấm đỏ/vàng/xanh **chỉ để trang trí** (không bấm được). Nếu chạy bản desktop trên macOS có thanh tiêu đề
  thật của hệ điều hành, sẽ thấy hai bộ — khi đó cần ẩn bộ trang trí (báo để thêm điều kiện).

## Sửa lỗi — Console / Monitor log không mở được (bản 3)
Bản 3 ép `.footbar{height:28px!important}` để thanh dưới mảnh hơn. Khi bấm Console/Monitor log, app mở panel bằng
cách đặt chiều cao inline (`height: 300px`) — rule `!important` đè lên nên panel không bao giờ cao lên.
Giờ chỉ thanh **đang đóng** mới bị làm mảnh (`.footbar:not(.open)`), panel mở và kéo giãn bình thường.
Test mới `tests/check_console_panel_themes.py` (app thật, Chromium): mở/đóng Console và Monitor log trên dark,
light, orbit, chibi, apple, apple-dark. Đã thử đưa lỗi cũ trở lại → test báo lỗi đúng chỗ.
