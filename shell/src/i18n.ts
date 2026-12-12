/** Shell words. English is the key; Vietnamese below (the diagram editor follows the same setting; the
 *  API workspace is English only). */
import { getState } from './store';

const VI: Record<string, string> = {
  // the studio's one admin panel (admin.ts)
  'Accounts': 'Tài khoản', 'API module': 'Module API', 'Draw module': 'Module Vẽ', 'Users': 'Người dùng', 'Features': 'Tính năng',
  'System & maintenance': 'Hệ thống & bảo trì', 'Overview': 'Tổng quan', 'Groups': 'Nhóm', 'Messages to people': 'Gửi thông báo',
  'Projects & sharing': 'Dự án & chia sẻ', 'Shapes & templates': 'Hình & mẫu', 'Limits & AI': 'Giới hạn & AI',
  'Security settings': 'Cài đặt bảo mật', 'Audit log': 'Nhật ký hoạt động', 'Appearance & banner': 'Giao diện & banner',
  'Maintenance & backup': 'Bảo trì & sao lưu', 'One place for both modules': 'Một nơi cho cả hai module',
  'Accounts are managed here once, for both modules.': 'Tài khoản được quản lý một lần tại đây, dùng chung cho cả hai module.',
  'Only administrators can open the admin panel.': 'Chỉ quản trị viên mới mở được trang quản trị.',
  // a new release under an open studio (updates.ts)
  'A new version of Iso Studio is ready.': 'Đã có phiên bản mới của Iso Studio.', 'Reload': 'Tải lại',
  // navigation
  'Studio': 'Studio', 'Iso Studio home': 'Trang chủ Iso Studio', 'Home': 'Trang chủ', 'API': 'API', 'Draw': 'Vẽ',
  'Search everything': 'Tìm mọi thứ', 'Switch to Paper': 'Chuyển sang Giấy', 'Switch to Ink': 'Chuyển sang Mực', 'Settings': 'Cài đặt',
  'Administrator': 'Quản trị viên', 'Member': 'Thành viên', 'Admin panel': 'Trang quản trị', 'Sign out': 'Đăng xuất',
  // sign-in
  'Sign in to your workbench': 'Đăng nhập vào bàn làm việc', 'One account for API requests and diagrams.': 'Một tài khoản cho cả request API và sơ đồ.',
  'Username': 'Tên đăng nhập', 'Password': 'Mật khẩu', 'Hide password': 'Ẩn mật khẩu', 'Show password': 'Hiện mật khẩu',
  'Username or email': 'Tên đăng nhập hoặc email', 'Two-factor code': 'Mã xác thực hai lớp', 'New password': 'Mật khẩu mới',
  'Continue': 'Tiếp tục', 'Back': 'Quay lại', 'Choose your own password': 'Đặt mật khẩu của bạn', 'Choose a new password.': 'Hãy chọn mật khẩu mới.',
  'Enter the code from your authenticator app.': 'Nhập mã từ ứng dụng xác thực.',
  'Enter the 6-digit code from your authenticator app.': 'Nhập mã 6 chữ số từ ứng dụng xác thực.',
  'An administrator gave you a temporary password. Choose your own to go on.': 'Quản trị viên đã cấp mật khẩu tạm. Hãy đặt mật khẩu của bạn để tiếp tục.',
  'This account has the Draw module only': 'Tài khoản này chỉ dùng được module Vẽ',
  'Ask an administrator for access to the whole studio. Meanwhile you can open the diagrams shared with you.': 'Hãy nhờ quản trị viên cấp quyền dùng toàn bộ studio. Trong lúc chờ, bạn vẫn mở được các sơ đồ được chia sẻ.',
  'Open the Draw module': 'Mở module Vẽ',
  'Signed in, but the API engine did not answer. Check that the studio is running.': 'Đã đăng nhập nhưng API engine không phản hồi. Hãy kiểm tra studio có đang chạy.',
  'The studio is not reachable. Check that it is running.': 'Không kết nối được studio. Hãy kiểm tra studio có đang chạy.',
  'Email or password is incorrect': 'Tên đăng nhập/email hoặc mật khẩu không đúng',
  'This account has been disabled by an administrator': 'Tài khoản này đã bị quản trị viên khoá',
  'Signing in…': 'Đang đăng nhập…', 'Sign in': 'Đăng nhập', 'Enter your username and password.': 'Nhập tên đăng nhập và mật khẩu.',
  'Sign-in failed.': 'Đăng nhập không thành công.', 'Incorrect username or password.': 'Sai tên đăng nhập hoặc mật khẩu.',
  'The API engine is not reachable. Check that the studio is running.': 'Không kết nối được API engine. Kiểm tra studio đã chạy chưa.',
  'First run': 'Lần chạy đầu', 'Sign in as admin with the password the API engine created.': 'Đăng nhập bằng tài khoản admin với mật khẩu do API engine tạo.',
  'It is in': 'Mật khẩu nằm trong', 'It is printed in the terminal that runs the studio.': 'Mật khẩu được in trong cửa sổ terminal đang chạy studio.',
  // home
  'Good morning, {name}': 'Chào buổi sáng, {name}', 'Good afternoon, {name}': 'Chào buổi chiều, {name}', 'Good evening, {name}': 'Chào buổi tối, {name}',
  'Search requests, diagrams and actions': 'Tìm request, sơ đồ và thao tác', 'Your workbench': 'Bàn làm việc của bạn',
  'Draw a collection': 'Vẽ một collection', 'Workbench': 'Bàn làm việc', 'API collections': 'Collection API', 'Diagrams': 'Sơ đồ',
  'Add a collection': 'Thêm collection', 'New diagram': 'Sơ đồ mới',
  'Block height shows size: requests in a collection, pages in a diagram. A dashed path joins a collection to the map drawn from it.':
    'Chiều cao khối cho biết độ lớn: số request của collection, số trang của sơ đồ. Đường nét đứt nối collection với bản đồ được vẽ từ nó.',
  'Start something': 'Bắt đầu', 'New request': 'Request mới', 'A blank request in the API workspace': 'Một request trống trong không gian API',
  'Import a collection': 'Nhập collection', 'Postman, OpenAPI, cURL or WSDL': 'Postman, OpenAPI, cURL hoặc WSDL',
  'Find APIs in a project': 'Tìm API trong dự án', 'Spring Boot, Express, NestJS, FastAPI, Laravel…': 'Spring Boot, Express, NestJS, FastAPI, Laravel…',
  'A blank 3D isometric page': 'Một trang 3D isometric trống', 'Diagram from a template': 'Sơ đồ từ mẫu',
  'Architecture, flowchart, loan journey…': 'Kiến trúc, lưu đồ, hành trình khoản vay…', 'Database diagram': 'Sơ đồ cơ sở dữ liệu',
  'DBML code and a live canvas': 'Mã DBML và canvas trực tiếp', 'Recent requests': 'Request gần đây', 'Requests': 'Request',
  'Open API': 'Mở API', 'Open Draw': 'Mở Vẽ', 'No requests yet. Create one or import a collection.': 'Chưa có request nào. Hãy tạo mới hoặc nhập một collection.',
  'No diagrams yet. Start from a template or draw a collection.': 'Chưa có sơ đồ nào. Bắt đầu từ mẫu hoặc vẽ một collection.',
  'Engines': 'Engine', 'API engine': 'API engine', 'Diagram engine': 'Diagram engine', 'Gateway': 'Gateway',
  'checking…': 'đang kiểm tra…', 'running': 'đang chạy', 'not reachable': 'không kết nối được',
  // frames
  'Opening the API workspace…': 'Đang mở không gian API…', 'Opening the diagram editor…': 'Đang mở trình vẽ sơ đồ…',
  'API workspace': 'Không gian API', 'Diagram editor': 'Trình vẽ sơ đồ',
  'That request is no longer in the workspace': 'Request này không còn trong không gian làm việc', 'That collection is no longer in the workspace': 'Collection này không còn trong không gian làm việc',
  // draw a collection
  'Turns a collection into an isometric API map: the client, each host, and a table per resource listing its calls. Every block links back to its requests.':
    'Biến một collection thành bản đồ API isometric: client, từng host và một bảng cho mỗi tài nguyên liệt kê các lệnh gọi. Mỗi khối đều liên kết ngược về request của nó.',
  'Close': 'Đóng', 'Collection': 'Collection', 'Fill {{variables}} from': 'Điền {{biến}} từ', 'No environment': 'Không dùng môi trường',
  'The map will show {calls} on {hosts} and {resources}.': 'Bản đồ sẽ có {calls} trên {hosts} và {resources}.',
  'Cancel': 'Huỷ', 'Drawing…': 'Đang vẽ…', 'Draw map': 'Vẽ bản đồ', 'Drew {name}: {calls}': 'Đã vẽ {name}: {calls}', 'Back to API': 'Về API',
  'The Diagram module did not answer. Open Draw and try again.': 'Trình vẽ sơ đồ không phản hồi. Mở Vẽ rồi thử lại.',
  // palette
  'Go to': 'Đi tới', 'Actions': 'Thao tác', 'Collections': 'Collection', 'Engineering Center': 'Engineering Center',
  'Commands of the API workspace': 'Lệnh của không gian API', 'Make an API map from a collection': 'Tạo bản đồ API từ một collection',
  'Commands of the diagram editor': 'Lệnh của trình vẽ sơ đồ', 'Theme of the whole studio': 'Giao diện của toàn studio', 'Users, features, system': 'Người dùng, tính năng, hệ thống',
  'Search requests, collections, diagrams and actions': 'Tìm request, collection, sơ đồ và thao tác', 'Nothing matches “{q}”.': 'Không có kết quả cho “{q}”.',
  'move': 'di chuyển', 'open': 'mở', 'close': 'đóng',
  // settings
  'These settings apply to the whole studio: the API workspace and the diagram editor follow them.': 'Các cài đặt này áp dụng cho toàn studio: không gian API và trình vẽ sơ đồ đều làm theo.',
  'Appearance': 'Giao diện', 'Theme': 'Giao diện', 'Paper': 'Giấy', 'Cream paper, ink lines': 'Giấy kem, nét mực', 'Ink': 'Mực', 'Dark, for long sessions': 'Nền tối, cho phiên làm việc dài',
  'Match system': 'Theo hệ thống', 'Follows your computer': 'Theo cài đặt của máy', 'Language': 'Ngôn ngữ',
  'All three parts of the studio switch language. Code, URLs and your own names stay as they are.': 'Cả ba phần của studio đổi ngôn ngữ. Mã, URL và tên do bạn đặt được giữ nguyên.',
  'Account': 'Tài khoản', 'One account for the whole studio: both modules use it. Administrators manage people in Admin → Users.': 'Một tài khoản cho cả studio, dùng cho cả hai module. Quản trị viên quản lý người dùng ở Quản trị → Người dùng.',
  'keeps the accounts': 'giữ tài khoản',
  'Check again': 'Kiểm tra lại', 'single sign-on': 'đăng nhập một lần', 'on': 'bật', 'off': 'tắt', 'Keyboard': 'Bàn phím',
  'Commands of the module in use': 'Lệnh của module đang dùng',
  // API maps
  'A run is already going': 'Đang có một lượt chạy', 'The API module did not answer': 'Module API không phản hồi',
  'Could not follow the run': 'Không theo dõi được lượt chạy', '{ok} of {total} calls OK': '{ok}/{total} lệnh gọi thành công',
  'Open the run': 'Mở lượt chạy', 'Map updated: {calls}': 'Đã cập nhật bản đồ: {calls}',
  'This collection has no map yet': 'Collection này chưa có bản đồ', 'Draw a new map': 'Vẽ bản đồ mới', 'Update map': 'Cập nhật bản đồ',
  'That map is gone. Draw a new one.': 'Không còn bản đồ đó. Hãy vẽ bản đồ mới.',
  'This collection already has a map ({name}). Update it to keep its project and other pages, or draw a new one.':
    'Collection này đã có bản đồ ({name}). Cập nhật để giữ nguyên dự án và các trang khác, hoặc vẽ một bản đồ mới.',
  '+{n} more': '+{n} nữa', '{list} — search them all': '{list} — tìm trong tất cả',
};

const NOUNS: Record<string, [string, string, string]> = {
  request: ['request', 'requests', 'request'], collection: ['collection', 'collections', 'collection'],
  diagram: ['diagram', 'diagrams', 'sơ đồ'], page: ['page', 'pages', 'trang'], call: ['call', 'calls', 'lệnh gọi'],
  host: ['host', 'hosts', 'host'], resource: ['resource', 'resources', 'tài nguyên'], folder: ['folder', 'folders', 'thư mục'],
};

export function t(s: string, vars?: Record<string, string | number>): string {
  const text = getState().lang === 'vi' ? VI[s] ?? s : s;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}

export function plural(n: number, noun: keyof typeof NOUNS | string): string {
  const w = NOUNS[noun] ?? [noun, noun + 's', noun];
  const vi = getState().lang === 'vi';
  return `${n.toLocaleString(vi ? 'vi-VN' : 'en-US')} ${vi ? w[2] : n === 1 ? w[0] : w[1]}`;
}

export function greeting(name: string) {
  const h = new Date().getHours();
  const key = h >= 5 && h < 12 ? 'Good morning, {name}' : h >= 12 && h < 18 ? 'Good afternoon, {name}' : 'Good evening, {name}';
  return t(key, { name: name || '' }).replace(/,\s*$/, '');
}

export function dateLine() {
  const vi = getState().lang === 'vi';
  return new Date().toLocaleDateString(vi ? 'vi-VN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** "3 min ago" from an ISO string or epoch milliseconds. */
export function timeAgo(at: string | number): string {
  const ms = typeof at === 'number' ? at : Date.parse(at.includes('T') || at.includes('Z') ? at : at.replace(' ', 'T'));
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const vi = getState().lang === 'vi';
  const rtf = new Intl.RelativeTimeFormat(vi ? 'vi' : 'en', { numeric: 'auto', style: 'short' });
  const s = Math.round((ms - Date.now()) / 1000);
  const a = Math.abs(s);
  if (a < 45) return vi ? 'vừa xong' : 'just now';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  return new Date(ms).toLocaleDateString(vi ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short' });
}
