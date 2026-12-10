# V21 — Collection › Scripts dùng đúng trình soạn script của request

## Vấn đề
Tab Scripts của collection dùng một `<textarea>` riêng, nên:
- không có gợi ý `pm.*` khi gõ (như `pm.envi…` → `pm.environment.set`);
- không có gợi ý `{{biến}}`;
- chữ không được tô màu như ở request.

## Sửa
- Ô soạn giờ dùng **đúng markup của tab Scripts trong request**: `.editor.req-script-editor` với lớp tô màu
  `pre.hl` và `textarea.raw.json-editor[data-lang=js]`. Nhờ vậy dùng chung font, màu cú pháp, tự thụt dòng,
  tự đóng ngoặc và phím Tab.
- Runtime (source và `index-v71.js`) mở rộng phần gợi ý cho mọi ô có `data-pm-script="pre|test"`:
  - `SUGG_FIELDS` thêm `[data-pm-script]`, nên gõ `{{` hiện danh sách biến;
  - `pmContext` chấp nhận `data-pm-script`, nên gõ `pm.` hiện gợi ý; danh sách gợi ý theo đúng loại script
    (pre-request hoặc post-response) giống request;
  - thêm sự kiện `input` cho `[data-pm-script]` để tô màu lại khi gõ;
  - `__AEW.syncEditor(textarea)` được mở ra để tô màu ngay khi mở tab.
- Snippets chèn qua `execCommand('insertText')`, nên vẫn tô màu và Undo được.
- Bỏ cột số dòng tự làm và dòng chú thích cũ; chú thích mới ghi:
  "Type `pm.` for suggestions · `{{` for variables · Tab indents · saved automatically".

## Kiểm thử (`tests/check_collection_tab.py`)
- Gõ `pm.envi` trong ô Pre-request thì popup gợi ý `.sugg` hiện `pm.environment.set`.
- Lớp `.hl` có các thẻ `span` tô màu.
- Font của ô soạn giống ô soạn script của request.
- Các bước cũ (snippet, lưu, chạy script của collection khi Send và trong Runner) vẫn pass.

# V22 — Sửa lỗi trang collection chồng lên request

**Triệu chứng.** Sau khi mở tab collection rồi chuyển sang một tab request, trang collection (vd. Documentation)
vẫn hiện bên dưới request: hai giao diện chồng lên nhau.

**Nguyên nhân.** Ở v20, `collection-tab.js` có rule `#specialPane:has(> .ct-root){display:flex!important}` để dựng
khung cuộn. Workspace ẩn `#specialPane` bằng `style="display:none"` khi tab request đang mở, nhưng `!important`
trong stylesheet thắng inline style. Vì vậy pane vẫn hiện, kèm nội dung collection còn lại bên trong.

**Sửa.**
- Không đụng tới `display` của `#specialPane` nữa; chỉ còn `padding:0` và `overflow:hidden`.
- `.ct-root` dùng `height:100%` (pane là flex item nên đã có chiều cao xác định). Header và thanh tab vẫn đứng
  yên, chỉ phần thân cuộn như v20.

**Kiểm thử.** `check_collection_tab.py`:
- Khi mở một request: `#specialPane` có `display: none` và trang collection cao 0.
- Khi quay lại collection: pane hiện lại, `.ct-body` cao hơn 200px.
