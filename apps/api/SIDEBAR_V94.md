# V94 — Sidebar: căn lề đều như Postman trên mọi theme

## Đo (20 theme, collection có GET / POST / PUT / DELETE / PATCH / OPTIONS và 1 folder lồng)
- **Orbit, Chibi:** mọi cấp đều thụt lề như nhau (`.children>.node{padding-left:10px!important}`), nên request
  trong folder **không** thụt vào so với folder.
- **Chibi:**
  - chip method dài ngắn khác nhau (GET hẹp, DELETE / OPTIONS rộng) nên mép chip không thẳng;
  - tên folder bị tô thành chip (luật CSS dành cho số đếm áp nhầm vào tên).
- **Mọi theme:** tên folder lệch ~4 px so với tên request cùng cấp; "OPTIONS" dài hơn cột method nên dính vào tên.

## Sửa
- Mỗi dòng mang cấp của nó (`--d`, trong `workspaceRuntime.js` và bundle đang chạy → `index-v87.js`).
- Orbit / Chibi thụt `10px + cấp × 16px`.
- **Cột method một độ rộng như Postman:**
  - DELETE → **DEL**, OPTIONS → **OPT** (chỉ trong cây collection và history bên trái; di chuột vào thấy tên đầy
    đủ);
  - Chibi: mọi chip cùng rộng 46 px.
- Mũi tên folder nằm đúng cột method, nên tên folder thẳng hàng với tên request cùng cấp.
- Chibi: tên folder không còn là chip.

## Kiểm thử (`tests/check_sidebar_alignment.py`, mới, 20 theme)
- Mỗi cấp: tên request bắt đầu cùng một x, các nhãn method cùng độ rộng.
- Con trong folder thụt đúng 16 px.
- Tên folder lệch ≤ 4 px so với tên request.
- Có DEL / OPT kèm tooltip.
- Bản V93 fail.
