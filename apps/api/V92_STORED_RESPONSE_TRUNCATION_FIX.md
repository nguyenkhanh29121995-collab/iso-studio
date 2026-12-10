# V92 — Pretty sau F5 bị dàn thành một dòng ngang

## Nguyên nhân gốc
Sau F5, response được nạp lại từ bảng `responses` (`/api/response/last-<id>`).
`Store.save_response` cắt `res_body` ở `MAX_STORED_BODY = 200_000` ký tự. Response
~196 KB có trường `fileBase64` lớn bị cắt giữa chuỗi base64 → không còn là JSON
hợp lệ → `JSON.parse` lỗi → Pretty rơi về raw text (một dòng dài) và hiện thông báo
"isn't strict JSON". Bản fix v91 (unwrap JSON-string) không chạm tới trường hợp này.

## Thay đổi
- Backend (`app/_legacy.py`): thêm `MAX_STORED_RESPONSE_BODY` (mặc định 10.000.000 ký tự,
  override bằng env `AEW_MAX_STORED_RESPONSE_CHARS`) cho saved/last response.
  History và run items vẫn giữ giới hạn 200k.
- `get_response` trả thêm `truncated` (body lưu ngắn hơn `size_bytes` đã nhận) để
  nhận diện các bản ghi cũ đã bị cắt.
- Frontend (source + `frontend-dist` + `postman-clone.html`):
  - `applyStoredResponse` giữ `truncated` / `storedSize`.
  - Pretty: nếu body đã lưu vẫn không parse được, dùng `indentJsonLoose` — indent theo
    token, không cần JSON hợp lệ — thay vì một dòng ngang.
  - Thông báo rõ "bản lưu bị cắt, Send lại để lấy body đầy đủ" thay cho "not strict JSON".
- Cache key bundle: `v92-response-pretty-truncated`.

## Lưu ý
Bản ghi "Last response" đã lưu trước v92 vẫn bị cắt trong DB — Pretty sẽ indent phần còn
lại; bấm Send một lần để lưu lại bản đầy đủ.

Test: `tests/check_v92_stored_response_truncation.py`.
