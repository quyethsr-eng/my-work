/* =====================================================================
   MY WORK – 99-app.js
   Khởi động; đăng ký Service Worker; nút Cập nhật (không tự cập nhật);
   dải hướng dẫn iPhone; làm mới khi tab khác đổi dữ liệu.
   Nạp CUỐI CÙNG.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, CFG = MW.CFG;

  var reg = null, dangCho = null, trangThaiSW = 'chua-ho-tro';
  var coControllerLucDau = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  var tuYeuCauCapNhat = false, daTaiLai = false;

  /* ---------- PWA ---------- */
  function hienNutCapNhat() {
    var n = document.getElementById('nutCapNhat');
    if (n) n.hidden = false;
    var m = ui.manHienTai();
    var dangGo = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (m && (m.id === 'them' || m.id === 'cai-dat') && !dangGo) ui.lamMoi();
  }
  function capNhat() {
    if (!dangCho) return;
    if (ui.coFormChuaLuu()) {
      ui.thongBao('Hãy lưu hoặc bỏ phần đang nhập', 'Đang có biểu mẫu chưa lưu. Hãy lưu hoặc bỏ nó trước, rồi bấm Cập nhật lại để không mất dữ liệu đang nhập.');
      return;
    }
    tuYeuCauCapNhat = true;
    dangCho.postMessage({ loai: 'SKIP_WAITING' });
  }
  function kiemTra() {
    if (!navigator.serviceWorker) return Promise.resolve(false);
    // register() có thể chưa trả lời (hàng đợi việc của Service Worker): lấy đăng ký sẵn có
    var lay = reg ? Promise.resolve(reg) : navigator.serviceWorker.getRegistration();
    return lay.then(function (r) {
      if (!r) return false;
      reg = r;
      return r.update().catch(function () { /* mất mạng: bỏ qua */ }).then(function () {
        return new Promise(function (ok) {
          var n = 0;
          (function hoi() {
            if (reg.waiting && navigator.serviceWorker.controller) { dangCho = reg.waiting; hienNutCapNhat(); ok(true); return; }
            if (dangCho) { ok(true); return; }
            n++;
            // update() có thể trả lời trước khi bản mới bắt đầu cài: chờ ~1,5 giây rồi mới kết luận "không có"
            if ((!reg.installing && n > 5) || n > 40) { ok(false); return; }
            setTimeout(hoi, 300);
          })();
        });
      });
    });
  }
  MW.pwa = {
    coBanMoi: function () { return !!dangCho; },
    capNhat: capNhat, kiemTra: kiemTra,
    trangThai: function () { return trangThaiSW; }
  };

  function dangKySW() {
    if (!MW.coTheDangKySW()) { trangThaiSW = 'chua-ho-tro'; return; }
    trangThaiSW = 'dang-cai';
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!coControllerLucDau) { coControllerLucDau = true; trangThaiSW = 'san-sang'; return; }   // lần cài đầu: chưa cần tải lại
      if (daTaiLai) return;
      var dangGo = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (tuYeuCauCapNhat || (!ui.coFormChuaLuu() && !dangGo)) { daTaiLai = true; location.reload(); return; }
      // Tab khác đã cập nhật nhưng tab này đang nhập dở: không tự tải lại
      ui.dai.dat('tai-lai', h('div', { class: 'dai-tin dai-canh-bao' },
        h('span', { text: 'MY WORK vừa được cập nhật ở cửa sổ khác. Hãy lưu phần đang nhập rồi tải lại trang.' }),
        h('button', { type: 'button', class: 'nut', text: 'Tải lại', onclick: function () { daTaiLai = true; location.reload(); } })));
    });
    navigator.serviceWorker.register('sw.js').then(function (r) {
      reg = r;
      if (navigator.serviceWorker.controller) trangThaiSW = 'san-sang';
      else if (r.active) trangThaiSW = 'san-sang';
      if (r.waiting && navigator.serviceWorker.controller) { dangCho = r.waiting; hienNutCapNhat(); }
      r.addEventListener('updatefound', function () {
        var moi = r.installing;
        if (!moi) return;
        moi.addEventListener('statechange', function () {
          if (moi.state === 'installed' && navigator.serviceWorker.controller) { dangCho = moi; hienNutCapNhat(); }
        });
      });
      return r.update();
    }).catch(function (e) { trangThaiSW = 'chua-ho-tro'; console.warn('[MY WORK] Service Worker:', e); });
  }

  /* ---------- Dải hướng dẫn trên iPhone/iPad khi chưa chạy từ màn hình chính ---------- */
  function laIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function laManHinhChinh() {
    return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function daiIOS() {
    if (!laIOS() || laManHinhChinh()) return;
    ui.dai.dat('ios', h('div', { class: 'dai-tin dai-canh-bao' },
      h('span', { text: 'Bạn đang mở trong Safari: dữ liệu ở đây tách biệt với bản đã cài lên màn hình chính. Hãy cài trước khi nhập dữ liệu.' }),
      h('a', { class: 'nut', href: '#/huong-dan', text: 'Xem hướng dẫn' })));
    if (!MW.caiDat.get('daXemHuongDanCai')) {
      var ct = h('div', null,
        h('p', { text: 'Hãy cài MY WORK lên màn hình chính TRƯỚC khi nhập dữ liệu: bấm Chia sẻ → "Thêm vào Màn hình chính". Chỉ dùng biểu tượng đó.' }),
        h('p', { class: 'phu', text: 'Bản mở trong Safari và bản đã cài là hai kho dữ liệu riêng. Nhắc lúc ứng dụng đóng: tạo lời nhắc lặp hằng ngày 11:00 và 16:00 trong ứng dụng Lời nhắc của iPhone.' }));
      ui.hop({ tieuDe: 'Cài lên màn hình chính', noiDung: ct, nut: [{ ma: 'ok', ten: 'Đã hiểu', loai: 'chinh' }] }).then(function () {
        MW.caiDat.set('daXemHuongDanCai', true).catch(function () { /* bỏ qua */ });
      });
    }
  }

  /* ---------- Lỗi nghiêm trọng khi mở dữ liệu: báo, KHÔNG ghi gì ---------- */
  function hienLoiDuLieu(tieu, nd, nutThuLai) {
    var vung = document.getElementById('noiDung');
    document.getElementById('dieuHuong').hidden = true;
    MW.xoaCon(vung);
    vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' },
      h('h2', { text: tieu }), h('p', { text: nd }),
      h('p', { class: 'phu', text: 'MY WORK đã dừng lại và không ghi gì vào dữ liệu của bạn.' }),
      nutThuLai ? h('button', { type: 'button', class: 'nut nut-chinh', text: 'Thử lại', onclick: function () { location.reload(); } }) : null));
  }

  /* ---------- Khởi động ---------- */
  function khoiDong() {
    MW.db.mo().then(function () { return MW.caiDat.tai(); }).then(function () {
      var pb = MW.caiDat.get('phienBanDuLieu');
      if (typeof pb === 'number' && pb > CFG.PHIEN_BAN_DU_LIEU) {
        hienLoiDuLieu('Cần cập nhật ứng dụng', 'Dữ liệu trên máy này thuộc phiên bản mới hơn bản MY WORK đang chạy. Hãy cập nhật hoặc tải lại ứng dụng, đừng nhập thêm dữ liệu ở bản cũ.', true);
        return null;
      }
      return (MW.caiDat.coLuu('phienBanDuLieu') && pb >= CFG.PHIEN_BAN_DU_LIEU) ? true : MW.caiDat.set('phienBanDuLieu', CFG.PHIEN_BAN_DU_LIEU).then(function () { return true; });
    }).then(function (ok) {
      if (!ok) return;
      var cd = MW.caiDat.get('chuDe');
      if (cd) ui.chuDe.dat(cd);
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) { /* bỏ qua */ }
      ui.khoiTao();
      var pb = document.getElementById('phienBan');
      if (pb) pb.textContent = 'v' + CFG.PHIEN_BAN_HIEN_THI;
      document.getElementById('nutCapNhat').addEventListener('click', capNhat);
      dangKySW();
      daiIOS();
      if (MW.giongNoi) MW.giongNoi.khoiTao();
      MW.bus.emit('moApp');
    }).catch(function (e) {
      console.error('[MY WORK] khởi động', e);
      hienLoiDuLieu('Chưa đọc được dữ liệu', 'Không mở được nơi lưu dữ liệu của MY WORK trên trình duyệt này (có thể đang ở chế độ riêng tư, hoặc bộ nhớ đầy). Dữ liệu cũ, nếu có, vẫn còn nguyên.', true);
    });
  }

  /* ---------- Sự kiện chung ---------- */
  MW.bus.on('csdlPhienBanMoi', function () {
    ui.dai.dat('csdl', h('div', { class: 'dai-tin dai-canh-bao' },
      h('span', { text: 'Có phiên bản MY WORK mới ở cửa sổ khác. Hãy lưu phần đang nhập rồi tải lại trang.' }),
      h('button', { type: 'button', class: 'nut', text: 'Tải lại', onclick: function () { location.reload(); } })));
  });
  MW.bus.on('csdlBiChan', function () { ui.toast('Hãy đóng các cửa sổ MY WORK khác để hoàn tất cập nhật.', { loai: 'loi' }); });

  var hen = null;
  MW.bus.on('duLieuTabKhac', function (m) {
    // Tab khác chỉ vừa phát nhắc (kho reminders/notifications): chỉ làm mới chuông, không báo ồn
    if (m && Array.isArray(m.kho) && m.kho.length && m.kho.every(function (k) { return k === 'reminders' || k === 'notifications'; })) {
      MW.bus.emit('lamMoiDuLieu');
      return;
    }
    clearTimeout(hen);
    hen = setTimeout(function () {
      var dangGo = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      MW.caiDat.tai().then(function () {
        var cd = MW.caiDat.get('chuDe');
        if (cd && cd !== ui.chuDe.hienTai()) ui.chuDe.dat(cd);
        if (ui.coFormChuaLuu()) {
          ui.toast('MY WORK đang mở ở cửa sổ khác và dữ liệu vừa thay đổi. Hãy lưu hoặc bỏ phần đang nhập rồi tải lại trang trước khi sửa.', { loai: 'loi' });
        } else if (dangGo) {
          ui.toast('Dữ liệu vừa được cập nhật từ cửa sổ khác. Xong phần đang nhập, hãy mở lại màn hình để thấy bản mới.');
        } else {
          ui.lamMoi(); ui.toast('Dữ liệu vừa được cập nhật từ cửa sổ khác.');
        }
        MW.bus.emit('lamMoiDuLieu');
      }).catch(function (e) { console.error(e); });
    }, 300);
  });

  var lanCuoiKiem = 0;
  function quayLai() {
    if (document.visibilityState === 'hidden') return;
    var bay = Date.now();
    if (reg && bay - lanCuoiKiem > 60000) { lanCuoiKiem = bay; reg.update().catch(function () { /* bỏ qua */ }); }
    MW.bus.emit('quayLai');
  }
  document.addEventListener('visibilitychange', quayLai);
  window.addEventListener('focus', quayLai);
  // Đang hiện: nhịp 'nhip60' (cập nhật màn hình + kiểm nhắc). Đang ẩn: chỉ nhịp 'nhipNen' (chỉ kiểm nhắc để phát thông báo hệ thống, nếu người dùng đã bật).
  setInterval(function () { MW.bus.emit(document.visibilityState === 'hidden' ? 'nhipNen' : 'nhip60'); }, 60000);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', khoiDong); else khoiDong();
})();
