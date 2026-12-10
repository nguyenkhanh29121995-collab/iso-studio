# Engineering Center — form controls giống hệt phần còn lại của app

## Vấn đề
- Engineering Center có hệ field riêng (V90): field cao 40px, token màu/viền/bóng riêng, một khối CSS riêng
  cho Chibi → khác ô nhập bên ngoài (`.field`, `select.sel`, dropdown `.cselect`).
- Rule `.engineering-overlay input{…width:100%;min-height:36px;padding…}` áp cả vào **checkbox**
  → checkbox thành thanh cao 36px, rộng cả hàng.
- Dropdown của Engineering (`EngSelect`) là component riêng (`.eng-select-*`), không nhận style theme của
  dropdown bên ngoài. Protocol Studio còn dùng `<select>` gốc.
- Chibi Studio: ô nhập trong Engineering bị nền xám gradient + bóng đổ trong (lớp tối), bên ngoài thì trắng.

## Sửa
- `workspace.css`: bỏ hệ field V90 và khối Chibi riêng; ô nhập/textarea dùng đúng thông số `.field`,
  `<select>` dùng đúng `select.sel`, checkbox/radio không còn bị rule input chung đụng tới.
- `engineering/controls.tsx` → `CSelect`: dropdown dùng **đúng markup của app** (`.cselect`, `.cselect-btn`,
  `.cselect-menu`, `.cselect-opt`, dấu ✓, mũi tên), có phím ↑/↓/Esc, tự lật lên khi sát đáy màn hình,
  z-index trên overlay. `EngSelect` và các dropdown của Protocol Studio dùng nó.
- `theme-chibi.js`: các rule field của Chibi Studio (nền trắng, viền, halo hồng khi focus) giờ gồm cả ô nhập
  trong Engineering. `theme-orbit.js` / `theme-chibi.js`: chiều cao 36px của field áp cả trong Engineering.

## Test
`tests/check_eng_form_parity.py` (Playwright): so **computed style** của ô nhập, textarea, select, dropdown,
checkbox (bật/tắt) trong Engineering với ô tương ứng bên ngoài — nền, gradient, viền, bo góc, font, màu chữ,
bóng, chiều cao — trên **18 theme**: 0 khác biệt. Test tương phản theme 0 lỗi; unit test 25/25.
Cần `npm run build` (có file TSX mới).
