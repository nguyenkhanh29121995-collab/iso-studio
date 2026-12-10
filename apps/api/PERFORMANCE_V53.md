# V53 — Bước 2: tốc độ tải và độ mượt giao diện

## Đo trước khi sửa (`tools/perf_bench.py`, mới)
Công cụ đo tự dựng app với workspace trống, lấy trung vị của 3 lần chạy:
- số script và dung lượng tải lúc khởi động, thời gian tới khi workspace sẵn sàng;
- thời gian JavaScript khi gõ 400 ký tự trong Body và chuyển tab 15 lần;
- thời gian JavaScript khi trang thay đổi DOM liên tục trong 3 giây, tức chi phí của các bộ theo dõi
  (MutationObserver) chạy thường trực.

Profiler khi gõ trong Body chỉ ra **hai chỗ tốn nhất**:
1. **Mỗi phím** đều ghi toàn bộ "ảnh chụp UI" (JSON của mọi tab, độ rộng cột…) vào `localStorage` một cách đồng
   bộ: ~220 ms cho 400 phím.
2. Đặt lại con trỏ (`removeAllRanges` / `addRange`) sau mỗi lần tô màu dòng. Việc này **là cần thiết**, vì dòng
   được vẽ lại sau mỗi phím. Đã thử bỏ qua khi con trỏ đã đúng chỗ nhưng đo không cải thiện, nên không giữ.

## Đã sửa
1. **Theme nặng chỉ tải khi dùng** (`theme-loader.js`):
   - `theme-chibi.js` (195 KB), `theme-orbit.js` (120 KB) và `theme-apple.js` (27 KB) trước đây tải mỗi lần mở
     app. Theme không dùng vẫn theo dõi cả trang và chạy dọn dẹp mỗi khi DOM đổi.
   - Giờ `index.html` chỉ khai báo chúng (`<script type="aew/lazy" data-theme-script="orbit" …>`: không tải, không
     chạy; bước build vẫn gắn hash). Loader tải đúng theme khi `html[data-theme]` chọn nó: lúc khởi động cho theme
     đã lưu, hoặc khi người dùng chọn. Rê chuột vào lựa chọn theme thì bắt đầu tải trước.
   - `AEWThemes.ensure(name)` trả về promise khi theme đã áp dụng. Các test theme dùng hàm này.
2. **Một bộ theo dõi cho cả `app-fixes.js`:**
   - Trước đây có 4 bộ theo dõi toàn trang; hai trong số đó chạy `querySelector` ở **mỗi** thay đổi, một cái theo
     dõi **mọi** thay đổi chữ trên trang. Giờ chỉ còn một bộ, gộp lại chạy một lần mỗi khung hình (`onDomChange`).
   - Việc theo dõi thay đổi chữ chỉ gắn vào chính Body editor.
3. **Ảnh chụp UI ghi tối đa mỗi 300 ms** (thay vì mỗi phím), và ghi ngay khi trang bị ẩn hoặc tải lại, nên F5 vẫn
   khôi phục đúng. Bản đang chạy dùng `app-fixes.js`; trong source là `persistFastUiStateSoon()` trong
   `workspaceRuntime.js`.
4. **Thu gọn script phụ khi build:** plugin build nén (esbuild) mọi script trong `frontend/public` (trước đây ~850
   KB chưa nén). Tên biến toàn cục được giữ nguyên; script nào nén lỗi thì giữ bản gốc. Tắt bằng `AEW_NO_MINIFY=1`.
   **Chưa chạy thử được ở đây**, vì cần build (V52).
5. **Monaco offline:** plugin V95 chép Monaco từ `node_modules` vào `frontend-dist/monaco` khi build (`monaco-editor`
   có sẵn trong lockfile), nên không còn phụ thuộc CDN. Có hiệu lực sau khi build.

## Kết quả đo (trước → sau)
Đo trên bản đang chạy: theme mặc định, cùng máy, trung vị 3 lần.

| | Trước (v52) | Sau |
|---|---|---|
| Script tải lúc khởi động (KB truyền) | 564 | 535 |
| JS khi gõ 400 ký tự + chuyển tab | 1312 ms | **1184 ms (−10%)** |
| JS khi trang đổi DOM liên tục 3 s | 145 ms | **117 ms (−19%)** |
| Thời gian tới khi sẵn sàng | ~840 ms | ~845 ms (không đổi) |

Sau khi build từ source (V52), mức tiết kiệm sẽ lớn hơn:
- source đang nạp **cả** theme Chibi lẫn Apple ngay từ đầu (~220 KB nữa), giờ cũng chỉ tải khi dùng;
- ~850 KB script phụ sẽ được nén;
- file chết `index-v70.js` biến mất.

Đo lại sau build bằng:
```
py tools\perf_bench.py --dist frontend-dist.bak --dist frontend-dist
```

## Kiểm thử
- **`tests/check_theme_lazy.py` (mới):**
  - lúc khởi động không tải 3 theme nặng;
  - chọn Orbit thì tải và áp CSS của Orbit;
  - Apple Dark và Apple dùng chung một lần tải;
  - quay về Dark thì Orbit tự dọn dẹp.
- Các test theme (`check_v95_theme_contrast`, `check_eng_form_parity`, `check_eng_status_colors`,
  `check_tab_buttons_hover`) chờ theme tải xong rồi mới đo, và vẫn pass trên 20 theme.
- Các test chung vẫn pass.
