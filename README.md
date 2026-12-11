# Iso Studio

**API Engineering Workspace** và **Iso Draw Studio** gộp thành một sản phẩm: một địa chỉ, một lần đăng nhập, một ngôn ngữ thiết kế. Gọi và kiểm thử API ở module **API**, vẽ hệ thống bằng sơ đồ isometric 3D ở module **Draw**, và nối hai bên lại: một collection API vẽ thành bản đồ hệ thống chỉ bằng một nút bấm, mỗi khối trên bản đồ mở lại đúng request của nó.

![Trang chủ Iso Studio](docs/screenshots/home.png)

## Chạy nhanh

Cần **Node 20+** và **Python 3.10+** (API engine chỉ dùng thư viện chuẩn).

```bash
npm run setup     # cài package của shell, ứng dụng vẽ, Diagram engine, giao diện API
npm run build     # build shell, ứng dụng vẽ (cho /diagram/), Diagram engine, giao diện API
npm start         # → http://localhost:8080
```

Lần đầu: đăng nhập bằng `admin` với mật khẩu API engine tạo ra (in trong terminal và lưu ở `.studio-data/api/admin-initial-password.txt`). Nếu máy đã có PostgreSQL `apiclient` của API Engineering Workspace ở `localhost:5432`, API engine dùng luôn dữ liệu cũ (tài khoản, collection).

Muốn có sẵn dữ liệu mẫu để thử: `npm run seed:demo -- --password '<mật khẩu admin>'` (3 collection gọi API công khai thật, 2 môi trường).

**Docker** (kèm PostgreSQL và Redis): `cp .env.example .env && docker compose up --build` → http://localhost:8080
- Mật khẩu admin lần đầu: `docker compose logs studio | grep password`.
- Mạng công ty có proxy ký lại HTTPS (npm báo lỗi chứng chỉ khi build): đặt `EXTRA_CA_FILE=/đường/dẫn/ca-cong-ty.pem` trong `.env`. Chứng chỉ chỉ được gắn lúc cài gói, không nằm trong image.

| Biến môi trường | Ý nghĩa |
|---|---|
| `PORT` | Cổng của studio (mặc định 8080) |
| `DATABASE_URL`, `REDIS_URL` | PostgreSQL / Redis của Diagram engine (không có: dữ liệu sơ đồ phía server mất khi khởi động lại; sơ đồ vẫn luôn được lưu trong trình duyệt) |
| `API_DATABASE_URL` | PostgreSQL của API engine (mặc định: thử `localhost:5432/apiclient`, rồi SQLite trong `.studio-data/api`) |
| `STUDIO_SSO_SECRET` | Bí mật chung giữa gateway và Diagram engine; để trống thì tự sinh trong `.studio-data/sso-secret` |

## Cấu trúc

```
iso-studio/
├── shell/              Giao diện chung (React + TS + Vite): đăng nhập, Trang chủ, thanh điều hướng,
│                       tìm kiếm toàn studio, cài đặt, "Vẽ một collection"
├── gateway/server.mjs  Một địa chỉ cho cả studio (Node, không dependency): phục vụ shell, proxy hai engine,
│                       đăng nhập một lần
├── design/tokens.css   Design token dùng chung (màu, chữ, bóng đổ khối)
├── apps/
│   ├── api/            API Engineering Workspace (Python + React) — giữ nguyên lịch sử git
│   └── diagram/        Iso Draw Studio (React + Three.js, server Node) — giữ nguyên lịch sử git
├── scripts/            setup · build · start (studio.mjs) · test · seed_demo.py
├── Dockerfile, docker-compose.yml
└── docs/screenshots/
```

Lịch sử commit của hai repo cũ được giữ nguyên (`git log -- apps/api`, `git log -- apps/diagram`).

## Các phần nối với nhau thế nào

```
Trình duyệt ──► gateway :8080
                 ├─ /                 shell (shell/dist)
                 ├─ /app/             trang API workspace ─┐
                 ├─ /api/*, /assets/* … ──────────────────►│ API engine (Python, :8000)
                 ├─ /diagram/         ứng dụng vẽ (apps/diagram/dist-studio)
                 ├─ /diagram/api/*    ───────────────────► Diagram engine (Node, :8787), cả WebSocket
                 └─ /diagram/api/auth/studio   đăng nhập một lần (xem dưới)
```

- **Một lần đăng nhập.** Tài khoản do API engine quản lý. Sau khi đăng nhập, shell gọi `/diagram/api/auth/studio`; gateway kiểm tra phiên của API engine rồi báo cho Diagram engine biết người đó là ai (kèm bí mật chung). Diagram engine liên kết tài khoản một lần (identity `studio`), quyền admin đi theo API engine. Client không tự giả được header này: gateway xoá mọi `X-Studio-*` từ trình duyệt.
- **Hai module chạy trong khung (iframe) cùng origin** và nói chuyện với shell bằng `postMessage`:
  `apps/api/frontend/public/studio-bridge.js` và `apps/diagram/src/state/studio.ts`. Shell lo giao diện sáng/tối, ngôn ngữ, điều hướng, phím tắt toàn studio; mỗi module vẫn giữ nguyên toàn bộ chức năng của nó.
- **Vẽ một collection** (Trang chủ, tìm kiếm, `Ctrl Shift K`): collection API → bản đồ API isometric — client, mỗi host một khối gateway, mỗi tài nguyên một bảng liệt kê các lệnh gọi. Biến `{{…}}` được điền từ môi trường chọn. Khối gắn link `studio:api/request/<id>` / `studio:api/collection/<id>`: bấm "Open link" trên sơ đồ là mở đúng request trong module API.
- **Bản đồ API sống** (`shell/src/maps.ts`). Trang bản đồ có thanh riêng:
  - **Cập nhật**: vẽ lại theo collection hiện tại, ngay trong dự án cũ (một bước hoàn tác).
  - **Chạy tất cả**: gửi mỗi request một lần bằng chính collection runner của module API (cùng auth, biến, script). Bảng và host được tô dần theo kết quả: nhãn trạng thái, thước đo tỉ lệ thành công, `· 200 · 120 ms` cạnh từng lệnh gọi. Xong lượt chạy, mỗi tài nguyên có thêm bảng các trường lấy từ response JSON 2xx của nó.
  - **Mở trong API**: quay về collection.
  - Chiều ngược lại: request thuộc collection đã có bản đồ có nút **Map** cạnh Docs, bấm vào là mở bản đồ và chọn đúng bảng.
  - Vẽ từ OpenAPI: nhập file OpenAPI thành collection (Import) rồi vẽ collection đó.
- **Một tài khoản.** Phiên Draw tạo qua đăng nhập một lần chỉ còn hiệu lực khi phiên API còn: đăng xuất ở API, hoặc tài khoản API bị khoá hay đổi người, thì Draw cũng mất phiên ở request kế tiếp (`gateway/guard.mjs`). Phiên Draw của khách vào thẳng bằng link chia sẻ không bị ảnh hưởng.

### Gateway: bảo mật và hiệu năng

| Biến | Mặc định | Tác dụng |
|---|---|---|
| `TLS_CERT`, `TLS_KEY` | trống | Gateway tự phục vụ HTTPS (file PEM), bật HSTS. Để trống nếu đã có proxy TLS phía trước. |
| `TRUST_PROXY` | `0` | `1`: lấy địa chỉ trình duyệt từ `X-Forwarded-For` của proxy bạn chạy. Mặc định gateway bỏ các header `X-Forwarded-*` do trình duyệt gửi. |
| `LOGIN_RATE_MAX`, `LOGIN_RATE_WINDOW_S` | `10`, `300` | Số lần đăng nhập mỗi địa chỉ trong một khoảng thời gian, cho cả hai module. Đăng nhập đúng thì đếm lại từ đầu. |
| `GATEWAY_ACCESS_LOG` | trống (`-` trong Docker) | Nhật ký truy cập, mỗi request một dòng: file, hoặc `-` để ghi ra log. Không ghi query string. |

Gateway luôn thêm `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`, và CSP chặt cho trang shell (chỉ script của chính nó). File tĩnh và response của engine được nén brotli/gzip: bundle chính của Draw giảm từ khoảng 800 KB xuống khoảng 230 KB.

## Giao diện

Một ngôn ngữ thiết kế cho cả ba phần, lấy từ design system v1.8 của Iso Draw: giấy kem với lưới isometric, nét mực, khối pastel đứng trên giấy bằng bóng đổ "đùn khối" lệch xuống phải; teal cho lựa chọn/focus; **lime chỉ cho một hành động chính mỗi màn hình** (Send, Present, Đăng nhập, Vẽ bản đồ).

- **Shell**: cột điều hướng màu mực bên trái — mỗi module là một khối isometric, module đang dùng đứng trên tấm lime. Trang chủ vẽ cả không gian làm việc thành một "bàn làm việc" isometric: collection (tím) và sơ đồ (xanh mint), chiều cao khối theo số request / số trang, đường nét đứt nối collection với bản đồ vẽ từ nó.
- **API workspace**: hai theme mới **Studio** và **Studio Ink** (`theme-isometric.js` nay chạy hoàn toàn bằng token; theme Isometric cũ giữ nguyên). Trong studio, logo và nút đổi theme của API workspace ẩn đi (shell lo phần đó); sidebar mặc định rộng hơn (320 px) để đọc được tên request.
- **Draw**: giữ nguyên giao diện Iso Draw; trong studio chỉ ẩn khối logo.
- Sáng (**Paper**), tối (**Ink**) hoặc theo hệ thống — đổi một chỗ, cả ba phần đổi theo. Tiếng Anh / Tiếng Việt cho cả shell, module API và module vẽ.
- Điện thoại: cột điều hướng thành thanh dưới; Trang chủ xếp một cột.

| Module API | Bản đồ API sau khi "Chạy tất cả" | Điện thoại |
|---|---|---|
| ![API](docs/screenshots/api.png) | ![Bản đồ API](docs/screenshots/draw-api-map.png) | ![Điện thoại](docs/screenshots/phone-home.png) |

| Phím tắt | |
|---|---|
| `Ctrl Shift K` (`⌘⇧K`) | Tìm mọi thứ: module, thao tác, collection, request, sơ đồ |
| `Ctrl Alt 1 / 2 / 3` | Trang chủ / API / Draw |
| `Ctrl K` | Bảng lệnh của module đang mở (như trước) |

## Phát triển

```bash
npm start                    # chạy cả studio từ bản build
npm run dev:shell            # shell với hot reload ở :5170 (cần studio đang chạy ở :8080)
npm test                     # kiểm tra các mối nối: kiểu TS, bản dịch, SSO, pipeline build của API workspace
```

Mỗi ứng dụng vẫn có bộ lệnh và bộ test đầy đủ của riêng nó (xem `apps/api/README.md`, `apps/diagram/README.md`): `npm test` / `npm run e2e` trong `apps/diagram`, `python tools/run_tests.py` trong `apps/api`.

## Những gì đã sửa trong hai ứng dụng

**apps/api**
- `frontend/build/aewPublicAssets.mjs` được khôi phục: quy tắc `build/` trong `.gitignore` đã chặn luôn file này nên repo cũ không tự build được giao diện. Quy tắc nay là `/build/`.
- Theme **Studio** / **Studio Ink**; mọi màu trong `theme-isometric.js` thành token.
- `aew-i18n-vi.js`: tiếng Việt cho giao diện của module API (dịch phần chữ giao diện trên trang; tên request, URL, mã, response giữ nguyên).
- Độ rộng sidebar: mở trên điện thoại không còn lưu một sidebar bị bóp hẹp cho mọi màn hình khác.
- Build lặp lại cho ra đúng các file cũ (`aew-build.json` không còn ghi thời điểm build).
- `studio-bridge.js`; `window.__AEW.openRequest(id)` mở request theo id (mở luôn collection/thư mục chứa nó). Trên điện thoại (≤ 720 px) thanh trên cùng gọn lại một hàng: tài khoản đã có ở thanh dưới của studio; trợ giúp và cài đặt proxy chỉ hiện trên màn hình rộng.
- `app.py --host … --no-browser` (sau gateway: chỉ nghe 127.0.0.1, không tự mở trình duyệt).

**apps/diagram**
- `POST /api/auth/studio` (chỉ bật khi có `STUDIO_SSO_SECRET`) + test `server/test/studio-sso.test.ts`.
- Build cho đường dẫn con `/diagram/`: `npm run build:studio` (`vite build --mode studio`, đọc `.env.studio`); service worker không đăng ký trong studio (cùng origin với API workspace).
- Khi module Draw không hiển thị (đang ở Trang chủ hay API), vòng vẽ 3D tạm dừng (`SceneRenderer.setPaused`) — không tốn CPU cho thứ không ai nhìn.
- `src/state/studio.ts`: cầu nối với shell, link `studio:`, bộ vẽ bản đồ API từ collection (test: `tests/core/studio-map.test.ts`); bản dịch tiếng Việt trong `src/i18n-vi-studio.ts`.
- Bảng Dữ liệu (Format → Data) trước đây viết cứng tiếng Anh; nay đi qua `t()` và có bản tiếng Việt.
- Thanh bản đồ API (`src/ui/StudioMapBar.tsx`); `collectionPage`, `paintResults` trong `src/state/studio.ts`.
- Bỏ script `prepare` (`git config core.hooksPath .githooks`): monorepo có một gốc git, hook tự push của repo cũ không còn chạy. CI cũ trong `apps/*/.github` cũng không còn chạy; CI của monorepo ở `.github/workflows/ci.yml`.
