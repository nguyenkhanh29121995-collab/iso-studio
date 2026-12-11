# Iso Studio

**API Engineering Workspace** và **Iso Draw Studio** gộp thành một sản phẩm: một địa chỉ, một lần đăng nhập, một ngôn ngữ thiết kế. Gọi và kiểm thử API ở module **API**, vẽ hệ thống bằng sơ đồ isometric 3D ở module **Draw**, và nối hai bên lại: một collection API vẽ thành bản đồ hệ thống chỉ bằng một nút bấm, mỗi khối trên bản đồ mở lại đúng request của nó.

![Trang chủ Iso Studio](docs/screenshots/home.png)

## Chạy từ đầu

### 1. Cần cài sẵn

| Phần mềm | Phiên bản | Kiểm tra |
|---|---|---|
| Node.js | 20 trở lên (khuyên dùng 22) | `node -v` |
| Python | 3.10 trở lên | Windows: `py --version` · Mac/Linux: `python3 --version` |
| Git | bất kỳ | `git --version` |

Chỉ cần thêm một thứ nếu muốn module API lưu vào PostgreSQL: `pip install "psycopg[binary]"`. Không có thì nó tự dùng SQLite.

### 2. Lấy mã nguồn

Giải nén `iso-studio.zip` (đã kèm lịch sử git), hoặc clone repo nếu đã đưa lên GitHub. Sau đó mở terminal trong thư mục `iso-studio`.

### 3. Cài và build (chỉ làm lần đầu, và sau mỗi lần cập nhật mã)

```bash
npm run setup     # cài package cho shell, app vẽ, Diagram engine, giao diện API (khoảng 1–3 phút)
npm run build     # build cả bốn phần (khoảng 1 phút)
```

### 4. Chạy

```bash
npm start         # mở http://localhost:8080
```

Một lệnh này chạy cả ba phần: gateway (:8080), API engine (Python, :8000) và Diagram engine (Node, :8787). Tắt bằng `Ctrl+C`.

### 5. Tài khoản admin

**Cách 1 — đặt sẵn trong `.env` (khuyên dùng).** Tạo file `.env` cạnh `package.json` (chép từ `.env.example`):

```bash
cp .env.example .env      # Windows: copy .env.example .env
```

rồi điền:

```ini
STUDIO_ADMIN_USERNAME=admin
STUDIO_ADMIN_PASSWORD=mat-khau-cua-ban    # ít nhất 8 ký tự
STUDIO_ADMIN_NAME=Tên hiển thị            # tuỳ chọn
```

- `npm start` và `docker compose` đều đọc file này.
- Mỗi lần khởi động, tài khoản được tạo nếu chưa có. Nếu đã có, nó được đặt lại đúng mật khẩu, quyền admin và tên trong `.env`. Vì vậy muốn đổi mật khẩu admin thì sửa `.env` rồi khởi động lại. Mật khẩu đổi trong giao diện sẽ bị `.env` ghi đè ở lần khởi động sau.
- Biến môi trường thật của máy được ưu tiên hơn `.env`.
- `.env` đã nằm trong `.gitignore`, không bị đưa lên git.

**Cách 2 — để trống `STUDIO_ADMIN_PASSWORD`.** Lần chạy đầu, API engine tự tạo mật khẩu ngẫu nhiên:

- Tài khoản: `admin`.
- Mật khẩu: API engine tự tạo, in ra terminal (dòng `password: …`) và lưu ở `.studio-data/api/admin-initial-password.txt`. Trang đăng nhập cũng chỉ chỗ lấy mật khẩu.
- Nếu máy đã chạy API Engineering Workspace với PostgreSQL `apiclient` ở `localhost:5432`, module API dùng luôn tài khoản và collection cũ, nên mật khẩu là mật khẩu cũ của bạn.
- Gateway chuyển tài khoản này (và mọi tài khoản cũ của API engine) sang tài khoản studio ở lần khởi động đầu, giữ nguyên mật khẩu. Từ đó đổi mật khẩu ở menu tài khoản của studio.

### 6. Dữ liệu mẫu (tuỳ chọn)

Dùng đúng tên đăng nhập và mật khẩu admin của bạn (thêm `--user TEN` nếu không phải `admin`).

Thêm 3 collection gọi API công khai thật và 2 môi trường:

```bash
# Mac/Linux
npm run seed:demo -- --password 'MẬT_KHẨU_ADMIN'
# Windows (cmd/PowerShell): dùng ngoặc kép
npm run seed:demo -- --password "MẬT_KHẨU_ADMIN"
```

### Giữ dữ liệu cũ

**Một database cho cả studio.** Đặt một biến trong `.env`, dùng được cho cả `npm start` lẫn Docker:

```ini
STUDIO_DATABASE_URL=postgresql://postgres:MAT_KHAU@host.docker.internal:5432/iso-studio
```

- Mỗi module có schema riêng trong database đó: `isodraw` (Draw) và `apiclient` (API). Studio tự tạo schema nếu chưa có. Hai module đều có bảng `users` nên không bao giờ dùng chung schema.
- Với `npm start`, `host.docker.internal` được hiểu là `localhost`, nên cùng một dòng dùng được ở cả hai cách chạy.
- Nếu dữ liệu cũ của một module nằm ở schema khác trong database đó (ví dụ dữ liệu API cũ ở `public`), studio dừng và chỉ đúng dòng cần thêm, chẳng hạn `STUDIO_API_SCHEMA=public`. Nó không mở một workspace trống.
- Giá trị có dấu cách hoặc `#` phải đặt trong ngoặc: `STUDIO_ADMIN_NAME='Nguyễn Văn A'`.
- **Làm lại từ đầu:** `STUDIO_RESET_DATABASE=<một từ bất kỳ>`. Ở lần khởi động kế tiếp, studio **xoá mọi schema** của database đó (mọi bảng, mọi dòng của cả hai module, cả `public`) trong một transaction, rồi hai engine tạo lại toàn bộ bảng. Admin được tạo lại từ `STUDIO_ADMIN_*`. Mỗi từ chỉ chạy một lần (ghi trong schema `studio`), nên các lần khởi động sau giữ dữ liệu; muốn làm lại lần nữa thì đổi từ. `always` xoá ở mọi lần khởi động (chỉ nên dùng khi thử nghiệm). Chỉ áp dụng cho `STUDIO_DATABASE_URL`.

Cách cũ, mỗi module một database riêng, vẫn dùng được (biến riêng thắng `STUDIO_DATABASE_URL` cho module đó):

| Bạn đang có | Thêm vào `.env` |
|---|---|
| PostgreSQL `apiclient` (ví dụ container `apiclient-postgres`, cổng 5432), chạy bằng `npm start` | `API_DATABASE_URL=postgresql://postgres:MAT_KHAU@localhost:5432/apiclient` |
| Như trên, nhưng chạy studio bằng Docker | `API_DATABASE_URL=postgresql://postgres:MAT_KHAU@host.docker.internal:5432/apiclient` |
| PostgreSQL của Iso Draw | `DATABASE_URL=…` (npm start) hoặc `ISODRAW_DATABASE_URL=…` (Docker, dùng `host.docker.internal`) |

- Khi đã đặt database mà không kết nối được, studio dừng và báo lỗi, không lặng lẽ mở một workspace trống.
- Docker: dữ liệu nằm trong volume `iso-studio_pgdata` và `iso-studio_studiodata`, tên cố định dù thư mục tên gì. `docker compose down` giữ dữ liệu; `docker compose down -v` **xoá** dữ liệu.
- Đừng đổi `POSTGRES_PASSWORD` sau lần chạy Docker đầu tiên.
- Sơ đồ lưu trong trình duyệt gắn với địa chỉ: sơ đồ đã vẽ ở bản Iso Draw cũ (ví dụ `localhost:5173`) không hiện ở `localhost:8080`. Hãy Export ở bản cũ rồi Import vào studio.

### 7. Khi cập nhật mã mới

```bash
git pull
npm run setup && npm run build
npm start
```

### Chạy bằng Docker (kèm PostgreSQL và Redis)

```bash
cp .env.example .env          # Windows: copy .env.example .env — rồi điền POSTGRES_PASSWORD, STUDIO_ADMIN_PASSWORD
docker compose up -d          # lần đầu tự build image; mở http://localhost:8080
docker compose logs studio | grep password     # chỉ khi không đặt STUDIO_ADMIN_PASSWORD (Windows: findstr password)
```

- Để trống `STUDIO_DATABASE_URL`: studio dùng PostgreSQL riêng của Docker (service `db`), cả hai module trong một database `iso-studio`, mỗi module một schema. Mật khẩu `POSTGRES_PASSWORD` có ký tự gì cũng được.
- Chạy được với Docker Compose từ bản 2.1 (Docker Engine 20.10). `.env` là bắt buộc; `COMPOSE_PROJECT_NAME=iso-studio` trong đó giữ tên volume cố định.
- Sau khi cập nhật mã: `docker compose up -d --build`.
- Mạng công ty có proxy ký lại HTTPS (npm báo lỗi chứng chỉ khi build): đặt chứng chỉ CA (PEM) ở `docker/extra-ca.pem`. Nó chỉ được dùng lúc cài gói, không nằm trong image, và git bỏ qua file này.

### Kiểm tra

```bash
npm test                                   # kiểm tra nhanh các chỗ nối giữa các phần
cd apps/diagram && npm run e2e:studio      # test end-to-end cả studio (lần đầu: npx playwright install chromium)
```

### Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Cổng 8080 / 8000 / 8787 đang bận | Đổi cổng: `PORT=9090 npm start` (Windows PowerShell: `$env:PORT=9090; npm start`). Các engine dùng `API_ENGINE_PORT`, `DIAGRAM_ENGINE_PORT`. |
| `npm run setup` lỗi chứng chỉ (mạng công ty) | `npm config set cafile C:\duong\dan\ca-cong-ty.pem` rồi chạy lại. |
| Windows báo không tìm thấy `python3` | Studio dùng `py` trên Windows. Nếu máy chỉ có `python`, đặt `PYTHON=python`. |
| "No PostgreSQL driver found" | `pip install "psycopg[binary]"`, hoặc bỏ qua: module API sẽ dùng SQLite. |
| Trang báo "not built yet" | Chạy `npm run build`. |
| Quên mật khẩu admin | Đặt `STUDIO_ADMIN_PASSWORD` mới trong `.env` rồi khởi động lại. Hoặc xem `.studio-data/api/admin-initial-password.txt` (khi chưa dùng `.env`). Muốn làm lại từ đầu: tắt studio, xoá thư mục `.studio-data`. |

### Biến môi trường chính

| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng của studio (mặc định 8080) |
| `STUDIO_DATABASE_URL` | Một PostgreSQL cho cả hai module, mỗi module một schema (`isodraw`, `apiclient`; đổi bằng `STUDIO_DRAW_SCHEMA`, `STUDIO_API_SCHEMA`). Xem "Giữ dữ liệu cũ". |
| `STUDIO_RESET_DATABASE` | Xoá sạch database ở lần khởi động kế tiếp rồi tạo lại bảng; một lần cho mỗi từ, `always` = mọi lần. |
| `DATABASE_URL`, `REDIS_URL` | PostgreSQL / Redis của Diagram engine. Không đặt thì dữ liệu sơ đồ phía server mất khi khởi động lại; sơ đồ vẫn luôn được lưu trong trình duyệt. |
| `API_DATABASE_URL` | PostgreSQL của API engine. Mặc định thử `localhost:5432/apiclient`, không được thì dùng SQLite trong `.studio-data/api`. |
| `STUDIO_SSO_SECRET` | Bí mật chung giữa gateway và hai engine (gateway báo cho engine biết ai đang dùng). Để trống thì tự sinh trong `.studio-data/sso-secret`. |
| `STUDIO_DATA_DIR` | Thư mục dữ liệu (mặc định `.studio-data`). |
| `STUDIO_ADMIN_USERNAME`, `STUDIO_ADMIN_PASSWORD`, `STUDIO_ADMIN_NAME` | Tài khoản admin, giữ đúng theo `.env` mỗi lần khởi động (xem bước 5). |

Các biến về HTTPS, giới hạn đăng nhập và nhật ký truy cập: xem mục "Gateway: bảo mật và hiệu năng" bên dưới.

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
                 └─ /diagram/api/auth/login    đăng nhập duy nhất của studio (xem dưới)
```

- **Một tài khoản cho cả studio.** Diagram engine giữ tất cả tài khoản (đăng nhập, mật khẩu, 2 lớp, khoá, quyền admin). Đăng nhập bằng tên (`admin`) hoặc email; tên không có `@` được hiểu là `ten@studio.local`.
  - Với mỗi request tới API engine, gateway hỏi Diagram engine người đó là ai (nhớ 10 giây) rồi gửi kèm `X-Studio-User` + `X-Studio-Secret`. API engine không còn đăng nhập riêng: `/api/login`, đổi mật khẩu, tạo người dùng, lời mời trả 409 `studioManaged`. Nó giữ người dùng của mình theo `users.external_id` (migration 10), nên id cũ, collection, workspace vẫn nguyên.
  - Client không tự giả được: gateway xoá mọi `X-Studio-*` từ trình duyệt, và API engine so bí mật chung.
  - **Chuyển tài khoản cũ một lần.** Lúc khởi động, gateway lấy các tài khoản API chưa liên kết (`GET /api/studio/accounts`), đưa sang Diagram (`POST /diagram/api/auth/studio/import`) rồi liên kết lại (`POST /api/studio/accounts/link`). Mật khẩu cũ vẫn dùng được (hash PBKDF2 được kiểm rồi đổi sang scrypt ở lần đăng nhập đầu). Tài khoản bị khoá vẫn khoá. Chạy lại nhiều lần không sao.
  - **Ai được dùng module API.** Nhân sự quản trị luôn được; tài khoản admin tạo, tài khoản chuyển từ API engine, tài khoản đến từ OIDC/SAML/LDAP/SCIM được. Người tự đăng ký, đăng nhập bằng Google/GitHub… (thường là người được chia sẻ sơ đồ) và khách chỉ dùng module Vẽ. Admin bật/tắt cho từng người ở **Admin → Users → Manage → Được dùng module API**.
  - Quản lý người dùng ở một chỗ: **Admin → Users** của shell chính là trang Users của Diagram.
- **Hai module chạy trong khung (iframe) cùng origin** và nói chuyện với shell bằng `postMessage`:
  `apps/api/frontend/public/studio-bridge.js` và `apps/diagram/src/state/studio.ts`. Shell lo giao diện sáng/tối, ngôn ngữ, điều hướng, phím tắt toàn studio; mỗi module vẫn giữ nguyên toàn bộ chức năng của nó.
- **Vẽ một collection** (Trang chủ, tìm kiếm, `Ctrl Shift K`): collection API → bản đồ API isometric — client, mỗi host một khối gateway, mỗi tài nguyên một bảng liệt kê các lệnh gọi. Biến `{{…}}` được điền từ môi trường chọn. Khối gắn link `studio:api/request/<id>` / `studio:api/collection/<id>`: bấm "Open link" trên sơ đồ là mở đúng request trong module API.
- **Bản đồ API sống** (`shell/src/maps.ts`). Trang bản đồ có thanh riêng:
  - **Cập nhật**: vẽ lại theo collection hiện tại, ngay trong dự án cũ (một bước hoàn tác).
  - **Chạy tất cả**: gửi mỗi request một lần bằng chính collection runner của module API (cùng auth, biến, script). Bảng và host được tô dần theo kết quả: nhãn trạng thái, thước đo tỉ lệ thành công, `· 200 · 120 ms` cạnh từng lệnh gọi. Xong lượt chạy, mỗi tài nguyên có thêm bảng các trường lấy từ response JSON 2xx của nó.
  - **Mở trong API**: quay về collection.
  - Chiều ngược lại: request thuộc collection đã có bản đồ có nút **Map** cạnh Docs, bấm vào là mở bản đồ và chọn đúng bảng.
  - Vẽ từ OpenAPI: nhập file OpenAPI thành collection (Import) rồi vẽ collection đó.
- **Đăng xuất / khoá tài khoản** có hiệu lực ở module API trong tối đa 10 giây (gateway quên ngay khi có request `/diagram/api/auth/*`).
- **Không có PostgreSQL cho Diagram** (`DATABASE_URL` trống): `npm start` lưu tài khoản vào `.studio-data/diagram-accounts.json` (quyền 0600) để khởi động lại không mất. Sơ đồ phía server vẫn mất như trước; nên đặt `DATABASE_URL` khi dùng thật.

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

### Git tự động (commit + push sau mỗi thay đổi)

```bash
git remote add origin https://github.com/<bạn>/<repo>.git   # một lần
git push -u origin main                                      # một lần: đăng nhập, dùng access token làm mật khẩu
npm run autosync                                             # để chạy trong một cửa sổ riêng; Ctrl+C để dừng
```

Khi code thay đổi rồi đứng yên 60 giây, `scripts/git-autosync.mjs` chạy `git add -A`, commit (`auto: <các file>`) và push
lên `origin`. Nhiều lần lưu liên tiếp gộp thành một commit. Tuỳ chọn: `--delay 120` (số giây chờ), `--no-push`, `--once`.

- `.gitignore` quyết định cái gì bị bỏ qua (`.env`, `node_modules`, `.studio-data`…). File trông như bí mật (`.env*`, `*.key`,
  `id_rsa`, `*.pfx`…) luôn bị bỏ ra khỏi commit, kể cả khi `.gitignore` quên.
- Không commit khi đang merge / rebase / cherry-pick, hoặc khi một lệnh git khác đang chạy.
- Token lưu trong Git Credential Manager của Windows, không nằm trong dự án. Push lỗi (mất mạng, hết hạn token) thì
  5 phút thử lại một lần; nhật ký ở `.git/auto-sync.log`.

Trên máy này autosync tự chạy ẩn mỗi lần đăng nhập Windows (Task Scheduler › **IsoStudio Git AutoSync**; dừng giữa chừng
thì một phút sau tự chạy lại), nên không cần `npm run autosync`. Trong PowerShell:

```powershell
Get-ScheduledTask 'IsoStudio Git AutoSync'                              # xem trạng thái
Stop-ScheduledTask 'IsoStudio Git AutoSync'                             # tạm dừng tới lần đăng nhập sau
Unregister-ScheduledTask 'IsoStudio Git AutoSync' -Confirm:$false       # gỡ hẳn
```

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
- Tài khoản của cả studio: `server/src/studio.ts` (admin từ `.env`, nhận tài khoản API cũ, quyền dùng module API), `POST /api/auth/studio/import`, `GET/PUT /api/admin/users/:id/studio`, `server/src/store/accountsFile.ts`; test `server/test/studio-sso.test.ts`. API engine: `tests/check_studio_accounts.py`.
- Build cho đường dẫn con `/diagram/`: `npm run build:studio` (`vite build --mode studio`, đọc `.env.studio`); service worker không đăng ký trong studio (cùng origin với API workspace).
- Khi module Draw không hiển thị (đang ở Trang chủ hay API), vòng vẽ 3D tạm dừng (`SceneRenderer.setPaused`) — không tốn CPU cho thứ không ai nhìn.
- `src/state/studio.ts`: cầu nối với shell, link `studio:`, bộ vẽ bản đồ API từ collection (test: `tests/core/studio-map.test.ts`); bản dịch tiếng Việt trong `src/i18n-vi-studio.ts`.
- Bảng Dữ liệu (Format → Data) trước đây viết cứng tiếng Anh; nay đi qua `t()` và có bản tiếng Việt.
- Thanh bản đồ API (`src/ui/StudioMapBar.tsx`); `collectionPage`, `paintResults` trong `src/state/studio.ts`.
- Bỏ script `prepare` (`git config core.hooksPath .githooks`): monorepo có một gốc git, hook tự push của repo cũ không còn chạy. CI cũ trong `apps/*/.github` cũng không còn chạy; CI của monorepo ở `.github/workflows/ci.yml`.
