# V12 — Runner › Advanced settings (giống Postman, chạy được thật)

Phần **Advanced settings** của Collection Runner thêm 6 tuỳ chọn, mỗi tuỳ chọn có ⓘ giải thích. Lựa chọn được
nhớ theo từng tab Runner và dùng làm mặc định cho lần chạy sau. Công tắc cũ "Stop on error" được đổi tên thành
**"Stop on failed request (4xx/5xx)"**, vì nó dừng khi request trả status lỗi, khác với tuỳ chọn của Postman.

| Tuỳ chọn | Mặc định | Tác dụng |
|---|---|---|
| Persist responses for a session | ☑ | Lưu headers và body của response vào run và History. Khi tắt: chỉ xem được trong phiên đang mở, database lưu body rỗng. Console ghi chú rằng response không được lưu. |
| Turn off logs during run | ☐ | Không ghi request vào Console, không ghi `console.log` của script. |
| Stop run if an error occurs | ☐ | Dừng khi request không gửi được (network, DNS, TLS, timeout) hoặc script ném lỗi. Run có trạng thái `stopped` và lý do dừng. |
| Keep variable values | ☑ | Biến mà script `pm.environment.set/unset` trong lúc chạy được ghi vào environment khi run xong. Khi tắt: environment giữ nguyên. |
| Run collection without using stored cookies | ☐ | Run bắt đầu với cookie jar rỗng. Cookie do response trả về vẫn được gửi cho các request sau trong cùng run. |
| Save cookies after collection run | ☑ | Cookie nhận được trong run được lưu vào cookie jar khi run kết thúc. Khi tắt: bỏ đi. |

## Script chạy ngay trong lúc run (nền tảng của "Keep variable values")

Trước V12, Runner chỉ thay `{{biến}}` một lần lúc bắt đầu, và test script chỉ chạy trên trình duyệt *sau khi*
run xong. Hệ quả: `pm.environment.set('token', …)` ở request Login không đến được request sau.

Server không có engine JavaScript, nên việc chạy script được chuyển cho trình duyệt đã bấm Run:

1. Request chạy từ app được gửi kèm `scriptBridge:true` và các tuỳ chọn Advanced (gắn qua jQuery prefilter
   trên `POST /api/run`).
2. Trước mỗi request có pre-request script, và sau mỗi response có test script, server tạo một "task" rồi chờ.
3. `runner-advanced.js` long-poll `GET /api/run-tasks/<runId>`, chạy script trong Worker sandbox với biến hiện
   tại của run, rồi `POST /api/run-tasks/<runId>/<taskId>` trả kết quả về: thay đổi `environment`,
   `collectionVariables`, `variables`; tests; logs; lỗi; URL và headers bị pre-request sửa.
4. Server cập nhật biến của run theo thứ tự ưu tiên của Postman: local > iteration data > environment >
   collection. Request tiếp theo dùng giá trị mới.
5. Kết quả test và console được lưu ngay vào run item (`scriptResults`, `scriptLogs`). Run Results hiển thị
   chúng, không chạy lại script.
6. Khi run kết thúc, `/api/run-tasks` trả danh sách biến environment đã đổi hoặc bị xoá. Nếu
   **Keep variable values** bật, app ghi các thay đổi này vào environment của run và báo
   "Kept N variable changes in …".

Khi không có trình duyệt nào phục vụ (CLI, Monitor, hoặc tab đã đóng): sau 12 giây không ai nhận task, run tiếp
tục như trước, không chạy script. Run Results vẫn chấm test sau khi chạy xong như V12 cũ. Mở lại một run đang
chạy (ví dụ sau khi reload) sẽ tự kết nối lại.

**Cookie:** khi bật "without stored cookies" hoặc tắt "save cookies", run dùng `RunCookieJar` riêng (nạp từ jar
đã lưu hoặc rỗng). `Set-Cookie` vẫn được gửi cho các request sau trong run, và chỉ được ghi vào jar lúc kết thúc
nếu "save cookies" bật. Nếu không đổi hai tuỳ chọn này, hành vi giữ như cũ.

## Kiểm thử

`tests/check_runner_advanced.py` dùng app thật (`frontend-dist`) và một echo server có `/login` set cookie trả
token, `/me` trả lại `Authorization` và `Cookie`:

- Panel có đủ 6 tuỳ chọn, đúng mặc định, có tooltip ⓘ.
- **Mặc định:**
  - test của Login `pm.environment.set('token')` → request Me gửi `Bearer T123`;
  - cookie `sid=abc` từ Login được gửi cho Me;
  - `pm.variables` đặt trong pre-request được dùng trong URL;
  - log có đánh dấu pre-request;
  - environment được cập nhật `token=T123`, cookie được lưu.
- **Keep variable values tắt:** biến vẫn nối được trong run, nhưng environment giữ `OLD`.
- **Without stored cookies + không save:** request đầu không mang cookie, cookie của run vẫn được gửi tiếp,
  cookie jar không đổi.
- **Stop run if an error occurs:** gặp host chết thì run `stopped` sau 2 item, có lý do dừng.
- **Persist responses tắt + logs tắt:** database lưu body rỗng, không có log script, Console không ghi request.
  Lựa chọn được nhớ cho lần sau.
