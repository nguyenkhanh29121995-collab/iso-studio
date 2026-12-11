# V98 — Biến động (dynamic variables) giống Postman: {{$guid}}, {{$timestamp}}, {{$randomEmail}}…

## Trước
- Chỉ có 5 biến: `$guid`, `$randomUUID`, `$timestamp`, `$isoTimestamp`, `$randomInt` (mà `$randomInt` lại cho
  0–1.000.000, Postman là 0–1000).
- Thanh URL tô **đỏ** `{{$guid}}` như biến chưa khai báo.
- Gõ `{{$` không có gợi ý.
- Script không có `pm.variables.replaceIn`.
- **Collection Runner / monitor (chạy trên server)** không hiểu biến `$` nào: gửi nguyên chữ `{{$guid}}`.

## Giờ
- **99 biến động của Postman.** Danh sách đầy đủ trong `frontend/public/dynamic-vars.js`, gồm:
  - chung: `$guid`, `$timestamp`, `$isoTimestamp`, `$randomUUID`;
  - chữ / số / màu: `$randomAlphaNumeric`, `$randomBoolean`, `$randomInt` (0–1000), `$randomColor`, `$randomHexColor`…;
  - internet: `$randomIP`, `$randomIPV6`, `$randomMACAddress`, `$randomPassword`, `$randomUserAgent`, `$randomSemver`…;
  - tên, nghề nghiệp: `$randomFirstName`, `$randomFullName`, `$randomJobTitle`…;
  - điện thoại, địa chỉ: `$randomPhoneNumber`, `$randomCity`, `$randomStreetAddress`, `$randomCountryCode`,
    `$randomLatitude`…;
  - tài chính: `$randomBankAccount`, `$randomBankAccountIban`, `$randomCurrencyCode`, `$randomPrice`…;
  - doanh nghiệp, domain, email: `$randomCompanyName`, `$randomEmail`, `$randomExampleEmail`, `$randomUserName`,
    `$randomUrl`…;
  - file, sản phẩm: `$randomFileName`, `$randomMimeType`, `$randomProductName`…;
  - lorem, ngày tháng: `$randomLoremSentence`, `$randomLoremParagraph`, `$randomDateFuture`, `$randomDatePast`,
    `$randomWeekday`…;
  - database: `$randomDatabaseColumn`, `$randomDatabaseEngine`…
- **Không cần khai báo**, không nằm trong tab Variables nào. **Mỗi lần dùng là một giá trị mới**, kể cả hai lần
  `{{$guid}}` trong cùng một request.
- **Dùng được ở:** URL, params, headers, auth, body, `pm.sendRequest`, Collection Runner, monitor và lịch chạy (server
  có cùng danh sách: `app/services/dynamic_vars.py`).
- Nếu bạn tự khai báo một biến trùng tên (vd. `$guid` trong environment) thì **giá trị của bạn được dùng**.
- **Thanh URL:** tô như biến hợp lệ. Dòng xem trước URL ghi chú "Dynamic variable — a new value every time the request
  is sent".
- **Gõ `{{$`** trong ô URL / params / headers… sẽ hiện danh sách kèm mô tả; Enter để chèn.
- **Script:**
  - `pm.variables.replaceIn("{{$guid}}")` resolve cả biến thường lẫn biến động (gợi ý khi gõ `pm.`);
  - `pm.variables.get("$guid")` vẫn là `undefined`, đúng như Postman.

## Kiểm thử (`tests/check_dynamic_vars.py`, mới, runtime hiện tại qua dev harness)
- Danh sách JS và Python giống hệt nhau (99 biến), mọi generator chạy được.
- Gửi 2 lần một request có `{{$guid}}` / `{{$timestamp}}` / `{{$randomInt}}` (URL), `{{$randomUUID}}` (header),
  `{{$randomEmail}}` / `{{$isoTimestamp}}` (body):
  - server nhận UUID v4 hợp lệ, **khác nhau giữa 2 lần**;
  - timestamp 10 chữ số, số 0–1000;
  - không còn `{{`.
- URL bar tô hợp lệ. Gõ `{{$gu` thấy `{{$guid}}`, Enter chèn đúng.
- Script:
  - `replaceIn("{{$guid}}|{{$guid}}")` ra 2 UUID khác nhau;
  - `replaceIn("{{base}}/{{$randomInt}}")` kết hợp được với biến thường;
  - `get("$guid")` là `undefined`.
- Runner phía server (`materialize`) resolve đủ URL / header / body.
- Các test script, runner, header, flow, history vẫn pass.

**Áp dụng:** cần build lại (`py tools\build_and_report.py`) và khởi động lại `py app.py`.

## V99 — gợi ý biến trong ô Body (raw)

- Ô Body (raw) là editor dạng contenteditable (từng dòng `.cl`), không phải textarea, nên trước đây gõ `{{` không hiện gợi ý.
- Giờ gõ `{{` trong body → danh sách biến của environment đang chọn; gõ `{{$` → danh sách biến động (`{{$guid}}`, `{{$timestamp}}`…). Danh sách hiện ngay dưới con trỏ.
- ↑/↓ để chọn, Enter/Tab hoặc click để chèn, Esc để đóng. Nếu editor đã tự đóng `}}` thì không chèn thêm, con trỏ nhảy qua `}}`.
- Chèn xong ghi thẳng vào request (đánh dấu tab đã sửa, Ctrl+Z hoàn tác được).
- Tô màu trong body: `{{$guid}}` và các biến động được tô như biến hợp lệ (`j-var`), biến chưa khai báo vẫn đỏ (`j-var-bad`). Trước đây `{{$…}}` không được nhận là biến.
- Rê chuột lên `{{$guid}}` ở thanh URL hiện mô tả biến động thay vì "unresolved".
- Code: `frontend/src/runtime/workspaceRuntime.js` (`bodyVarContext`, `bodyCaretPoint`, `acceptBodySuggest`, `varKnown`, `VAR_RE` có `$`).
- Test: `tests/check_body_var_suggest.py`.

## V99b — pre-request `pm.variables.replaceIn` + biến do script tạo

- Lỗi `Pre-request script: pm.variables.replaceIn is not a function`: đường chạy script dự phòng trong trang (khi không có worker sandbox, hoặc trình duyệt còn giữ `script-sandbox.js` cũ) chưa có `replaceIn`. Giờ `pm.variables`, `pm.environment`, `pm.collectionVariables`, `pm.globals` đều có `replaceIn` ở mọi đường chạy, và đường dự phòng của pre-request đã có `pm.collectionVariables`.
- Lỗi "Unresolved variables: id": Send kiểm tra biến chưa khai báo TRƯỚC khi chạy pre-request script, nên `{{id}}` do script tạo bị chặn. Giờ kiểm tra sau khi script chạy (giống Postman); URL trống vẫn bị chặn ngay.
- Test: `tests/check_prerequest_replacein.py` (đúng script người dùng, qua sandbox và đường dự phòng; mỗi lần Send một UUID mới).
