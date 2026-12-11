# V105 — Thanh bên nhảy lên đầu + biến collection/global trong body

## 1. Bấm request ở thanh bên → thanh bên nhảy lên đầu
- Nguyên nhân: mỗi lần render (mở request là render) thanh bên được dựng lại từ đầu, vị trí cuộn của
  `.collection-tree-scroll` về 0.
- Sửa: `renderSidebar()` ghi lại vị trí cuộn trước khi dựng lại và đặt lại sau đó (khi vẫn ở cùng mục).

## 2. Biến collection / global trong body
- **Bấm Send ngay sau khi mở request / mở trang** bị chặn "Unresolved variables": biến collection/global được
  tải bất đồng bộ. Giờ Send chờ chúng tải xong (tối đa 4 giây) rồi mới kiểm tra và thay biến.
- **Request chưa lưu vào collection** không thấy cả biến **global**. Giờ thấy (như Postman); biến collection thì
  vẫn chỉ áp cho request thuộc collection đó.
- **Body XML / SOAP / HTML / text** không tô `{{biến}}` → không biết biến có giá trị hay không. Giờ tô như JSON:
  xanh = có giá trị (environment, collection, global, `{{$guid}}`…), đỏ = chưa định nghĩa.
- Danh sách `{{` gắn nhãn đúng nguồn: **collection** hoặc **global** (trước đây global cũng ghi "collection").
- Lưu Globals xong thì bộ nhớ đệm biến được làm mới ngay (trước đây có thể dùng giá trị cũ tới 60 giây).
- Khi biến global tải xong, chỉ vẽ lại nếu chúng thực sự thay đổi và đang ở tab request (không làm mất ô đang gõ
  trong Flow).

Test: `tests/check_sidebar_vars_v105.py`.
