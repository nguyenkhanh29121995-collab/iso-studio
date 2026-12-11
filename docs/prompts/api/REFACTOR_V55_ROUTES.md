# V55 — Bước 3 (tiếp): tách bảng route của HTTP server ra khỏi `app/_legacy.py`

## Kết quả
| | Trước | Sau |
|---|---|---|
| `app/_legacy.py` | 12.700 dòng | **10.620 dòng** |
| `Handler._do_GET_inner` | 872 dòng | **199 dòng** |
| `Handler._do_POST_inner` | 1.647 dòng | **244 dòng** |
| Route chuyển ra module | — | **133 / 134 nhánh**, trong 13 module `app/server/routes/` |

**Các module** (nhóm theo miền chức năng, không theo từng URL):
- `accounts`: login / logout / đổi mật khẩu / me / admin
- `licensing`: license / product / features
- `system`: storage / backup / recovery / maintenance / diagnostics / observability / performance / ping /
  console / db / data
- `send`: send / cancel / response
- `runs`
- `workspace`: workspace / variables / collections / import / export / OpenAPI / schemas / versions / docs
- `history`, `search`
- `monitoring`: monitors / mocks / metrics / notifications
- `flows`, `knowledge`, `ai`, `misc`

## Cách tách: bằng công cụ, không sửa tay (`tools/split_routes.py`)
Công cụ đọc `_legacy.py` bằng `ast` và chỉ chuyển nhánh `if route …:` khi **chắc chắn không đổi hành vi**:
- **Khớp route thì luôn kết thúc:** mọi đường đi trong nhánh đều `return` / `raise`. Nhánh không khớp thì đi tiếp
  sang nhánh sau, đúng như hàm mới trả về `NOT_HANDLED`.
- **Biến cục bộ:** nhánh chỉ được đọc các biến khai báo ở đầu hàm (`route`, `qs`…); những biến này thành tham số.
- **Giữ thứ tự:** các nhánh liền nhau cùng nhóm gộp thành một hàm, nên thứ tự kiểm tra route **giữ nguyên**.
- **Giữ nguyên code:** chỉ bỏ thụt đầu dòng, kể cả comment.
- **Biến toàn cục:** hàm được gắn vào namespace của `_legacy`
  (`app/server/routes/__init__.py: bind(globals())`), nên `store`, `APP_PATHS`, `current_user_id`… vẫn được tra
  **tại thời điểm chạy**, như cũ. Import tương đối (`from .services…`) cũng giữ nguyên ý nghĩa.

Tại chỗ cũ trong `Handler` chỉ còn:
```python
_r = _routes.licensing.get_2(self, route)
if _r is not _routes.NOT_HANDLED:
    return _r
```
Chạy lại công cụ thì không làm gì (`--check` báo 0 nhánh). Nhánh còn lại chưa chuyển vì không thoả các điều kiện
trên.

## Bước tiếp theo cho từng module
Mỗi module đang dùng chung namespace của `_legacy`. Khi chuyển các service nó cần (store, AI, monitor…) ra module
riêng, module route chỉ cần import trực tiếp các service đó và bỏ khỏi `bind()`. Có thể làm lần lượt từng module mà
không ảnh hưởng phần còn lại.

## Kiểm thử
- **Chạy toàn bộ 99 test** trên hai bản: bản trước khi tách (giữ nguyên `_legacy.py` cũ) và bản sau khi tách.
  - Cả hai đều có **cùng 16 test fail**: 5 test build / pipeline đang chờ build từ source (V52), và một số test giao
    diện về thời gian / hiệu ứng.
  - 5 test fail thêm khi chạy song song 4 luồng đều **pass khi chạy riêng** (`eng1_protocol_http`,
    `runner_console`, `v37_browser`, `v51_ui_polish`, `v63_left_sidebar_drag`). Đó là do chạy song song làm máy
    chậm, không phải lỗi.
- **Test kiểm tra wiring bằng cách đọc code:** 10 test như P0–P7, P5, P6, P7, V42, V51 vault, Windows vault… nay
  đọc `_legacy.py` **cộng với** `app/server/routes/*.py` (`tests/_source.py`). Tất cả pass.
