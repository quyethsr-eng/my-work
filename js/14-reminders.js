/* =====================================================================
   MY WORK – 14-reminders.js
   Nhắc việc trong ứng dụng (kiểu 1: đang mở), chuông thông báo, màn hình Thông báo.
   - Tính mốc: hàm thuần MW.nhac.tinhMoc (kiểm thử riêng được).
   - Chống trùng: khóa "loaiDoiTuong|id|ngayMoc|kieu|gio" là khóa chính kho reminders,
     ghi bằng add(); đã có khóa = đã phát (kể cả bởi tab khác) -> bỏ qua.
   - Việc đã xong/hủy/tạm hoãn, loại nhắc đang tắt: không phát và KHÔNG ghi khóa.
   - Chỉ phát mốc trong CUA_SO_NGAY ngày gần nhất; mốc cũ hơn bị bỏ qua.
   - Không hứa nhắc đúng giờ khi ứng dụng đã đóng hoặc chạy nền.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  var CUA_SO_NGAY = 3;
  var TEN_LOAI = { viecDenHan: 'Việc đến hạn', suKien: 'Sự kiện', ngayDangNho: 'Ngày đáng nhớ' };

  /* ---------- Hàm thuần ---------- */
  function dsNgay(a, macDinh) {
    if (!Array.isArray(a)) return macDinh.slice();
    var kq = [];
    a.forEach(function (n) { n = Number(n); if (isFinite(n) && n >= 0 && n <= 365 && Math.floor(n) === n && kq.indexOf(n) < 0) kq.push(n); });
    return kq;
  }
  function dsGio(a) {
    var kq = [];
    (Array.isArray(a) ? a : []).forEach(function (g) { if (MW.laGio(g) && kq.indexOf(g) < 0) kq.push(g); });
    return kq.length ? kq : ['11:00', '16:00'];
  }

  /* du = { hn, gio, nhacBat, gioNhac, viec[], suKien[], ngayNho[] }  ->  [mốc đã đến] */
  function tinhMoc(du) {
    var hn = du.hn, gio = du.gio;
    var bat = du.nhacBat || {};
    var gioNhac = dsGio(du.gioNhac);
    var tu = MW.congNgay(hn, -CUA_SO_NGAY);
    var kq = [];

    function themMoc(m, goc, n, gioRieng) {
      var ngayMoc = MW.congNgay(goc, -n);
      if (ngayMoc < tu || ngayMoc > hn) return;
      var cacGio = n === 0 ? (gioRieng && MW.laGio(gioRieng) ? [gioRieng] : gioNhac) : [gioNhac[0]];
      cacGio.forEach(function (g) {
        if (ngayMoc === hn && g > gio) return;                 // chưa đến giờ
        kq.push({
          khoa: m.loaiDoiTuong + '|' + m.doiTuongId + '|' + ngayMoc + '|' + n + '|' + g,
          loaiNhac: m.loaiNhac, loaiDoiTuong: m.loaiDoiTuong, doiTuongId: m.doiTuongId,
          ngayMoc: ngayMoc, gioMoc: g, kieu: n, ngayGoc: goc,
          tieuDe: m.tieuDe, noiDung: m.noiDung(goc, n), href: m.href
        });
      });
    }

    if (bat.viecDenHan !== false) {
      (du.viec || []).forEach(function (t) {
        if (!t.han || !MW.viec.dangMo(t)) return;
        dsNgay(t.nhacTruoc, [0]).forEach(function (n) {
          themMoc({
            loaiNhac: 'viecDenHan', loaiDoiTuong: 'task', doiTuongId: t.id, href: '#/viec/' + encodeURIComponent(t.id),
            tieuDe: (n === 0 ? 'Việc đến hạn: ' : 'Sắp đến hạn: ') + t.ten,
            noiDung: function (goc, k) { return t.ma + ' · hạn ' + MW.ngayHienThi(goc) + (k ? ' (nhắc trước ' + k + ' ngày)' : ''); }
          }, t.han, n, t.gioHan);
        });
      });
    }
    if (bat.suKien !== false) {
      (du.suKien || []).forEach(function (e) {
        if (!e.ngayBatDau) return;
        var coGio = !e.canNgay && e.gioBatDau;
        dsNgay(e.nhacTruoc, [0]).forEach(function (n) {
          themMoc({
            loaiNhac: 'suKien', loaiDoiTuong: 'event', doiTuongId: e.id, href: '#/su-kien/' + encodeURIComponent(e.id),
            tieuDe: (n === 0 ? 'Sự kiện: ' : 'Sắp diễn ra: ') + e.ten,
            noiDung: function (goc, k) {
              return MW.ngayHienThi(goc) + (coGio ? ' lúc ' + e.gioBatDau : ' (cả ngày)') + (e.diaDiem ? ' · ' + e.diaDiem : '') + (k ? ' (nhắc trước ' + k + ' ngày)' : '');
            }
          }, e.ngayBatDau, n, coGio ? e.gioBatDau : null);
        });
      });
    }
    if (bat.ngayDangNho !== false) {
      var nam = +String(hn).slice(0, 4);
      (du.ngayNho || []).forEach(function (m) {
        // Lần xảy ra năm trước, năm nay, năm sau: để không sót mốc "trước N ngày" của lần kế tiếp
        // và mốc vừa qua của lần vừa xảy ra.
        [nam - 1, nam, nam + 1].forEach(function (y) {
          MW.ngayNho.cacLanTrongNam(m, y).forEach(function (goc) {       // âm lịch: 0, 1 hoặc 2 lần mỗi năm dương
          dsNgay(m.nhacTruoc, [0, 1, 7]).forEach(function (n) {
            themMoc({
              loaiNhac: 'ngayDangNho', loaiDoiTuong: 'memorable', doiTuongId: m.id, href: '#/ngay-nho/' + encodeURIComponent(m.id),
              tieuDe: (n === 0 ? 'Hôm nay là: ' : 'Sắp tới: ') + m.ten,
              noiDung: function (g, k) {
                var ch = MW.ngayNho.chuoiNam(m, g);
                return MW.tenTheoMa(MW.LOAI_NGAY_NHO, m.loai) + ' ngày ' + MW.ngayHienThi(g) + (MW.ngayNho.laAm(m) ? ' (' + MW.ngayNho.nhanNgay(m) + ')' : '') + (ch ? ' · ' + ch : '') + (k ? ' (còn ' + k + ' ngày)' : '');
              }
            }, goc, n, null);
          });
          });
        });
      });
    }
    kq.sort(function (a, b) { return a.khoa < b.khoa ? -1 : a.khoa > b.khoa ? 1 : 0; });
    return kq;
  }

  /* ---------- Ghi mốc mới ---------- */
  // Thử add() khóa mốc. ConstraintError = đã phát -> false. Lỗi khác -> ném (hủy cả giao dịch).
  function themKhoa(kho, bg) {
    return new Promise(function (ok, loi) {
      var rq = kho.add(bg);
      rq.onsuccess = function () { ok(true); };
      rq.onerror = function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        if (rq.error && rq.error.name === 'ConstraintError') ok(false); else loi(rq.error);
      };
    });
  }

  /* ---------- Thông báo hệ thống (v1.1, kiểu "chạy nền") ----------
     Chỉ phát khi: công tắc bật + đã cấp quyền + ứng dụng đang ẩn + tab này vừa ghi khóa mốc mới.
     Gộp một thông báo mỗi lần; tag cố định để hệ thống không hiện hai lần. Không bảo đảm đúng giờ. */
  var TAG_TB = 'mywork_nhac';
  var tieuDeMoi = [];
  function hoTroTB() { return typeof window.Notification === 'function' && !!navigator.serviceWorker && window.isSecureContext !== false; }
  function quyenTB() { return hoTroTB() ? window.Notification.permission : 'khong-ho-tro'; }      // default | granted | denied | khong-ho-tro
  function dangBatTB() { var c = MW.caiDat.get('thongBaoTrinhDuyet'); return !!(c && c.bat); }
  function sanSangTB() { return hoTroTB() && dangBatTB() && window.Notification.permission === 'granted'; }
  function layDangKy() {
    return navigator.serviceWorker.getRegistration().then(function (r) {
      if (!r) throw new Error('Chế độ nền chưa sẵn sàng. Hãy mở ứng dụng qua địa chỉ https của MY WORK rồi thử lại.');
      return r;
    });
  }
  // Xin quyền: CHỈ gọi trong thao tác bấm nút (iPhone, Safari yêu cầu như vậy)
  function xinQuyenTB() {
    if (!hoTroTB()) return Promise.resolve('khong-ho-tro');
    return new Promise(function (ok) {
      var r;
      try { r = window.Notification.requestPermission(ok); } catch (_) { ok(window.Notification.permission); return; }
      if (r && typeof r.then === 'function') r.then(ok, function () { ok(window.Notification.permission); });
    });
  }
  function hienTB(tieuDe, noiDung, tag) {
    return layDangKy().then(function (r) {
      return r.showNotification(tieuDe, { body: noiDung, tag: tag, renotify: true, lang: 'vi', icon: 'icons/icon-192.png', data: { href: '#/thong-bao' } });
    });
  }
  function phatHeThong(dsTieuDe) {
    if (!dsTieuDe.length || !sanSangTB() || document.visibilityState !== 'hidden') return Promise.resolve(false);
    var n = dsTieuDe.length;
    var nd = dsTieuDe.slice(0, 3).join('\n') + (n > 3 ? '\n… và ' + (n - 3) + ' nhắc khác' : '');
    return hienTB('MY WORK: có ' + n + ' nhắc mới', nd, TAG_TB).then(function () { return true; }, function (e) { console.warn('[MY WORK] thông báo hệ thống', e); return false; });
  }
  function guiThuTB() {
    if (quyenTB() !== 'granted') return Promise.reject(new Error('Chưa được cấp quyền thông báo.'));
    return hienTB('MY WORK: thông báo thử', 'Nếu bạn thấy dòng này, thông báo hệ thống đang hoạt động. Thông báo thật chỉ gửi khi ứng dụng đang ẩn.', TAG_TB + '_thu');
  }
  // Bấm vào thông báo: sw.js nhắn về để mở đúng màn hình
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data;
      if (d && d.loai === 'MO_MAN_HINH' && typeof d.href === 'string' && /^#\/[a-z0-9\-\/%]*$/i.test(d.href)) location.hash = d.href;
    });
  }

  var dang = null;
  function kiemTra() {
    if (dang) return dang;
    // v1.1: tạo các lượt việc định kỳ đến hạn TRƯỚC khi tính mốc nhắc (không chờ hộp hỏi bù)
    dang = Promise.resolve().then(function () { return MW.dinhKy ? MW.dinhKy.chay() : 0; }).then(function () {
      var hn = MW.homNayISO(), gio = MW.gioHienTai();
      return Promise.all([MW.viec.tai(), MW.suKien.tai(), MW.ngayNho.tai(),
        MW.db.giaoDich('reminders', 'readonly', function (s) { return MW.db.yc(s.reminders.getAllKeys()); })])
        .then(function (kq) {
          var da = {};
          kq[3].forEach(function (k) { da[k] = 1; });
          var moc = tinhMoc({ hn: hn, gio: gio, nhacBat: MW.caiDat.get('nhacBat'), gioNhac: MW.caiDat.get('gioNhac'),
            viec: kq[0].viec, suKien: kq[1].sk, ngayNho: kq[2] }).filter(function (m) { return !da[m.khoa]; });
          if (!moc.length) return 0;
          // L02 (YC 4.5): cùng đối tượng, cùng ngày mốc, cùng kiểu mà nhiều giờ đều lỡ: chỉ phát giờ muộn nhất, các giờ sớm ghi boQua
          var muon = {};
          moc.forEach(function (m) {
            var nhom = m.loaiDoiTuong + '|' + m.doiTuongId + '|' + m.ngayMoc + '|' + m.kieu;
            if (!muon[nhom] || m.gioMoc > muon[nhom]) muon[nhom] = m.gioMoc;
          });
          var moi = 0;
          tieuDeMoi = [];
          return MW.db.giaoDich(['reminders', 'notifications'], 'readwrite', function (s) {
            var p = Promise.resolve();
            moc.forEach(function (m) {
              p = p.then(function () {
                var luc = Date.now();
                var som = m.gioMoc < muon[m.loaiDoiTuong + '|' + m.doiTuongId + '|' + m.ngayMoc + '|' + m.kieu];
                return themKhoa(s.reminders, { khoa: m.khoa, luc: luc, boQua: som ? 1 : 0 }).then(function (duoc) {
                  if (!duoc || som) return null;
                  moi++; tieuDeMoi.push(m.tieuDe);
                  return MW.db.yc(s.notifications.add({
                    id: MW.taoId(), tieuDe: m.tieuDe, noiDung: m.noiDung, loaiDoiTuong: m.loaiDoiTuong, doiTuongId: m.doiTuongId,
                    loaiNhac: m.loaiNhac, khoa: m.khoa, ngayMoc: m.ngayMoc, gioMoc: m.gioMoc, href: m.href, luc: luc, daDoc: 0
                  }));
                });
              });
            });
            return p;
          }).then(function () { return moi; });
        });
    }).then(function (n) {
      dang = null;
      if (n > 0) {
        ui.toast('Có ' + n + ' nhắc mới. Bấm chuông để xem.', { ms: 6000 });
        MW.bus.emit('thongBaoMoi', n);
        phatHeThong(tieuDeMoi.slice());
      }
      return capNhatChuong().then(function () { return n; });
    }, function (e) {
      dang = null;
      console.error('[MY WORK] kiểm tra nhắc', e);       // không làm phiền người dùng; thử lại ở nhịp sau
      return 0;
    });
    return dang;
  }

  /* ---------- Chuông ---------- */
  var nutChuong = null, soChuaDoc = null;
  function bieuTuongChuong() {
    var s = h('span', { class: 'bt-svg', 'aria-hidden': 'true' });
    s.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
    return s;
  }
  function dungChuong() {
    if (nutChuong) return;
    var vung = document.getElementById('hanhDongTren');
    if (!vung) return;
    nutChuong = h('a', { class: 'nut nut-vuong chuong', href: '#/thong-bao', id: 'nutChuong' },
      bieuTuongChuong(), h('span', { class: 'chuong-so', id: 'chuongSo', hidden: true, 'aria-hidden': 'true' }));
    vung.insertBefore(nutChuong, vung.firstChild);
    capNhatChuong();
  }
  function demChuaDoc() {
    return MW.db.giaoDich('notifications', 'readonly', function (s) { return MW.db.yc(s.notifications.index('daDoc').count(0)); });
  }
  function capNhatChuong() {
    return demChuaDoc().then(function (n) {
      soChuaDoc = n;
      if (!nutChuong) return n;
      var so = nutChuong.querySelector('.chuong-so');
      so.hidden = n === 0;
      so.textContent = n > 99 ? '99+' : String(n);
      nutChuong.setAttribute('aria-label', n ? 'Thông báo, ' + n + ' chưa đọc' : 'Thông báo, không có thông báo mới');
      return n;
    }).catch(function (e) { console.error('[MY WORK] chuông', e); return 0; });
  }

  /* ---------- Màn hình Thông báo ---------- */
  var TOI_DA = 300;
  function nhanNgay(iso, hn) {
    if (iso === hn) return 'Hôm nay';
    if (iso === MW.congNgay(hn, -1)) return 'Hôm qua';
    return MW.ngayDayDu(iso);
  }
  function danhDauDaDoc(ids) {
    return MW.db.giaoDich('notifications', 'readwrite', function (s) {
      var xs = ids ? Promise.all(ids.map(function (id) { return MW.db.yc(s.notifications.get(id)); })) : MW.db.yc(s.notifications.index('daDoc').getAll(0));
      return xs.then(function (ds) {
        return Promise.all(ds.filter(function (n) { return n && n.daDoc !== 1; }).map(function (n) {
          n.daDoc = 1; return MW.db.yc(s.notifications.put(n));
        }));
      });
    }).then(capNhatChuong);
  }

  function veThongBao(vung) {
    var nutDoc = h('button', { type: 'button', class: 'nut', text: 'Đánh dấu đã đọc', onclick: function () {
      danhDauDaDoc(null).then(function () { ve(); }).catch(function (e) { ui.toast(MW.loiChu(e, 'Đánh dấu đã đọc'), { loai: 'loi' }); });
    } });
    vung.appendChild(ui.tieuDe('Thông báo', { quayLai: 'them', nut: nutDoc }));
    var goc = h('div', { class: 'tb' });
    vung.appendChild(goc);

    function ve() {
      return MW.db.layTatCa('notifications').then(function (ds) {
        MW.xoaCon(goc);
        var hn = MW.homNayISO();
        ds.sort(function (a, b) {
          var ka = (a.ngayMoc || '') + (a.gioMoc || ''), kb = (b.ngayMoc || '') + (b.gioMoc || '');
          return ka < kb ? 1 : ka > kb ? -1 : (b.luc || 0) - (a.luc || 0);
        });
        var chua = ds.filter(function (n) { return n.daDoc !== 1; }).length;
        nutDoc.disabled = chua === 0;
        if (!ds.length) {
          goc.appendChild(ui.trangThaiTrong('Chưa có thông báo nào', 'Khi việc, sự kiện hoặc ngày đáng nhớ đến mốc nhắc và bạn đang mở ứng dụng, thông báo sẽ hiện ở đây.'));
        } else {
          goc.appendChild(h('p', { class: 'phu nho', text: chua ? chua + ' chưa đọc · ' + ds.length + ' thông báo' : 'Đã đọc hết · ' + ds.length + ' thông báo' }));
          var hien = ds.slice(0, TOI_DA), nhom = null, ul = null, ngayTruoc = null;
          hien.forEach(function (n) {
            var ng = n.ngayMoc || MW.thoiDiemHienThi(n.luc).slice(6);
            if (ng !== ngayTruoc) {
              ngayTruoc = ng;
              nhom = h('section', { class: 'the tb-nhom' }, h('h2', { text: n.ngayMoc ? nhanNgay(n.ngayMoc, hn) : 'Khác' }));
              ul = h('ul', { class: 'tb-ds' });
              nhom.appendChild(ul);
              goc.appendChild(nhom);
            }
            var chuaDoc = n.daDoc !== 1;
            var a = h('a', { class: 'tb-dong' + (chuaDoc ? ' tb-chua-doc' : ''), href: n.href || '#/thong-bao' },
              h('span', { class: 'tb-cham', 'aria-hidden': 'true' }, chuaDoc ? '●' : '○'),
              h('span', { class: 'tb-nd' },
                h('strong', { text: n.tieuDe }),
                h('span', { class: 'phu nho', text: n.noiDung || '' }),
                h('span', { class: 'phu nho', text: (n.gioMoc ? 'Mốc ' + n.gioMoc : '') + (chuaDoc ? ' · chưa đọc' : ' · đã đọc') })));
            a.addEventListener('click', function () { if (chuaDoc) danhDauDaDoc([n.id]).catch(function (e) { console.error(e); }); });
            ul.appendChild(h('li', null, a));
          });
          if (ds.length > TOI_DA) goc.appendChild(h('p', { class: 'phu nho can-giua', text: 'Chỉ hiện ' + TOI_DA + ' thông báo mới nhất.' }));
        }
        goc.appendChild(h('p', { class: 'phu nho', text: 'Nhắc chỉ hiện khi bạn đang mở MY WORK. Khi ứng dụng đã đóng hoặc chạy nền (nhất là trên iPhone) sẽ không có nhắc đúng giờ; mở lại sẽ có tóm tắt các nhắc đã đến trong ' + CUA_SO_NGAY + ' ngày gần nhất. Xem mục Hướng dẫn để đặt lời nhắc 11:00 và 16:00 trong ứng dụng Lời nhắc của iPhone.' }));
      }).catch(function (e) {
        MW.xoaCon(goc);
        goc.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được thông báo' }), h('p', { text: MW.loiChu(e, 'Đọc thông báo') })));
      });
    }
    var lam = function () { ve(); };
    MW.bus.on('thongBaoMoi', lam); MW.bus.on('lamMoiDuLieu', lam);
    return ve().then(function () { return function () { MW.bus.off('thongBaoMoi', lam); MW.bus.off('lamMoiDuLieu', lam); }; });
  }

  /* ---------- Nối vào vòng đời ứng dụng ---------- */
  MW.bus.on('moApp', function () { dungChuong(); kiemTra(); });
  MW.bus.on('quayLai', function () { kiemTra(); });
  MW.bus.on('nhip60', function () { kiemTra(); });
  MW.bus.on('nhipNen', function () { if (sanSangTB()) kiemTra(); });      // đang ẩn: chỉ kiểm nhắc khi đã bật thông báo hệ thống
  MW.bus.on('caiDatDoi', function () { kiemTra(); });
  MW.bus.on('lamMoiDuLieu', function () { capNhatChuong(); });

  ui.dangKy({ id: 'thong-bao', ten: 'Thông báo', bieuTuong: '🔔', vung: 'them', thuTu: 10, moTa: 'Các nhắc đã đến', ve: veThongBao });

  MW.thongBaoHT = { hoTro: hoTroTB, quyen: quyenTB, dangBat: dangBatTB, sanSang: sanSangTB, xinQuyen: xinQuyenTB, guiThu: guiThuTB, phat: phatHeThong, TAG: TAG_TB };
  MW.nhac = { tinhMoc: tinhMoc, kiemTra: kiemTra, capNhatChuong: capNhatChuong, CUA_SO_NGAY: CUA_SO_NGAY, TEN_LOAI: TEN_LOAI };
})();
