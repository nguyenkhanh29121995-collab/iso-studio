# Radio tròn đều, chấm giữa nằm đúng tâm — trong và ngoài Engineering Center như nhau

## Nguyên nhân
`workspace.css` có **hai** định nghĩa radio cùng áp dụng một lúc:
1. kiểu 15px, nền màu chọn + chấm trắng 7px vẽ bằng `::before` (căn giữa bằng grid);
2. kiểu 14px (khai báo sau), viền **4,5px** làm vòng màu, ruột trắng 5px.
Khi chọn, cả hai cùng có hiệu lực: chấm trắng 7px nằm trong lỗ 5px → tràn lệch về một phía, vòng màu dày mỏng không
đều. Viền 4,5px (số lẻ) còn bị làm tròn khác nhau ở các mức zoom 125% / 150% (thường gặp trên Windows) nên càng lệch.

## Sửa
Một định nghĩa duy nhất, số nguyên, chẵn: hộp 16px, viền 1px, chấm trắng 6px vẽ bằng `radial-gradient` ngay trên nền
(không pseudo-element, không căn grid → vòng và chấm không thể làm tròn lệch nhau). Dùng chung cho mọi radio, trong và
ngoài Engineering Center.

## Test
- `tests/check_radio_geometry.py`: chụp radio ở zoom **100 / 125 / 150 / 200 %** trên **20 theme**, tách vòng và chấm
  theo màu từng pixel, so tâm và độ tròn; mọi radio cùng kích thước. Bản mới: 0 lỗi. Chạy lại với CSS cũ: **17 lỗi**
  (lệch tâm tới 2,8px, vòng 21×23px) — test thấy đúng lỗi bạn thấy.
- `tests/check_eng_form_parity.py`: thêm radio (bật/tắt) vào so sánh trong/ngoài Engineering Center — 20 theme × 8
  control, 0 khác biệt. Đã tắt transition trong test để không bị kết quả chập chờn.
Cần `npm run build`.
