# V100 — Hộp thoại "Save request": chọn nơi lưu có tìm kiếm

Trước: "Save to" là một `<select>` (đã bị đổi thành dropdown tùy biến) liệt kê phẳng mọi collection và folder,
folder chỉ thụt lề bằng khoảng trắng + emoji, không tìm được, danh sách đè lên cả hộp thoại.

Giờ (`frontend/public/save-location.js`):
- Ô tìm kiếm "Search collections and folders": tìm theo tên ở mọi cấp, kết quả hiện đường dẫn cha
  (vd. `Fraud checks  A ESB TRAN SHB › Cards`), phần khớp được tô màu; không có kết quả thì báo rõ.
- Cây collection/folder: mũi tên mở/đóng, biểu tượng khác nhau cho collection và folder, số request ở mỗi nơi,
  nơi lưu hiện tại được mở sẵn, tô đậm và có dấu ✓.
- Dòng "Saving to: Collection › Folder" luôn cho biết request sẽ vào đâu.
- "+ New collection" cố định ở cuối khung: chọn sẽ hiện ô tên và đưa con trỏ vào đó.
- Phím: gõ để tìm, ↑/↓ di chuyển, →/← mở/đóng folder, Enter chọn (không lưu), Esc xoá ô tìm,
  Enter ở ô Name hoặc Ctrl+Enter ở bất kỳ đâu = Save.
- Dùng màu của theme (đã kiểm tra Dark, Light, Dracula, Apple, Orbit, Chibi).
- Áp dụng cho cả "Save to collection…" trong History (`#hxSaveTarget`).

`<select>` gốc vẫn ở trong DOM (ẩn) và giữ giá trị, nên logic lưu không đổi. `#sCol` không còn class `.sel`
để dropdown chung không bọc nó; nếu runtime cũ đã bọc thì lớp bọc cũng bị ẩn.

Test: `tests/check_save_location.py`.
