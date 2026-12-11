/* Vietnamese for the API workspace's own interface (its menus, tabs, buttons, labels and tooltips).
 *
 * The workspace writes its interface in English in many places (React views and the jQuery runtime), so
 * this file translates what is on the page: every text node and title / placeholder / aria-label whose whole
 * text is a known interface string. User content is never touched: request and collection names, tab titles,
 * environment names, URLs, editors, request tables and the response.
 *
 * Language: ?lang=vi (the studio puts it in the frame address), then studio:lang messages (studio-bridge.js
 * calls AEWI18n.set), else localStorage aew.lang. Switching back to English restores the original text.
 */
(function () {
  'use strict';
  if (window.AEWI18n) return;

  var VI = {
    // top bar, rails, panels
    'Quick actions': 'Thao tác nhanh', 'local server': 'máy chủ cục bộ', 'Environment': 'Môi trường', 'ENVIRONMENT': 'MÔI TRƯỜNG',
    'Notifications': 'Thông báo', 'Account': 'Tài khoản', 'Help': 'Trợ giúp', 'Help & getting started (F1)': 'Trợ giúp và bắt đầu (F1)',
    'Proxy settings': 'Cài đặt proxy', 'Workspace': 'Không gian làm việc', 'Collections': 'Collection', 'COLLECTIONS': 'COLLECTION',
    'Environments': 'Môi trường', 'ENVIRONMENTS': 'MÔI TRƯỜNG', 'History': 'Lịch sử', 'HISTORY': 'LỊCH SỬ', 'Flows': 'Luồng', 'FLOWS': 'LUỒNG',
    'Knowledge': 'Tri thức', 'Workspace settings': 'Cài đặt không gian làm việc', 'Workspace tools': 'Công cụ', 'Tools': 'Công cụ',
    'Console': 'Console', 'Monitor log': 'Nhật ký giám sát', 'Follow': 'Theo dõi', 'Clear': 'Xoá', 'Close': 'Đóng',
    'Engineering Center': 'Engineering Center', 'AI assistant': 'Trợ lý AI', 'Request details': 'Chi tiết request',
    'Code snippet': 'Đoạn mã', 'Compare with…': 'So sánh với…', 'System notices': 'Thông báo hệ thống',
    'Collections and workspace': 'Collection và không gian làm việc', 'Open command palette': 'Mở bảng lệnh',
    'Your personal API workspace': 'Không gian API của bạn', 'Return a simulated response instead of calling the API': 'Trả về response giả lập thay vì gọi API',
    'Quick Look: variables in force': 'Xem nhanh: các biến đang áp dụng', 'Edit environment variables': 'Sửa biến môi trường',
    'Drag to resize': 'Kéo để đổi kích thước', 'Drag to resize · double-click to reset': 'Kéo để đổi kích thước · bấm đúp để đặt lại',
    'Drag to resize the request and response panes': 'Kéo để chia lại khung request và response',
    'Hide this rail (Alt+Shift+R)': 'Ẩn thanh này (Alt+Shift+R)', 'Hide right tool rail': 'Ẩn thanh công cụ bên phải',
    'Show the right tool rail (Alt+Shift+R)': 'Hiện thanh công cụ bên phải (Alt+Shift+R)', 'Show right tool rail': 'Hiện thanh công cụ bên phải',
    'Show or hide': 'Hiện hoặc ẩn', 'More actions': 'Thao tác khác', 'Choose an option': 'Chọn một mục',
    // collections panel
    'Search collections and requests': 'Tìm collection và request', 'Import collections': 'Nhập collection', 'New collection': 'Collection mới',
    'Run collection': 'Chạy collection', 'Export as Postman collection': 'Xuất thành collection Postman', 'Delete': 'Xoá', 'Import': 'Nhập',
    '+ New': '+ Mới', 'New request': 'Request mới', 'Show all open tabs': 'Xem mọi tab đang mở', 'Close tab': 'Đóng tab', 'Unsaved changes': 'Chưa lưu',
    // request bar
    'Send': 'Gửi', 'Save': 'Lưu', 'Code': 'Mã', 'Docs': 'Tài liệu', 'Map': 'Bản đồ', 'Cancel': 'Huỷ',
    'Enter URL — use {{baseUrl}} for variables': 'Nhập URL — dùng {{baseUrl}} cho biến', 'Save request': 'Lưu request',
    'Generate a cURL command': 'Tạo lệnh cURL', 'Generate documentation for this request in the API Doc Generator format': 'Tạo tài liệu cho request này theo định dạng API Doc Generator',
    'Show this request on its API map': 'Xem request này trên bản đồ API', 'Show on the API map': 'Xem trên bản đồ API',
    // request tabs
    'Params': 'Tham số', 'Authorization': 'Xác thực', 'Headers': 'Header', 'Body': 'Body', 'Scripts': 'Script', 'Schema': 'Schema', 'Settings': 'Cài đặt',
    'QUERY PARAMETERS': 'THAM SỐ QUERY', 'Query parameters': 'Tham số query', 'Key': 'Khoá', 'Value': 'Giá trị', 'Description': 'Mô tả',
    'Auth type': 'Kiểu xác thực', 'No Auth': 'Không xác thực', "This request won't send any authorization credentials.": 'Request này không gửi thông tin xác thực nào.',
    'Show': 'Hiện', 'Hide': 'Ẩn', "This request doesn't have a body.": 'Request này không có body.', 'Add a body:': 'Thêm body:',
    'Raw (JSON, XML, text)': 'Raw (JSON, XML, văn bản)', 'Pre-request': 'Trước khi gửi', 'Post-response': 'Sau khi nhận', 'Insert example': 'Chèn ví dụ',
    'HTTP version': 'Phiên bản HTTP', 'Which HTTP version to send with.': 'Gửi bằng phiên bản HTTP nào.',
    'Enable SSL certificate verification': 'Kiểm tra chứng chỉ SSL', 'Verify certificates when sending. A failure aborts the request.': 'Kiểm tra chứng chỉ khi gửi. Nếu lỗi, request bị huỷ.',
    'Automatically follow redirects': 'Tự đi theo chuyển hướng', 'Follow 3xx responses as redirects.': 'Đi theo các response 3xx.',
    'Follow original HTTP method': 'Giữ phương thức HTTP gốc', 'Redirect with the original method instead of switching to GET.': 'Chuyển hướng bằng phương thức gốc thay vì đổi sang GET.',
    'Follow Authorization header': 'Giữ header Authorization', 'Keep the Authorization header when a redirect lands on another host.': 'Giữ header Authorization khi chuyển hướng sang host khác.',
    'Remove referer header on redirect': 'Bỏ header Referer khi chuyển hướng', 'Drop the Referer header when a redirect happens.': 'Bỏ header Referer khi có chuyển hướng.',
    'Enable strict HTTP parser': 'Phân tích HTTP nghiêm ngặt', 'Reject responses with invalid HTTP headers.': 'Từ chối response có header HTTP không hợp lệ.',
    'Encode URL automatically': 'Tự mã hoá URL', 'Percent-encode the path and query before sending.': 'Mã hoá phần trăm path và query trước khi gửi.',
    'Disable cookie jar': 'Tắt kho cookie', 'Keep cookies from this request out of the jar.': 'Không lưu cookie của request này vào kho.',
    'Maximum number of redirects': 'Số lần chuyển hướng tối đa', 'A cap on how many redirects to follow.': 'Giới hạn số lần đi theo chuyển hướng.',
    'Request timeout (seconds)': 'Thời gian chờ (giây)', 'How long to wait before giving up. 0 means the default.': 'Chờ bao lâu trước khi bỏ cuộc. 0 là mặc định.',
    'Minimum TLS version': 'Phiên bản TLS tối thiểu', 'Custom CA certificate': 'Chứng chỉ CA riêng', 'Client certificate (mTLS)': 'Chứng chỉ client (mTLS)',
    'Client private key (mTLS)': 'Khoá riêng của client (mTLS)', 'Client key password': 'Mật khẩu khoá client', 'HTTP/HTTPS proxy': 'Proxy HTTP/HTTPS',
    'Proxy username': 'Tên đăng nhập proxy', 'Proxy password': 'Mật khẩu proxy', 'Restore defaults': 'Khôi phục mặc định',
    'Applied on every send, including inside a collection run — no Ctrl+S needed.': 'Áp dụng cho mọi lần gửi, kể cả khi chạy collection — không cần Ctrl+S.',
    // response
    'Cookies': 'Cookie', 'Test Results': 'Kết quả test', 'Timing': 'Thời gian', 'Diff': 'So sánh', 'Time': 'Thời gian', 'Size': 'Dung lượng',
    'Pretty': 'Đẹp', 'Tree': 'Cây', 'Table': 'Bảng', 'Raw': 'Thô', 'Preview': 'Xem trước', 'Wrap': 'Xuống dòng', 'Copy': 'Sao chép',
    'Last response': 'Response gần nhất', 'View': 'Xem', 'Save response': 'Lưu response', 'Store this response with the saved request': 'Lưu response này cùng request',
    'Earlier responses of this request': 'Các response trước của request này', 'Compare with the previous response': 'So sánh với response trước',
    'Analyze the current request and response with AI': 'Phân tích request và response bằng AI', 'Generate Postman-compatible tests with AI': 'Tạo test kiểu Postman bằng AI',
    'Search body': 'Tìm trong body', 'Search in response': 'Tìm trong response', 'Search in response (Ctrl+F)': 'Tìm trong response (Ctrl+F)',
    'Filter using JSONPath': 'Lọc bằng JSONPath', 'Filter using JSONPath (Ctrl+Shift+F)': 'Lọc bằng JSONPath (Ctrl+Shift+F)',
    'Wrap long lines': 'Xuống dòng khi dài', 'More response actions': 'Thao tác khác với response', 'No tests ran. Write assertions on the request\'s': 'Chưa chạy test nào. Viết kiểm tra ở tab',
    'Final URL': 'URL cuối', 'Total': 'Tổng', 'Network timing': 'Thời gian mạng',
    'Detailed DNS / connect / TTFB timing is not available for this response.': 'Không có thời gian DNS / kết nối / TTFB chi tiết cho response này.',
    // environments, history, flows
    'New environment': 'Môi trường mới', 'Edit variables': 'Sửa biến', 'Pin an environment': 'Ghim một môi trường',
    'Search history': 'Tìm trong lịch sử', 'Collapse all': 'Thu gọn hết', 'Collapse every day': 'Thu gọn mọi ngày', 'Clear search': 'Xoá tìm kiếm',
    'Filter': 'Lọc', 'Method': 'Phương thức', 'Status': 'Trạng thái', 'Type': 'Loại', 'Day actions': 'Thao tác theo ngày',
    'Save selected requests to a collection': 'Lưu các request đã chọn vào collection', 'Clear selection (Esc)': 'Bỏ chọn (Esc)',
    'Today': 'Hôm nay', 'Yesterday': 'Hôm qua', 'Import flows': 'Nhập luồng', 'New flow': 'Luồng mới', 'No flows yet.': 'Chưa có luồng nào.',
    'A flow is a saved, ordered list of requests you can run in one click.': 'Luồng là danh sách request có thứ tự, chạy được chỉ với một lần bấm.',
    // collection overview
    'Add request': 'Thêm request', 'Run': 'Chạy', 'Export': 'Xuất', 'Overview': 'Tổng quan', 'Documentation': 'Tài liệu', 'Variables': 'Biến',
    'Runs': 'Lượt chạy', 'Changelog': 'Lịch sử thay đổi', 'Requests': 'Request', 'REQUESTS': 'REQUEST', 'Folders': 'Thư mục', 'FOLDERS': 'THƯ MỤC',
    'Last run': 'Lần chạy cuối', 'LAST RUN': 'LẦN CHẠY CUỐI', 'Pass rate': 'Tỉ lệ đạt', 'PASS RATE': 'TỈ LỆ ĐẠT', 'Avg. response': 'Response TB', 'AVG. RESPONSE': 'RESPONSE TB',
    'VARIABLES': 'BIẾN', 'across recent runs': 'qua các lần chạy gần đây', 'collection scope': 'phạm vi collection', 'never run': 'chưa chạy',
    'About this collection': 'Về collection này', 'No description yet': 'Chưa có mô tả', 'Write description': 'Viết mô tả',
    'Explain what this collection covers, how to authenticate and which environment to use.': 'Giải thích collection này gồm những gì, xác thực ra sao và dùng môi trường nào.',
    'Run history': 'Lịch sử chạy', 'All runs →': 'Mọi lượt chạy →', 'Passed': 'Đạt', 'Failed': 'Lỗi', 'Stopped': 'Đã dừng', 'Details': 'Chi tiết',
    'bar height = duration': 'chiều cao cột = thời gian', 'Pinned environments': 'Môi trường đã ghim', 'Recent activity': 'Hoạt động gần đây',
    'Full changelog': 'Toàn bộ thay đổi', 'Created by': 'Người tạo', 'Last updated': 'Cập nhật lần cuối', 'Monitors': 'Giám sát', 'Mocks': 'Mock',
    'None': 'Không có', 'just now': 'vừa xong', 'Filter by name, method or URL': 'Lọc theo tên, phương thức hoặc URL',
    'Full changelog →': 'Toàn bộ thay đổi →', 'Collection overview': 'Tổng quan collection',
    'Pin the environments this collection is used with. The default one is selected when you open a request from it.': 'Ghim các môi trường dùng với collection này. Môi trường mặc định được chọn khi mở một request của nó.',
    // runner
    'Run order': 'Thứ tự chạy', 'Iterations': 'Số vòng', 'Delay': 'Độ trễ', 'All Tests': 'Mọi test', 'Errors': 'Lỗi',
  };

  /* strings with numbers in them */
  var PATTERNS = [
    [/^(\d+) min ago$/, '$1 phút trước'], [/^(\d+) h ago$/, '$1 giờ trước'], [/^(\d+) s ago$/, '$1 giây trước'], [/^(\d+) d ago$/, '$1 ngày trước'],
    [/^(\d+) of (\d+) runs$/, '$1/$2 lượt chạy'], [/^(\d+)\/(\d+) documented$/, '$1/$2 có tài liệu'],
    [/^last (\d+) functional runs?$/, '$1 lượt chạy gần nhất'], [/^(\d+) failed$/, '$1 lỗi'], [/^(\d+) auto-generated headers$/, '$1 header tự sinh'],
    [/^Stored responses \((\d+)\)$/i, 'Response đã lưu ($1)'], [/^(\d+) of (\d+) passed$/, '$1/$2 đạt'],
  ];
  var SKIP = '.collection-tree-scroll .name,.tname,#envLabel,#envMenu,#envSel,#resPanel .out,#resPanel pre,#resPanel table,.json-tree,' +
    '.CodeMirror,.monaco-editor,pre,code,textarea,input,select,script,style,[contenteditable],.aew-no-i18n';
  var ATTRS = ['title', 'placeholder', 'aria-label'];
  var originals = new WeakMap();   // node → original English text (text nodes) / {attr: text} (elements)
  var lang = 'en';

  function trSet(text) {
    var key = text.trim();
    if (!key) return null;
    var vi = VI[key];
    if (!vi) for (var i = 0; i < PATTERNS.length && !vi; i++) if (PATTERNS[i][0].test(key)) vi = key.replace(PATTERNS[i][0], PATTERNS[i][1]);
    return vi ? text.replace(key, vi) : null;
  }
  function skip(el) { return !el || (el.closest && el.closest(SKIP)); }
  // a field's own hint (placeholder, title) is interface text even though its value is not
  var SKIP_ATTR = SKIP.replace(',textarea,input,select', '');
  function skipAttr(el) { return !el || (el.closest && el.closest(SKIP_ATTR)); }
  function textNode(n) {
    if (skip(n.parentElement)) return;
    if (lang === 'vi') {
      var orig = originals.has(n) ? originals.get(n) : n.nodeValue;
      var out = trSet(orig);
      if (out !== null && n.nodeValue !== out) { originals.set(n, orig); n.nodeValue = out; }
    } else if (originals.has(n)) { n.nodeValue = originals.get(n); originals.delete(n); }
  }
  function element(el) {
    if (skipAttr(el)) return;
    var saved = originals.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (v == null) continue;
      if (lang === 'vi') {
        var orig = saved && saved[a] != null && v === VI[saved[a].trim()] ? saved[a] : v;
        var out = trSet(orig);
        if (out !== null && v !== out) { saved = saved || {}; saved[a] = orig; originals.set(el, saved); el.setAttribute(a, out); }
      } else if (saved && saved[a] != null) { el.setAttribute(a, saved[a]); }
    }
    if (lang !== 'vi' && saved) originals.delete(el);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1) return;
    element(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) textNode(n); else element(n); }
  }

  // through the page's one observer (aew-shared.js AEWDom) when it is there, like every other helper
  var unsubscribe = null, own = null;
  function onRecords(list) {
    if (lang !== 'vi' || !list) return;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') { originals.delete(m.target); textNode(m.target); }
      else if (m.type === 'attributes') element(m.target);
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
    }
  }
  function watch() {
    if (unsubscribe || own) return;
    if (window.AEWDom) { unsubscribe = window.AEWDom.observe(onRecords, { scope: 'body', attributeFilter: ATTRS }); return; }
    own = new MutationObserver(function (list) { own.disconnect(); onRecords(list); own.observe(document.body, OPTS); });
    own.observe(document.body, OPTS);
  }
  var OPTS = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS };   // fallback without AEWDom
  function unwatch() { if (unsubscribe) { unsubscribe(); unsubscribe = null; } if (own) { own.disconnect(); own = null; } }

  function set(next) {
    next = next === 'vi' ? 'vi' : 'en';
    if (next === lang) return;
    lang = next;
    try { localStorage.setItem('aew.lang', lang); } catch (_) { }
    document.documentElement.lang = lang;
    if (!document.body) return;
    unwatch();
    walk(document.body);
    if (lang === 'vi') watch();
  }

  var start = 'en';
  try { start = new URLSearchParams(location.search).get('lang') || localStorage.getItem('aew.lang') || 'en'; } catch (_) { }
  window.AEWI18n = { set: set, get lang() { return lang; }, dictionary: VI };
  var go = function () { set(start); };
  // after the other deferred helpers (DOMContentLoaded), so the page's observer hub is there to join
  if (document.readyState === 'complete' || (window.AEWDom && document.body)) go(); else document.addEventListener('DOMContentLoaded', go);
})();
