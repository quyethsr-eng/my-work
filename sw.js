/* =====================================================================
   MY WORK – sw.js (Service Worker, phạm vi = thư mục chứa tệp này, tức /my-work/)
   - Bộ nhớ đệm "mywork_cache_<phiên bản>"; lúc install nạp sẵn các tệp chạy.
   - Ưu tiên bộ nhớ đệm; mất mạng thì điều hướng trả index.html.
   - Chỉ xử lý yêu cầu GET cùng nguồn VÀ nằm trong phạm vi (không đụng /my-money/).
   - activate chỉ xóa bộ nhớ đệm có tiền tố "mywork_cache_" khác bản hiện tại.
   - KHÔNG tự skipWaiting: bản mới chờ người dùng bấm "Cập nhật" (thông điệp SKIP_WAITING).
   PHIEN_BAN phải khớp MW.CFG.PHIEN_BAN trong js/01-core.js.
   ===================================================================== */
'use strict';
var PHIEN_BAN = '1.4.1';
var TIEN_TO = 'mywork_cache_';
var CACHE = TIEN_TO + PHIEN_BAN;
var TEP = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/theme.css',
  'js/01-core.js', 'js/02-db.js', 'js/03-ui.js', 'js/10-tasks.js', 'js/11-overview.js', 'js/12-calendar.js', 'js/13-memorable.js', 'js/14-reminders.js', 'js/15-backup.js', 'js/16-settings.js', 'js/17-recurring.js', 'js/18-report.js', 'js/19-export.js', 'js/20-lunar.js', 'js/21-attach.js', 'js/22-labels.js', 'js/23-subtasks.js', 'js/24-copy.js', 'js/25-actions.js', 'js/26-voice.js', 'js/99-app.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];
var GOC = new URL(self.registration.scope).pathname;     // ví dụ /my-work/

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // cache:'reload' để không lấy tệp cũ từ bộ nhớ đệm HTTP của trình duyệt
    return Promise.all(TEP.map(function (u) { return c.add(new Request(u, { cache: 'reload' })); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ten) {
    return Promise.all(ten.filter(function (k) { return k.indexOf(TIEN_TO) === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.loai === 'SKIP_WAITING') self.skipWaiting();
});

/* Bấm vào thông báo hệ thống (v1.1): đưa cửa sổ MY WORK có sẵn lên trước và nhắn mở màn Thông báo;
   chưa có cửa sổ nào thì mở cửa sổ mới tại màn Thông báo. Chỉ nhận đường dẫn bắt đầu bằng "#/". */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var href = e.notification.data && typeof e.notification.data.href === 'string' && /^#\//.test(e.notification.data.href) ? e.notification.data.href : '#/thong-bao';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ds) {
    for (var i = 0; i < ds.length; i++) {
      if (new URL(ds[i].url).pathname.indexOf(GOC) === 0) {
        ds[i].postMessage({ loai: 'MO_MAN_HINH', href: href });
        return ds[i].focus ? ds[i].focus() : null;
      }
    }
    return self.clients.openWindow ? self.clients.openWindow(self.registration.scope + href) : null;
  }));
});

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (u.origin !== self.location.origin || u.pathname.indexOf(GOC) !== 0) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(r, { ignoreSearch: true }).then(function (kq) {
      if (kq) return kq;
      return fetch(r).catch(function () {
        if (r.mode === 'navigate') return c.match('index.html');
        return new Response('', { status: 504, statusText: 'Không có mạng' });
      });
    });
  }));
});
