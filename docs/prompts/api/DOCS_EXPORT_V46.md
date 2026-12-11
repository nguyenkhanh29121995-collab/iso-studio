# V46 — File tài liệu .html tải về bị mất giao diện

## Nguyên nhân
1. **Không có CSS.**
   - `buildDocsStandaloneHtml()` chỉ chép các thẻ `<style>` trên trang vào file xuất.
   - Khi chạy bản build (dist), toàn bộ giao diện của app nằm trong file liên kết `/assets/index-*.css`, không
     phải `<style>`, nên file tải về gần như không có CSS.
   - Kết quả là nhãn method, khung endpoint, bảng tham số… hiện thành chữ trơn như ảnh. Bản dev (Vite) chèn CSS
     bằng `<style>` nên không thấy lỗi.
2. **URL bị `//`:** biến `{{baseUrl}}` có `/` ở cuối (`https://…com.vn/`), cộng với path bắt đầu bằng `/`, thành
   `https://…com.vn//api/v1/…`.

## Sửa (source `workspaceRuntime.js` + bundle dist)
- **File xuất chép mọi rule CSS đang áp dụng** (`document.styleSheets[].cssRules`, kể cả stylesheet liên kết), nên
  file .html tải về tự hiển thị đúng giao diện, không cần app hay server. Các rule riêng cho bản xuất vẫn giữ như
  cũ:
  - trang cuộn được;
  - toolbar dính trên cùng;
  - bấm vào endpoint để mở / đóng;
  - ô lọc, Expand all / Collapse all.
- **Sau khi thay biến, URL dạng `http(s)://` được gộp các dấu `/` liên tiếp trong phần path thành một**, phần
  `https://` giữ nguyên. Áp dụng cho cả tài liệu xem trong app lẫn file xuất.
- Bundle core đổi tên thành `index-v78.js` để trình duyệt lấy bản mới.

## Kiểm thử (`tests/check_docs_export_html.py`, mới)
- `baseUrl = https://uat-los-fas-api.example.com/` và các request `{{baseUrl}}/api/v1/...`.
- Generate tài liệu (giả lập bỏ qua bước AI vì môi trường test không có provider), rồi bấm Download .html:
  - file có CSS của tài liệu (`.sw-op-head`, `.doc-method`) và không còn `//api/`;
  - mở riêng file (`file://`, không có server): khung endpoint có viền trái 4px, nhãn method có nền màu, phần
    đầu endpoint xếp dạng flex, trang cuộn được;
  - bấm vào một endpoint thì phần chi tiết mở ra.
