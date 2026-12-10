# V103 — Nhóm C

## C9. API script còn thiếu (giống Postman)
| API | Ghi chú |
|---|---|
| `pm.iterationData.get/has/toObject/unset` | Dòng dữ liệu của lần lặp (Collection Runner + data file); gửi lẻ thì rỗng |
| `pm.info.iteration / iterationCount / eventName / requestId` | `eventName` = `"prerequest"` hoặc `"test"` |
| `pm.execution.skipRequest()` | Chỉ trong pre-request. Send: không gửi, báo "Not sent…". Runner: ghi là *skipped*, không tính là lỗi |
| `pm.execution.setNextRequest(name|id)` / `postman.setNextRequest` | Runner: chạy request đó tiếp theo; `null` dừng cả lượt chạy. Có giới hạn chống vòng lặp vô tận |
| `await pm.vault.get/set/unset(key)` | Kho bí mật mã hoá (Engineering Center › Secrets). Lần đầu hỏi quyền bằng hộp thoại; lựa chọn lưu trong workspace (Settings › Workspace › "Scripts can use the vault"). Giới hạn thời gian của script tạm dừng trong lúc hỏi |
| `await` ở cấp cao nhất, `const res = await pm.sendRequest(...)` | Script chạy như hàm async |
| `postman.get/set/clearEnvironmentVariable`, `…GlobalVariable` | Cú pháp cũ |

Gợi ý `pm.` có thêm các API trên. Test: `check_script_apis_v103.py` (Worker + trong trang, vault, Send, Runner).

## C10. Initial value / Current value + Quick Look
- **Environment**: cột *Initial value* (giá trị chia sẻ, Reset quay về) và *Current value* (request dùng, script đổi).
  Gõ initial thì current theo khi hai giá trị đang giống nhau; khác nhau thì initial hiện nghiêng.
  Nút **Reset all** (current ← initial) và **Persist all** (initial ← current). Dữ liệu cũ: initial = current.
  Ngăn Environment rộng tối thiểu 560px (nếu cửa sổ đủ chỗ) để chứa 4 cột.
- **Collection variables**: cùng hai cột + Reset all / Persist all; lưu cột `initial_value` (migration tự chạy).
  `pm.collectionVariables.set` chỉ đổi current; biến do script tạo có initial rỗng (như Postman).
- **Quick Look** (nút con mắt cạnh environment): mọi biến đang hiệu lực cho request hiện tại theo
  environment › collection › global, giá trị current + initial (nếu khác), biến bị ghi đè được gạch và gắn
  "OVERRIDDEN", biến tắt mờ, bấm giá trị để copy, nút Edit mở trình sửa; Esc đóng.
- Test: `check_variables_v103.py`.

## C11. Hộp thoại theo theme + Data retention
- `frontend/public/aew-dialog.js` (`AEWDialog.confirm/prompt/alert/choose`) thay toàn bộ `confirm()/prompt()/alert()`
  của trình duyệt (runtime, History, Settings, Engineering Center…). Theo màu theme, không chặn trang, hành động
  nguy hiểm mặc định focus vào Cancel (Enter không xoá nhầm), Esc huỷ, nhiều hộp thoại thì xếp hàng.
- **Đóng tab có thay đổi chưa lưu bằng nút ×** trước đây đóng luôn, mất thay đổi; giờ hỏi Save / Don't save / Cancel
  như Postman (request mới thì Save mở hộp thoại chọn nơi lưu).
- Xem secret trong Engineering Center: hiện trong hộp thoại, nút Copy.
- **Settings › Data Safety › Data retention**: bảng từng loại dữ liệu (Request history, **Collection runs** — trước đây
  không bao giờ được dọn, Monitor results, Traces, Flow snapshots, Metrics, Audit, Access log) với số bản ghi,
  bản cũ nhất, và thời gian giữ (Keep forever / 1 ngày … 1 năm). Admin đổi được, người dùng thường chỉ xem.
  Biến môi trường `API_WORKSPACE_RETENTION_<X>_DAYS` vẫn được ưu tiên (hiện "(env)"). Nút **Clean up now**.
  Collection runs mặc định *Keep forever* (không đổi hành vi cũ).
- Test: `check_themed_dialogs.py`, `check_data_retention.py`.

## C12. Màn hình hẹp + popup
- Dưới 820px thanh bên trái trước đây bị `display:none` — không có cách nào mở collections/history. Giờ là
  **ngăn kéo** mở bằng nút ☰ trên thanh trên cùng: nền đặc, trang phía sau mờ đi; mở request thì tự đóng; Esc hoặc
  bấm ra ngoài thì đóng (cú bấm đó không kích hoạt nút bên dưới). Rộng hơn 820px thì như cũ.
- Kiểm tra ở 800px: không cuộn ngang; Quick Look, hộp thoại Save, hộp thoại xác nhận đều nằm trọn trong cửa sổ.
- Test: `check_narrow_layout.py`.
