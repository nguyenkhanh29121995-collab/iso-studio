# Request chậm không còn làm treo giao diện

## Vấn đề (đã đo được)
Trình duyệt chỉ mở ~6 kết nối HTTP/1.1 cùng lúc tới `localhost:8080`. Ba chỗ giữ kết nối suốt thời gian chờ API:
Flow (`POST /api/send` đồng bộ), `pm.sendRequest` trong script (cả worker sandbox), và Protocol Studio (một
long-poll 20 s cho mỗi kết nối WebSocket/SSE). Đo trên Chromium thật: với 8 request tới API mất 12 s, một lệnh
`/api/ping` của UI phải chờ **10,7 s**; với 6 kết nối WebSocket theo cách cũ: **9,2 s**.

## Sửa
1. **`sendJob()`** trong runtime: dùng cùng job API với nút Send — `POST /api/send/start` trả về ngay, rồi poll
   ngắn `GET /api/send/job/<id>` (150 ms giãn dần tới 1 s); mỗi lần poll trả kết nối lại ngay. Áp dụng cho
   **bước request trong Flow**, **`pm.sendRequest`** (đường fallback + worker sandbox qua `__AEW.sendJob`), và shim
   cũ `window.__aewPmSendRequest` (trước dùng XHR **đồng bộ**, làm đơ cả trang).
2. **Protocol Studio**: một yêu cầu chung `POST /api/proto/poll` chờ **mọi** kết nối cùng lúc (cursor riêng cho từng
   session), tối đa 10 s; mở thêm kết nối thì khởi động lại yêu cầu đó ngay. Phiên đã đóng tự rời khỏi poll.
   `GET /api/proto/events` vẫn giữ để tương thích, chờ tối đa 10 s (trước 25 s).
3. **Test** `tests/check_no_ui_stall.py` (app server thật + Chromium thật): 8 request chậm qua job API → ping
   **4–6 ms**, cả 8 vẫn trả kết quả; 6 WebSocket với poll chung → ping **4–5 ms**. Có 2 phép **đối chứng** chạy theo
   cách cũ để chứng minh test thấy được tình trạng treo (10,7 s và 9,2 s).

Cần `npm run build`.
