/* =====================================================================
   MY WORK – 02-db.js
   IndexedDB "mywork_db" (10 kho, đủ cho cả v1.0, v1.1, v1.2), giao dịch,
   cài đặt, báo thay đổi giữa các tab, xóa dữ liệu của riêng MY WORK.
   Nâng cấp CSDL chỉ THÊM (kho, chỉ mục, trường có mặc định khi đọc).
   Không bao giờ ghi đè dữ liệu bằng dữ liệu rỗng khi đọc lỗi.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW;
  var CFG = MW.CFG;

  /* ---------- Định nghĩa kho (YC-20261222-01 mục 4.2) ---------- */
  // [tên chỉ mục, keyPath, tùy chọn]
  var KHO = {
    tasks: { khoa: 'id', chiMuc: [['ma', 'ma', { unique: true }], ['nhomId', 'nhomId'], ['trangThai', 'trangThai'],
      ['han', 'han'], ['uuTien', 'uuTien'], ['ngayTao', 'ngayTao'], ['ngayCapNhat', 'ngayCapNhat'],
      ['daXoa', 'daXoa'], ['ruleId', 'ruleId']] },
    taskGroups: { khoa: 'id', chiMuc: [['thuTu', 'thuTu'], ['ten', 'ten']] },
    taskHistory: { khoa: 'id', chiMuc: [['taskId', 'taskId'], ['luc', 'luc']] },
    recurringRules: { khoa: 'id', chiMuc: [['tamDung', 'tamDung']] },                       // v1.1
    events: { khoa: 'id', chiMuc: [['ngayBatDau', 'ngayBatDau'], ['ngayKetThuc', 'ngayKetThuc'], ['loai', 'loai'],
      ['taskId', 'taskId'], ['daXoa', 'daXoa']] },
    memorableDays: { khoa: 'id', chiMuc: [['thangNgay', ['thang', 'ngay']], ['loai', 'loai'], ['daXoa', 'daXoa']] },
    reminders: { khoa: 'khoa', chiMuc: [['luc', 'luc']] },
    notifications: { khoa: 'id', chiMuc: [['luc', 'luc'], ['daDoc', 'daDoc']] },
    settings: { khoa: 'key', chiMuc: [] },
    attachments: { khoa: 'id', chiMuc: [['taskId', 'taskId']] }                             // v1.2
  };

  var _db = null, _hua = null;
  var TAB_ID = MW.taoId();

  function nangCap(db, cu /*, tx */) {
    // Mỗi bậc chỉ THÊM, không break, không xóa/đổi dữ liệu có sẵn.
    if (cu < 1) {
      Object.keys(KHO).forEach(function (ten) {
        var d = KHO[ten];
        var st = db.createObjectStore(ten, { keyPath: d.khoa });
        d.chiMuc.forEach(function (c) { st.createIndex(c[0], c[1], c[2] || {}); });
      });
    }
    // if (cu < 2) { ... }   // bậc của đợt sau: chỉ thêm
  }

  function mo() {
    if (_hua) return _hua;
    _hua = new Promise(function (ok, loi) {
      if (!window.indexedDB) { loi(new Error('Trình duyệt này không hỗ trợ IndexedDB')); return; }
      var r;
      try { r = indexedDB.open(CFG.DB_TEN, CFG.DB_PHIEN_BAN); } catch (e) { loi(e); return; }
      r.onupgradeneeded = function (e) { nangCap(r.result, e.oldVersion, r.transaction); };
      r.onblocked = function () { MW.bus.emit('csdlBiChan'); };
      r.onerror = function () { loi(r.error || new Error('Không mở được cơ sở dữ liệu')); };
      r.onsuccess = function () {
        _db = r.result;
        _db.onversionchange = function () {
          // Cửa sổ khác đang nâng cấp CSDL: đóng để không chặn, yêu cầu tải lại
          try { _db.close(); } catch (_) { /* bỏ qua */ }
          _db = null; _hua = null;
          MW.bus.emit('csdlPhienBanMoi');
        };
        ok(_db);
      };
    });
    _hua.catch(function () { _hua = null; });   // cho phép thử mở lại
    return _hua;
  }

  // Bọc IDBRequest thành Promise (dùng bên trong giao dịch)
  function yc(req) {
    return new Promise(function (ok, loi) {
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { loi(req.error); };
    });
  }

  /* Một giao dịch: fn(cacKho, tx) chỉ được await các yêu cầu IndexedDB (yc) bên trong.
     Lỗi bất kỳ -> abort, không ghi gì. Chỉ resolve khi giao dịch đã hoàn tất. */
  function giaoDich(tenKho, kieu, fn) {
    var ten = Array.isArray(tenKho) ? tenKho : [tenKho];
    return mo().then(function (db) {
      return new Promise(function (ok, loi) {
        var tx, ketQua, daLoi = false;
        try { tx = db.transaction(ten, kieu); } catch (e) { loi(e); return; }
        var kho = {};
        ten.forEach(function (n) { kho[n] = tx.objectStore(n); });
        tx.oncomplete = function () {
          if (kieu === 'readwrite') baoThayDoi(ten);
          ok(ketQua);
        };
        tx.onabort = function () { loi(daLoi || tx.error || new Error('Giao dịch bị hủy')); };
        tx.onerror = function () { /* onabort sẽ báo */ };
        var huy = function (e) { daLoi = e || new Error('Lỗi'); try { tx.abort(); } catch (_) { /* đã đóng */ } };
        try {
          Promise.resolve(fn(kho, tx)).then(function (v) { ketQua = v; }, huy);
        } catch (e) { huy(e); }
      });
    });
  }

  function lay(kho, khoa) { return giaoDich(kho, 'readonly', function (s) { return yc(s[kho].get(khoa)); }); }
  function layTatCa(kho) { return giaoDich(kho, 'readonly', function (s) { return yc(s[kho].getAll()); }); }
  function layTheoChiMuc(kho, chiMuc, giaTri) {
    return giaoDich(kho, 'readonly', function (s) { return yc(s[kho].index(chiMuc).getAll(giaTri)); });
  }
  function dem(kho) { return giaoDich(kho, 'readonly', function (s) { return yc(s[kho].count()); }); }
  function them(kho, bg) { return giaoDich(kho, 'readwrite', function (s) { return yc(s[kho].add(bg)); }); }
  function ghi(kho, bg) { return giaoDich(kho, 'readwrite', function (s) { return yc(s[kho].put(bg)); }); }
  function xoa(kho, khoa) { return giaoDich(kho, 'readwrite', function (s) { return yc(s[kho].delete(khoa)); }); }

  // Cấp số tăng dần (mã CV0001…) bên trong một giao dịch có kho settings. Không đọc qua bộ đệm.
  function tangBoDem(stSettings, ten) {
    return yc(stSettings.get('boDem')).then(function (r) {
      var b = (r && r.value) || {};
      b[ten] = (b[ten] || 0) + 1;
      return yc(stSettings.put({ key: 'boDem', value: b })).then(function () { return b[ten]; });
    });
  }

  /* ---------- Báo thay đổi cho các tab khác (BroadcastChannel + sự kiện storage) ---------- */
  var kenh = null, daThay = {};
  try { if ('BroadcastChannel' in window) kenh = new BroadcastChannel(CFG.KENH); } catch (_) { kenh = null; }
  function nhanTin(m) {
    if (!m || m.tab === TAB_ID) return;
    var k = m.tab + '|' + m.luc;
    if (daThay[k]) return;
    daThay[k] = 1;
    MW.bus.emit('duLieuTabKhac', m);
  }
  if (kenh) kenh.onmessage = function (e) { nhanTin(e.data); };
  window.addEventListener('storage', function (e) {
    if (e.key !== CFG.KHOA_TIN_HIEU || !e.newValue) return;
    try { nhanTin(JSON.parse(e.newValue)); } catch (_) { /* bỏ qua */ }
  });
  function baoThayDoi(kho) {
    var m = { tab: TAB_ID, luc: Date.now() + '.' + Math.floor(Math.random() * 1e6), kho: kho };
    try { if (kenh) kenh.postMessage(m); } catch (_) { /* bỏ qua */ }
    try { localStorage.setItem(CFG.KHOA_TIN_HIEU, JSON.stringify(m)); } catch (_) { /* bỏ qua */ }
  }

  /* ---------- Cài đặt (kho settings, có bộ đệm trong bộ nhớ) ---------- */
  var MAC_DINH = {
    tenHienThi: '',
    gioNhac: ['11:00', '16:00'],
    nhacBat: { viecDenHan: true, suKien: true, ngayDangNho: true, saoLuu: true },
    nhacTruocMacDinh: { viec: [0], suKien: [0], ngayDangNho: [0, 1, 7] },
    nguongSapDenHan: 3,
    chuDe: null,                       // null = theo thiết bị lúc chưa chọn
    phienBanDuLieu: CFG.PHIEN_BAN_DU_LIEU,
    saoLuuGanNhat: null,               // của thiết bị, không nằm trong tệp sao lưu
    nhacSaoLuuSauNgay: 7,
    daXemHuongDanCai: false,           // của thiết bị, không nằm trong tệp sao lưu
    thongBaoTrinhDuyet: { bat: false }, // v1.1: của thiết bị (quyền trình duyệt từng máy), không nằm trong tệp sao lưu
    dauCsv: ';',                       // v1.1: dấu phân cách CSV (Excel tiếng Việt dùng ;)
    tuyChinhTrangThai: null,           // v1.2: tên, màu, thứ tự trạng thái (null = mặc định); đi theo tệp sao lưu
    tuyChinhUuTien: null               // v1.2: tên, màu ưu tiên (null = mặc định)
  };
  var KHOA_THIET_BI = ['saoLuuGanNhat', 'daXemHuongDanCai', 'thongBaoTrinhDuyet'];
  var bo = {};

  var caiDat = {
    MAC_DINH: MAC_DINH,
    KHOA_THIET_BI: KHOA_THIET_BI,
    tai: function () {
      return layTatCa('settings').then(function (ds) {
        var m = {};
        ds.forEach(function (r) { m[r.key] = r.value; });
        bo = m;
        return m;
      });
    },
    get: function (khoa) {
      if (Object.prototype.hasOwnProperty.call(bo, khoa)) return MW.sao(bo[khoa]);
      return MW.sao(MAC_DINH[khoa]);
    },
    set: function (khoa, giaTri) {
      return ghi('settings', { key: khoa, value: giaTri }).then(function () { bo[khoa] = MW.sao(giaTri); });
    },
    coLuu: function (khoa) { return Object.prototype.hasOwnProperty.call(bo, khoa); }
  };

  /* ---------- Số bản ghi từng kho ---------- */
  function thongKe() {
    return giaoDich(CFG.KHO, 'readonly', function (s) {
      var kq = {};
      return Promise.all(CFG.KHO.map(function (n) {
        return yc(s[n].count()).then(function (c) { kq[n] = c; });
      })).then(function () { return kq; });
    });
  }

  /* ---------- Xóa dữ liệu của RIÊNG MY WORK ----------
     Chỉ: CSDL "mywork_db" và khóa localStorage bắt đầu "mywork_".
     Cấm hàm xóa sạch toàn bộ localStorage; cấm liệt kê CSDL hoặc bộ nhớ đệm rồi xóa hết. */
  function xoaDuLieuMyWork() {
    return new Promise(function (ok, loi) {
      try { if (_db) _db.close(); } catch (_) { /* bỏ qua */ }
      _db = null; _hua = null;
      var r = indexedDB.deleteDatabase(CFG.DB_TEN);
      r.onsuccess = function () {
        try {
          var cacKhoa = [];
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf(CFG.TIEN_TO) === 0) cacKhoa.push(k);
          }
          cacKhoa.forEach(function (k) { localStorage.removeItem(k); });
        } catch (_) { /* bỏ qua */ }
        bo = {};
        ok();
      };
      r.onerror = function () { loi(r.error || new Error('Không xóa được')); };
      r.onblocked = function () { /* các cửa sổ khác tự đóng kết nối; chờ onsuccess */ };
    });
  }

  MW.db = {
    TAB_ID: TAB_ID, KHO: KHO,
    mo: mo, yc: yc, giaoDich: giaoDich,
    lay: lay, layTatCa: layTatCa, layTheoChiMuc: layTheoChiMuc, dem: dem,
    them: them, ghi: ghi, xoa: xoa, tangBoDem: tangBoDem,
    baoThayDoi: baoThayDoi, thongKe: thongKe, xoaDuLieuMyWork: xoaDuLieuMyWork
  };
  MW.caiDat = caiDat;
})();
