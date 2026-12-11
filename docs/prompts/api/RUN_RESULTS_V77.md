# V77 — Kết quả "Run collection" bị lặp: lặp giao diện, KHÔNG lặp API

## Kết luận
- **API chỉ được gọi đúng một lần cho mỗi request mỗi iteration.** Server lưu đúng `iterations × requests` kết quả, và
  `/api/run/<id>?from=N` trả đúng phần từ vị trí N trở đi.
- **Lặp nằm ở danh sách kết quả hiển thị.** Trong ảnh của bạn, các dòng lặp ở ITERATION 25 có **cùng** thời gian
  (1629 ms) và **cùng** kích thước (469 B): đó là một kết quả được vẽ nhiều lần. Nếu API bị gọi lại thật, thời gian
  mỗi lần sẽ khác nhau.

## Nguyên nhân
- Tab kết quả hỏi server tiến độ **mỗi 500 ms** (`setInterval`), bắt đầu từ `rvSeen` (số kết quả đã có).
- Khi server bận (đang chạy request 1,6–2,2 s như ảnh), một lần hỏi có thể mất hơn 500 ms. Lần hỏi tiếp theo lại xuất
  phát từ **cùng** `rvSeen` (chưa kịp tăng), nên **cả hai** câu trả lời đều được nối vào danh sách → lặp.
- `rvSeen` lại được đặt bằng độ dài danh sách (đã bị lặp), nên lần hỏi sau **bỏ qua** một số kết quả thật. Danh sách
  vừa **lặp** vừa có thể **thiếu**.
- Khi mở lại lần chạy đó từ History, danh sách được tải một lần từ server nên **không** lặp. Bạn có thể dùng cách này
  để tự kiểm chứng.

## Sửa (`workspaceRuntime.js` + bundle đang chạy → `index-v85.js`)
- **Mỗi lúc chỉ một lần hỏi:** lần hỏi trước chưa xong thì bỏ qua nhịp đó.
- **Bỏ câu trả lời cũ:** câu trả lời cho một vị trí không còn đúng thì bị bỏ.
- **Không nhận trùng:** kết quả trùng `iteration:seq` không được thêm lần nữa.
- **Tính vị trí theo server:** `rvSeen` = vị trí đã hỏi + số kết quả server trả về, không theo độ dài danh sách.

## Kiểm thử (`tests/check_run_results_no_duplicates.py`, mới)
- Run 12 iteration × 2 request tới một server thật (mỗi request ~150 ms). Mỗi lần hỏi tiến độ bị làm chậm 1,3 s (dài
  hơn chu kỳ 500 ms), giống lúc server bận.
- **Bản mới:** server nhận **24** lần gọi; danh sách có **24** kết quả, **24** khác nhau.
- **Bản cũ, cùng test:** server vẫn nhận 24 lần gọi, nhưng danh sách có **37** dòng, chỉ **16** dòng khác nhau, tức
  vừa lặp vừa thiếu 8 kết quả.
- Các test runner / console / collection khác vẫn pass.
