/* =====================================================================
   MY WORK – 01-core.js
   Hằng số, tiền tố lưu trữ, tiện ích ngày, tìm không dấu, tạo phần tử.
   phiên bản ứng dụng 1.4.1 (phải khớp PHIEN_BAN trong sw.js).
   Quy ước: mọi tên lưu trữ có tiền tố "mywork_" (chung tên miền với MY MONEY).
   Không dùng module, không fetch tệp cục bộ, không thư viện.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW = window.MW || {};

  MW.CFG = Object.freeze({
    TEN: 'MY WORK',
    PHIEN_BAN: '1.4.1',          // đồng bộ với sw.js
    PHIEN_BAN_HIEN_THI: '1.4',
    DB_TEN: 'mywork_db',
    DB_PHIEN_BAN: 1,             // phiên bản IndexedDB (chỉ tăng khi thêm kho/chỉ mục)
    PHIEN_BAN_DU_LIEU: 3,        // phiên bản cấu trúc dữ liệu (ghi trong settings và tệp sao lưu)
    TIEN_TO: 'mywork_',
    VIEC_CON: Object.freeze({ TOI_DA: 20, TEN_TOI_DA: 120 }),   // v1.3: giới hạn việc con (số việc con mỗi việc, ký tự mỗi tên)
    DINH_KEM: Object.freeze({     // v1.2: MỌI con số của tệp đính kèm ở đây (1 MB = 1.048.576 byte)
      TOI_DA_TEP: 5 * 1048576,        // mỗi tệp (ảnh tính sau khi thu nhỏ)
      TOI_DA_VIEC: 10,                // số tệp mỗi việc
      TOI_DA_TONG: 30 * 1048576,      // tổng toàn máy
      CANH_BAO_TONG: 20 * 1048576,    // từ mức này hiện cảnh báo
      ANH_CANH_DAI: 1600,             // px, cạnh dài tối đa của ảnh sau khi thu nhỏ
      ANH_NGUONG_NEN: 1048576,        // ảnh lớn hơn mức này (dù cạnh nhỏ) cũng nén lại
      CHAT_LUONG: 0.8,                // JPEG
      DOC_ANH_TOI_DA: 30 * 1048576,   // ảnh nguồn lớn hơn mức này không đọc vào bộ nhớ
      TEN_TOI_DA: 120                 // ký tự của tên tệp
    }),
    KHOA_CHU_DE: 'mywork_theme',
    KHOA_TIN_HIEU: 'mywork_tinHieu',
    KENH: 'mywork_kenh',
    TIEN_TO_CACHE: 'mywork_cache_',
    KHO: ['tasks', 'taskGroups', 'taskHistory', 'recurringRules', 'events',
          'memorableDays', 'reminders', 'notifications', 'settings', 'attachments']
  });

  /* Danh mục cố định = bảng MẶC ĐỊNH và danh sách mã hợp lệ. Tên, màu, thứ tự đang hiển thị lấy từ MW.danhMuc (22-labels.js). */
  MW.TRANG_THAI = [
    { ma: 'chua_bat_dau', ten: 'Chưa bắt đầu' },
    { ma: 'dang_thuc_hien', ten: 'Đang thực hiện' },
    { ma: 'tam_hoan', ten: 'Tạm hoãn' },
    { ma: 'hoan_thanh', ten: 'Hoàn thành' },
    { ma: 'huy_bo', ten: 'Hủy bỏ' }
  ];
  MW.UU_TIEN = [
    { ma: 'thap', ten: 'Thấp' },
    { ma: 'trung_binh', ten: 'Trung bình' },
    { ma: 'cao', ten: 'Cao' },
    { ma: 'khan_cap', ten: 'Khẩn cấp' }
  ];
  MW.LOAI_SU_KIEN = [
    { ma: 'hop', ten: 'Họp' },
    { ma: 'hen', ten: 'Hẹn gặp' },
    { ma: 'cong_tac', ten: 'Công tác' },
    { ma: 'doan_hoi', ten: 'Đoàn – Hội' },
    { ma: 'gia_dinh', ten: 'Gia đình – cá nhân' },
    { ma: 'khac', ten: 'Khác' }
  ];
  MW.LOAI_NGAY_NHO = [
    { ma: 'sinh_nhat', ten: 'Sinh nhật' },
    { ma: 'ky_niem', ten: 'Kỷ niệm' },
    { ma: 'le', ten: 'Lễ' },
    { ma: 'gio', ten: 'Ngày giỗ' }
  ];
  MW.tenTheoMa = function (ds, ma) {
    for (var i = 0; i < ds.length; i++) if (ds[i].ma === ma) return ds[i].ten;
    return ma || '';
  };

  /* ---------- Ngày giờ (lưu yyyy-mm-dd, hiển thị dd/mm/yyyy, giờ theo máy) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  // yyyy-mm-dd -> dd/mm/yyyy (hiển thị)
  MW.ngayHienThi = function (iso) {
    if (!iso) return '';
    var a = String(iso).slice(0, 10).split('-');
    return a[0] && a[1] && a[2] ? a[2] + '/' + a[1] + '/' + a[0] : '';
  };
  // dd/mm/yyyy -> yyyy-mm-dd (lưu); '' nếu sai hoặc ngày không có thật
  MW.ngayLuu = function (vn) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(vn || '').trim());
    if (!m) return '';
    var d = +m[1], t = +m[2], y = +m[3];
    var dt = new Date(y, t - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== t - 1 || dt.getDate() !== d) return '';
    return y + '-' + p2(t) + '-' + p2(d);
  };
  // Ngày hôm nay theo giờ máy (không theo UTC) -> yyyy-mm-dd
  MW.homNayISO = function () {
    var d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  };
  // Giờ hiện tại HH:MM theo giờ máy
  MW.gioHienTai = function () {
    var d = new Date();
    return p2(d.getHours()) + ':' + p2(d.getMinutes());
  };
  // yyyy-mm-dd hợp lệ (ngày có thật)?
  MW.laNgayISO = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return false;
    var y = +m[1], t = +m[2], d = +m[3];
    var dt = new Date(y, t - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === t - 1 && dt.getDate() === d;
  };
  // HH:MM hợp lệ (00:00–23:59)?
  MW.laGio = function (s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '')); };
  function isoThanhDate(iso) {
    var a = String(iso).slice(0, 10).split('-');
    return new Date(+a[0], +a[1] - 1, +a[2]);
  }
  MW.congNgay = function (iso, n) {
    var d = isoThanhDate(iso);
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  };
  // Số ngày từ a đến b (b - a), tính theo ngày lịch, không bị lệch do giờ mùa hè
  MW.soNgayGiua = function (a, b) {
    var x = isoThanhDate(a), y = isoThanhDate(b);
    return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) -
                       Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
  };
  var THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  MW.thuCuaNgay = function (iso) { return THU[isoThanhDate(iso).getDay()]; };
  MW.ngayDayDu = function (iso) { return MW.thuCuaNgay(iso) + ', ' + MW.ngayHienThi(iso); };
  MW.thoiDiemHienThi = function (ms) {
    var d = new Date(ms);
    return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  };

  /* ---------- Chữ ---------- */
  // Chuẩn hóa để tìm không dấu: "Họp chi Đoàn" -> "hop chi doan"
  MW.chuanHoaTim = function (s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
  };
  MW.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  MW.soHienThi = function (n) { return Number(n || 0).toLocaleString('vi-VN'); };

  /* ---------- id ngẫu nhiên 128 bit (không dùng chỉ số mảng) ---------- */
  MW.taoId = function () {
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    var s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  };
  MW.sao = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };

  /* ---------- Tạo phần tử an toàn: chuỗi luôn là văn bản, không bao giờ là HTML ---------- */
  // h('div', {class:'a', onclick:fn, 'aria-label':'x'}, 'chữ', [con], node)
  MW.h = function (tag, props) {
    var el = document.createElement(tag);
    if (props) {
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
        var v = props[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'selected') { el[k] = !!v; }
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (var i = 2; i < arguments.length; i++) them(el, arguments[i]);
    return el;
  };
  function them(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { for (var i = 0; i < c.length; i++) them(el, c[i]); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  MW.xoaCon = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /* ---------- Lỗi: ghi Console chi tiết, trả lời thường cho người dùng ---------- */
  MW.loiChu = function (e, viec) {
    try { console.error('[MY WORK] ' + (viec || ''), e); } catch (_) { /* bỏ qua */ }
    if (e && (e.name === 'QuotaExceededError' || (e.inner && e.inner.name === 'QuotaExceededError'))) {
      return 'Bộ nhớ của thiết bị đã đầy nên chưa lưu được. Dữ liệu cũ vẫn còn nguyên. Hãy giải phóng dung lượng rồi thử lại.';
    }
    return (viec ? viec + ': ' : '') + 'có lỗi xảy ra, dữ liệu cũ vẫn còn nguyên. Hãy thử lại; nếu vẫn lỗi, chụp màn hình gửi cho người hỗ trợ.';
  };

  /* ---------- Bus sự kiện trong ứng dụng ---------- */
  var ds = {};
  MW.bus = {
    on: function (ten, fn) { (ds[ten] = ds[ten] || []).push(fn); },
    off: function (ten, fn) { ds[ten] = (ds[ten] || []).filter(function (f) { return f !== fn; }); },
    emit: function (ten, du) {
      (ds[ten] || []).slice().forEach(function (f) {
        try { f(du); } catch (e) { console.error('[MY WORK] bus ' + ten, e); }
      });
    }
  };

  /* Chạy được khi bấm đúp (file:///) để kiểm thử; Service Worker chỉ đăng ký ở https hoặc localhost */
  MW.coTheDangKySW = function () {
    return 'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
  };
})();
