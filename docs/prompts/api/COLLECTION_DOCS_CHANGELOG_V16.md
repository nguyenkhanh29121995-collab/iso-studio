# V16 — Collection: bố cục Overview mới, Documentation editor, Changelog chi tiết

Dựa trên v15: giữ nguyên phần tải biến lazy và chống render storm của V13/V14.

## Overview
- **Bố cục:** hai cột cân đối (`minmax(0,1fr)` và 300–360px), nội dung căn giữa trong khoảng 1360px. Các thẻ
  (card) cùng viền, bo góc và khoảng cách 20px. Màn hình hẹp hơn 1060px thì cột phải chuyển thành lưới 2 cột;
  hẹp hơn 700px thì xếp thành 1 cột.
- **Header và tab:** dính ở mép trên; bỏ padding của `#specialPane` nên không còn nội dung lộ phía trên header.
- **Cột trái:**
  - **About:** hiển thị Markdown. Nội dung dài được thu gọn, chỉ làm mờ và hiện "Show more" khi thật sự tràn.
    Có nút Edit và View documentation. Chưa có mô tả thì hiện ô gọn kèm nút *Add description*.
  - **Requests:** ô lọc; folder thu/mở được kèm số đếm; mỗi dòng có method, tên, URL, nhãn *inherits auth* và
    biểu tượng khi request đã có tài liệu.
- **Cột phải:**
  - 4 ô số liệu: Requests, Folders, Runs, Variables (Runs và Variables bấm được để mở tab tương ứng).
  - Bảng thông tin: Authorization (kèm số request kế thừa), Scripts, Created by, Last updated (thời gian tương đối).
  - Pinned environments.
  - **Recent activity:** dòng thời gian theo Today / Yesterday / ngày. Chấm màu theo loại: thêm, sửa, đổi tên,
    xoá. Mỗi mục kèm các phần đã sửa hoặc tên cũ, người sửa và thời gian. Có link sang tab Changelog.
  - Monitors và Mocks.

## Changelog (tab mới)
- **Backend** (`_log_collection_changes`):
  - Ghi lại thay đổi theo từng phần, có giá trị trước/sau: Name, Method, URL, Params, Headers, Body,
    Authorization (token/mật khẩu được che `••••••`), Pre-request script, Post-response script, Documentation,
    Settings. Ở cấp collection: Documentation, Authorization, Scripts, Pinned/Default environment, Folder docs.
  - Các lần sửa của cùng một đối tượng trong 10 phút được gộp thành một mục (giữ giá trị trước đầu tiên và giá trị
    sau mới nhất). Sửa rồi hoàn tác thì mục bị xoá. Một mục chỉ đổi tên được ghi là *Renamed*.
  - Bỏ qua các thay đổi do app tự điền giá trị mặc định vào request cũ: mặc định của auth, và các key settings
    trước đó chưa có.
- **API:** `GET /api/collections/<id>/changelog?limit&before&action&q`, với `action` là
  edited / added / renamed / deleted. Overview dùng 12 mục mới nhất.
- **Giao diện:**
  - Ô tìm theo tên request; bộ lọc All / Edited / Added / Renamed / Deleted; nhóm theo ngày; *Load older changes*.
  - *View changes*: giá trị một dòng hiện dạng ~~cũ~~ → mới. Nội dung nhiều dòng hiện diff từng dòng (dùng
    `AEWCompare._diff`) kèm 2 dòng ngữ cảnh, phần còn lại được thu gọn.
  - Nút *Open* để mở request.
- **Phần Versions:** `/api/versions` chỉ trả các mục gắn với một version đã lưu; nhật ký tự động có tab riêng.

## Documentation (tab mới) và trình soạn Markdown
- **Tab Documentation:**
  - Mục lục cố định bên trái, có ô tìm kiếm. Bấm một mục để cuộn tới.
  - Phần giới thiệu: tên collection, mô tả, số request, kiểu auth, các environment.
  - Từng folder: tên và mô tả.
  - Từng request: method, tên, nút *Open request*; URL kèm nút copy; mô tả; auth (ghi rõ nếu kế thừa từ
    collection); Params, Headers, Body (JSON được format); cURL mẫu kèm nút *Copy*.
- **Trình soạn Markdown:**
  - Thanh công cụ: heading, đậm, nghiêng, gạch ngang, danh sách gạch đầu dòng, danh sách số, checklist,
    trích dẫn, inline code, khối code, link, ảnh, bảng, đường kẻ.
  - Ba chế độ Write / Split / Preview, có xem trước ngay khi gõ.
  - Phím tắt: Ctrl+B / I / K / E, Ctrl+S hoặc Ctrl+Enter để lưu, Esc để huỷ (hỏi lại nếu có thay đổi chưa lưu).
    Tab/Shift+Tab thụt lề danh sách; Enter tự thêm dòng mới cho danh sách, hoặc kết thúc danh sách khi dòng trống.
  - Đếm số từ và báo *unsaved*. Các thao tác giữ được Undo của trình duyệt.
- **Markdown được hiển thị an toàn:** h1–h4, đoạn văn, đậm/nghiêng/gạch ngang, code, link và ảnh (chỉ cho phép
  http(s), mailto, #, và ảnh `data:image`), danh sách lồng nhau, checklist, trích dẫn, đường kẻ, khối code có
  nhãn ngôn ngữ, bảng có căn lề, tự nhận link.
- **Nơi lưu:** mô tả collection ở `c.description`; mô tả folder ở `c.folderDocs` (thêm vào
  `COLLECTION_META_KEYS`); mô tả request ở `req.description`, đồng bộ sang các tab request đang mở.

## Kiểm thử
`tests/check_collection_tab.py` mở rộng thêm:
- Bố cục 2 cột (cột phải nằm bên phải, cùng mép trên, hẹp hơn cột trái) và 4 ô số liệu.
- Trình soạn: Ctrl+B, xem trước trực tiếp có bảng, đổi chế độ Preview/Split, lưu; About hiển thị h1, chữ đậm,
  danh sách và bảng.
- Recent activity hiện các mục của Today.
- Changelog:
  - "No auth" hiện đã sửa URL và Headers; *View changes* cho thấy `{{base}}/plain` → `{{base}}/plain/v2` và
    `X-Trace: 1`.
  - Lọc *Renamed*: thấy *Create draft* (từ *Draft*) và *Echo renamed* (từ *Echo*). Lọc *Added* và tìm kiếm
    hoạt động.
- Documentation: mục lục đúng; auth hiện là kế thừa; cURL đúng; soạn mô tả request bằng nút danh sách trên thanh
  công cụ; soạn mô tả folder; tìm trong tài liệu.
- Sau reload: tài liệu của folder và của request vẫn còn.

Toàn bộ test khác vẫn pass: Runner advanced/console, History (API + UI), Response history/compare, Resolved URL,
P0–P7, P5, P6, V35, V41, V89, P3, commercial services.
