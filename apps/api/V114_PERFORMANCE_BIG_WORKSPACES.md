# V114 — Tối ưu tốc độ cho workspace lớn

Đo bằng một workspace lớn: 300 collection, 6.300 request, khoảng 3,7 MB dữ liệu. Cùng một bộ đo chạy trên V113 và V114, cùng một máy. Script đo: `bench114.py` (server) và `uibench114.py` (trình duyệt).

## Kết quả

### Server

| Thao tác | V113 | V114 |
|---|---|---|
| Đọc workspace (`GET /api/workspace`) | ~96 ms | ~3–12 ms |
| Đọc lại ngay sau khi lưu (sau 0,2 s) | ~215 ms | ~6 ms |
| Lưu sau khi sửa 1 request (gửi cả workspace) | ~610 ms | ~140 ms |
| Lưu chỉ phần thay đổi (colDelta, mới) | — | ~115 ms |
| Cửa sổ khác hỏi "có gì thay đổi?" (`/changes`) | ~344 ms | ~2 ms |

### Trình duyệt

Có hai trường hợp: chỉ 3 collection đang mở, và cả 300 collection đều mở.

| Thao tác | V113 (3 mở / 300 mở) | V114 (3 mở / 300 mở) |
|---|---|---|
| Gõ 1 ký tự vào ô tìm collection | 184 / 250 ms | 34 / 62 ms |
| Mở / đóng 1 collection | 241 / 380 ms | 71 / 69 ms |
| Mở 1 request từ cây | 211 / 350 ms | 77 / 92 ms |
| Gõ 1 ký tự vào ô URL | 42 / 65 ms | 28 / 20 ms |
| Số phần tử trên trang | 27.859 | 2.911 / 4.255 |
| Dữ liệu gửi lên khi Ctrl+S sau 1 lần sửa | 2.934 KB | 28 KB |

Các số ở bảng trình duyệt tính từ lúc thao tác đến khi khung hình kế tiếp được vẽ, nên đã gồm khoảng 16 ms chờ khung hình.

## Đã làm gì

### Server

1. **Workspace dựng sẵn được giữ trong RAM.** Bản này được dùng cho đến khi có bất kỳ thứ gì cấu thành nó thay đổi, gồm:
   - Collection, folder, request, metadata, response, environment, UI.
   - Kho bí mật (vault).
   - Revision.

   JSON trả về cũng được giữ sẵn. Cache chỉ giữ cho 6 người dùng gần nhất. Lần đọc nào mà vault lỗi thì kết quả không được giữ, để không lưu một workspace thiếu token.
2. **Dựng sẵn workspace trong nền sau mỗi lần lưu.** Nhờ vậy cửa sổ vừa lưu, và mọi cửa sổ khác được đánh thức, đọc ngay mà không phải chờ dựng lại.
3. **Lưu chỉ ghi những dòng thật sự khác.** Trước đây, mỗi lần lưu ghi lại toàn bộ 6.300 request, kể cả khi chỉ đổi một chữ. Việc này áp dụng cho:
   - Request, folder và collection.
   - Script, metadata và request settings.
   - Environment và UI.

   Các lệnh "xoá những gì đã mất" chỉ chạy khi thật sự có thứ bị xoá. Dữ liệu trong database sau khi lưu vẫn giống hệt như trước.
4. **Không đọc lại database để so sánh.** Lần lưu sau dùng lại các dòng mà lần lưu trước đã ghi, với điều kiện từ đó đến nay không ai ghi gì vào các bảng đó. Nếu đã có ghi, server đọc lại từ database như bình thường.
5. **Request không đổi thì dùng lại kết quả lần trước.** Bước tách token, mật khẩu vào vault dùng lại kết quả cũ và không làm việc với vault nữa. Kết quả cũ bị bỏ ngay khi có thứ khác ghi vào vault.
6. **Trả lời "có gì thay đổi?" bằng dấu vân tay.** Server so dấu vân tay của từng collection, tính một lần cho mỗi revision. Nó không phải giải nén và so lại cả workspace mỗi lần được hỏi.

### Trình duyệt

1. **Cây collection được dựng thành một chuỗi HTML rồi gắn vào trang một lần.** Trước đây mỗi dòng là một phần tử jQuery riêng.
2. **Collection đang đóng không còn bị dựng sẵn các dòng con.** Trước đây chúng vẫn được dựng, chỉ là bị ẩn đi.
3. **Cây lớn chỉ dựng phần đang nhìn thấy.** Khi cây có hơn 400 dòng hiển thị, chỉ phần gần vùng nhìn thấy được dựng. Các collection phía dưới là khối trống đúng chiều cao, và được điền khi cuộn tới.
   - Thanh cuộn vẫn đúng.
   - Tìm kiếm vẫn tìm khắp cây.
   - Đổi tên, "Go to request", mở request từ menu và hiện vị trí trong cây vẫn chạy với các dòng chưa dựng.
   - Workspace nhỏ được dựng đầy đủ như trước.
4. **Ô URL không còn ép trình duyệt tính lại bố cục cả trang.** Trước đây việc này xảy ra mỗi lần render. Nút History của response cũng chỉ đọc style một lần cho mỗi theme.
5. **Mở / đóng collection chỉ lưu UI.** Trạng thái mở / đóng của collection là trạng thái xem, nên không còn bị tính là thay đổi dữ liệu.
6. **Lưu chỉ gửi những collection đã thay đổi (colDelta).** Server lấy các collection còn lại từ bản nó đang giữ, rồi lưu như một lần lưu đầy đủ.
   - Revision cũ thì trả 409 như mọi lần lưu.
   - Collection lạ hoặc thiếu revision thì server trả `needFull`, và trang tự gửi lại đầy đủ.
   - Khi đóng trang, lần lưu cuối vẫn gửi đầy đủ.
7. **Sau F5, trang biết chính xác server đang giữ gì.** Vì vậy lần lưu đầu tiên không phải gửi lại toàn bộ workspace.

## Giới hạn

- Server vẫn duyệt toàn bộ request ở mỗi lần lưu: khoảng 115–140 ms cho 6.300 request. Việc này chạy nền, người dùng không phải chờ. Muốn giảm thêm phải viết lại đường lưu để chỉ xử lý collection đã đổi. Việc đó rủi ro hơn nên chưa làm.
- Workspace nhỏ (vài trăm request) gần như không thấy khác biệt, vì vốn đã nhanh.

## Kiểm tra

- Test mới `tests/check_v114_perf.py`: 26/26. Test này kiểm tra:
  - Cache workspace bị bỏ đúng lúc.
  - Lưu chỉ ghi dòng đã đổi nhưng vẫn xoá đúng những gì đã bị xoá.
  - colDelta, needFull và 409.
  - Request được patch giữa chừng không bị lần lưu colDelta ghi đè.
  - Cây lớn: dựng dần, tìm kiếm, cuộn tới cuối.
  - Mở / đóng collection chỉ lưu UI.
  - Ctrl+S chỉ gửi collection đã đổi, và dữ liệu còn nguyên sau F5.
- V112 workspace sync 30/30, V113 48/48, cùng toàn bộ bộ test (`tools/run_checks.py`).
