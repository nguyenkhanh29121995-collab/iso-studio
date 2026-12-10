# Highlight từng ký tự thay đổi — Compare responses & Compare versions

Trước: giá trị bị đổi hiển thị nguyên cả chuỗi cũ (gạch ngang) → chuỗi mới, phải tự dò khác ở đâu.
Giờ chỉ **đúng các ký tự khác nhau** được tô: đỏ ở bên cũ (Base / Before), xanh ở bên mới (Compare / After).

- `REQ-004` → `REQ-005`: chỉ tô `4` / `5`. `PAID` → `PENDING`: tô `AID` / `ENDING`.
  `/posts` → `/comments`: tô `pos` / `commen`.
- Chuỗi dài (body, note…) mà chỉ khác vài ký tự: phần giống nhau được **thu gọn** thành `…` (rê chuột để biết số ký tự
  ẩn), giữ 40 ký tự ngữ cảnh quanh chỗ khác.
- Hai giá trị gần như khác hoàn toàn (ví dụ `PAID` → `cancelled by user`): tô cả chuỗi như "thay thế", không rải vụn.
- Áp dụng ở: Compare responses (header, body JSON, body dạng text theo dòng), Compare versions (URL/method/… dạng
  Before/After, header/params dạng key-value, body JSON, body dạng dòng — dòng xoá và dòng thêm liền nhau được ghép cặp
  để tô từng ký tự).

Thuật toán (`frontend/src/runtime/lib/textDiff.js`): bỏ phần đầu/cuối giống nhau → LCS theo ký tự cho phần giữa (giới hạn
250 000 ô), quá lớn thì LCS theo từ, quá nữa thì coi là thay thế; gộp các "đảo" giống nhau 1–2 ký tự kẹt giữa hai chỗ sửa;
nếu phần giống < 25% thì hiển thị là thay thế cả chuỗi.

## Test
- `tests/js/textDiff.test.mjs` — 7 unit test (1 ký tự, chèn/xoá giữa chuỗi, thay thế hoàn toàn, gộp đảo, chuỗi dài thu gọn,
  đầu vào lớn ≤ 1,5 s theo từ, escape HTML, ghép cặp dòng).
- `tests/check_char_diff_ui.py` — 7/7 trên runtime hiện tại (dev harness): REQ-004/005, PAID/PENDING, 1 ký tự trong 800
  được tô và phần còn lại thu gọn, header được tô, dấu tô nằm cùng dòng với chữ, Compare versions có tô, không lỗi JS.
Cần `npm run build`.
