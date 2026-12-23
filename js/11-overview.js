/* =====================================================================
   MY WORK – 11-overview.js
   Màn hình Tổng quan: ngày/thứ, 4 con số, Quá hạn, Hôm nay, Khẩn cấp,
   Sắp đến hạn, lịch 7 ngày, mới cập nhật, thêm nhanh, hoàn thành 1 chạm, dời hạn.
   Các luồng sau thêm khối bằng MW.tongQuan.dangKyKhoi / nguonLich.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  var khoiNgoai = [];      // { id, ten, thuTu, tai(ctx) -> Promise<{dem, node}|null> }
  var nguonLich = [];      // fn(ngayISO, ctx) -> [{ nhan, href }]  (sự kiện, ngày đáng nhớ… của luồng sau)
  var chuanBiLich = [];    // fn() -> Promise: nạp dữ liệu cho nguonLich trước mỗi lần vẽ
  MW.tongQuan = {
    dangKyKhoi: function (k) { khoiNgoai.push(k); },
    dangKyNguonLich: function (fn, chuanBi) { nguonLich.push(fn); if (chuanBi) chuanBiLich.push(chuanBi); }
  };

  var MQ = window.matchMedia ? window.matchMedia('(min-width: 900px)') : { matches: false };
  var THU_NGAN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  /* ---------- Biểu đồ (SVG tự vẽ, không thư viện) ---------- */
  function mauAnToan(m, mac) { return typeof m === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(m) ? m : mac; }
  function veBieuDo(d) {
    var dem = {}, tong = 0;
    MW.danhMuc.trangThai().forEach(function (z) { dem[z.ma] = 0; });
    var theoNhom = {};
    d.viec.forEach(function (t) {
      if (dem[t.trangThai] === undefined) return;
      dem[t.trangThai]++; tong++;
      if (t.trangThai === 'huy_bo' || t.trangThai === 'hoan_thanh') return;
      var k = t.nhomId && d.nhomMap[t.nhomId] ? t.nhomId : '_none';
      theoNhom[k] = (theoNhom[k] || 0) + 1;
    });
    if (!tong) return null;
    /* Vòng tròn theo trạng thái: chu vi 100 để stroke-dasharray bằng đúng phần trăm */
    var svg = '<svg viewBox="0 0 42 42" class="bd-vong" role="img" aria-label="Biểu đồ vòng: số việc theo trạng thái, tổng ' + tong + ' việc"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--mau-vien)" stroke-width="6"/>';
    var off = 25;
    MW.danhMuc.trangThai().forEach(function (z) {
      var p = dem[z.ma] * 100 / tong;
      if (!p) return;
      svg += '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + MW.danhMuc.mau('trangThai', z.ma) + '" style="stroke:' + MW.danhMuc.mau('trangThai', z.ma) + '" stroke-width="6" stroke-dasharray="' + p.toFixed(3) + ' ' + (100 - p).toFixed(3) + '" stroke-dashoffset="' + off.toFixed(3) + '"/>';
      off -= p;
    });
    svg += '<text x="21" y="21.5" text-anchor="middle" class="bd-so">' + tong + '</text><text x="21" y="27" text-anchor="middle" class="bd-nhan">việc</text></svg>';
    var vong = h('div', { class: 'bd-hinh' });
    vong.innerHTML = svg;
    var chuThich = h('ul', { class: 'bd-chu-thich' });
    MW.danhMuc.trangThai().forEach(function (z) {
      if (!dem[z.ma]) return;
      chuThich.appendChild(h('li', null, h('span', { class: 'cham-mau', style: 'background:' + MW.danhMuc.mau('trangThai', z.ma), 'aria-hidden': 'true' }),
        h('span', { class: 'bd-ten', text: z.ten }), h('strong', { text: String(dem[z.ma]) }),
        h('span', { class: 'phu nho', text: Math.round(dem[z.ma] * 100 / tong) + '%' })));
    });
    var khoiVong = h('div', { class: 'bd-hang' }, vong, chuThich);

    /* Cột ngang: việc chưa xong theo nhóm */
    var dsN = Object.keys(theoNhom).map(function (k) {
      var g = k === '_none' ? null : d.nhomMap[k];
      return { ten: g ? g.ten : 'Chưa phân nhóm', mau: mauAnToan(g && g.mau, '#64748b'), n: theoNhom[k] };
    }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
    var node = h('div', { class: 'bd' }, h('h3', { class: 'bd-tieu-de', text: 'Việc theo trạng thái' }), khoiVong);
    if (dsN.length) {
      var max = dsN[0].n, ul = h('ul', { class: 'bd-cot' });
      dsN.forEach(function (x) {
        var thanh = h('span', { class: 'bd-thanh' }, h('span', { class: 'bd-thanh-do', style: 'width:' + Math.max(4, Math.round(x.n * 100 / max)) + '%;background:' + x.mau }));
        ul.appendChild(h('li', null, h('span', { class: 'bd-ten', text: x.ten }), thanh, h('strong', { text: String(x.n) })));
      });
      node.appendChild(h('h3', { class: 'bd-tieu-de', text: 'Việc chưa xong theo nhóm' }));
      node.appendChild(ul);
    }
    return node;
  }

  function veTongQuan(vung) {
    var goc = h('div', { class: 'tq' });
    var homNayVe = MW.homNayISO();
    vung.appendChild(goc);

    function ve() {
      return MW.viec.tai().then(function (d) {
        return Promise.all(chuanBiLich.map(function (f) { return Promise.resolve().then(f).catch(function (e) { console.error(e); }); })).then(function () { return d; });
      }).then(function (d) {
        var hn = d.hn;
        var nguong = MW.caiDat.get('nguongSapDenHan') || 3;
        var k = MW.viec.phanKhoi(d.viec, hn, nguong);
        homNayVe = hn;
        MW.xoaCon(goc);
        var may = MQ.matches;

        /* Đầu trang: ngày, lời chào, thêm nhanh */
        var ten = (MW.caiDat.get('tenHienThi') || '').trim();
        goc.appendChild(h('div', { class: 'tq-dau' },
          h('div', null, h('h1', { text: 'Tổng quan' }),
            h('p', { class: 'phu tq-ngay', text: MW.ngayDayDu(hn) + (ten ? ' · Chào ' + ten : '') })),
          h('a', { class: 'nut nut-chinh tq-them-may', href: '#/viec/moi', text: '+ Thêm việc' })));
        var oNhanh = h('input', { type: 'text', class: 'o-nhap', id: 'tq-nhanh', autocomplete: 'off', placeholder: 'Thêm nhanh: gõ tên việc rồi bấm Enter', 'aria-label': 'Thêm nhanh: tên việc' });
        var loiNhanh = h('div', { class: 'loi-dong', id: 'tq-nhanh-loi', role: 'alert' });
        oNhanh.setAttribute('aria-describedby', 'tq-nhanh-loi');
        var dangThem = false;
        var them = function () {
          if (dangThem) return;
          var v = oNhanh.value;
          dangThem = true;
          MW.viec.themNhanh(v).then(function (t) {
            ui.toast('Đã thêm ' + t.ma);
            ui.datLoi(oNhanh, '');
            return ve().then(function () { var o = document.getElementById('tq-nhanh'); if (o) o.focus(); });
          }).catch(function (e) {
            if (e && /^Hãy nhập|^Tên việc/.test(e.message || '')) { ui.datLoi(oNhanh, e.message); oNhanh.focus(); }
            else ui.toast(MW.loiChu(e, 'Thêm việc'), { loai: 'loi' });
          }).then(function () { dangThem = false; });
        };
        oNhanh.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); them(); } });
        goc.appendChild(h('div', { class: 'tq-nhanh' }, h('div', { class: 'tq-nhanh-o' }, oNhanh, loiNhanh),
          h('button', { type: 'button', class: 'nut nut-chinh', text: 'Thêm', onclick: them })));

        if (MW.saoChep) goc.appendChild(h('div', { class: 'tq-cong-cu' }, MW.saoChep.nut()));   // v1.3.1: sao chép việc để dán Zalo

        /* Bốn con số (khớp đúng các khối bên dưới) */
        var so = function (n, nhan, lop) { return h('li', { class: 'tq-so ' + lop }, h('strong', { text: String(n) }), h('span', { text: nhan })); };
        goc.appendChild(h('ul', { class: 'tq-cac-so', 'aria-label': 'Các con số tổng quan' },
          so(k.quaHan.length, 'Quá hạn', k.quaHan.length ? 'tq-so-loi' : ''), so(k.homNay.length, 'Hôm nay', ''),
          so(k.sapDen.length, 'Sắp đến hạn', ''), so(k.dangLam, MW.danhMuc.ten('trangThai', 'dang_thuc_hien'), '')));

        /* Nhắc sao lưu (chỉ khi đã có màn hình Sao lưu để bấm vào) */
        if (ui.coManHinh('sao-luu') && MW.caiDat.get('nhacBat').saoLuu !== false && d.viec.length) {
          var gan = MW.caiDat.get('saoLuuGanNhat'), nguongSl = MW.caiDat.get('nhacSaoLuuSauNgay') || 7, msg = '';
          if (!gan) msg = 'Bạn chưa sao lưu lần nào. Dữ liệu chỉ nằm trên thiết bị này.';
          else { var n = MW.soNgayGiua(String(gan).slice(0, 10), hn); if (n >= nguongSl) msg = 'Đã ' + n + ' ngày chưa sao lưu.'; }
          if (msg) goc.appendChild(h('div', { class: 'canh-bao tq-saoluu' }, h('span', { text: '⚠ Nhắc sao lưu: ' + msg + ' ' }), h('a', { href: '#/sao-luu', text: 'Sao lưu ngay' })));
        }

        var opt = { hn: hn, nhomMap: d.nhomMap, khiXong: ve };
        var optDoi = Object.assign({}, opt, { hienDoi: true });
        var khoi = [];
        var dsViec = function (ds, o) { var ul = h('ul', { class: 'ds-viec' }); ds.forEach(function (t) { ul.appendChild(MW.viec.dongViec(t, o)); }); return ul; };
        khoi.push({ id: 'qua-han', ten: '⚠ Quá hạn', thuTu: 10, dem: k.quaHan.length, mo: true, node: k.quaHan.length ? dsViec(k.quaHan, optDoi) : null });
        khoi.push({ id: 'tam-hoan', ten: '⏸ Tạm hoãn, đã qua hạn', thuTu: 15, dem: k.tamHoanQuaHan.length, mo: false, node: k.tamHoanQuaHan.length ? dsViec(k.tamHoanQuaHan, opt) : null });
        khoi.push({ id: 'hom-nay', ten: 'Hôm nay', thuTu: 20, dem: k.homNay.length, mo: true, node: k.homNay.length ? dsViec(k.homNay, opt) : null });
        khoi.push({ id: 'khan-cap', ten: '‼ ' + MW.danhMuc.ten('uuTien', 'khan_cap'), thuTu: 30, dem: k.khanCap.length, mo: false, node: k.khanCap.length ? dsViec(k.khanCap, opt) : null });
        khoi.push({ id: 'sap-den', ten: 'Sắp đến hạn · ' + nguong + ' ngày tới', thuTu: 40, dem: k.sapDen.length, mo: false, node: k.sapDen.length ? dsViec(k.sapDen, opt) : null });

        /* Lịch 7 ngày: hạn việc + (luồng sau) sự kiện, ngày đáng nhớ */
        var coLich = false, ul7 = h('ul', { class: 'tq-lich' });
        for (var i = 0; i < 7; i++) {
          var ng = MW.congNgay(hn, i), muc = [];
          d.viec.forEach(function (t) { if (t.han === ng && MW.viec.dangMo(t)) muc.push({ nhan: t.ma + ' ' + t.ten, href: '#/viec/' + encodeURIComponent(t.id), loai: 'viec' }); });
          nguonLich.forEach(function (fn) { try { (fn(ng, d) || []).forEach(function (m) { muc.push(m); }); } catch (e) { console.error(e); } });
          if (muc.length) coLich = true;
          var ds = h('ul', { class: 'tq-lich-muc' });
          muc.forEach(function (m) { ds.appendChild(h('li', null, h('a', { href: m.href || '#', text: (m.loai === 'viec' ? '☐ ' : '▪ ') + m.nhan }))); });
          ul7.appendChild(h('li', { class: 'tq-lich-ngay' + (i === 0 ? ' la-hom-nay' : '') },
            h('span', { class: 'tq-lich-thu', text: (i === 0 ? 'Hôm nay' : THU_NGAN[new Date(+ng.slice(0, 4), +ng.slice(5, 7) - 1, +ng.slice(8, 10)).getDay()] + ' ' + ng.slice(8, 10) + '/' + ng.slice(5, 7)) }),
            muc.length ? ds : h('span', { class: 'phu nho', text: 'Không có gì' })));
        }
        var dai7 = h('div', { class: 'tq-dai7' });
        for (var j = 0; j < 7; j++) {
          var ng7 = MW.congNgay(hn, j), co = 0;
          d.viec.forEach(function (t) { if (t.han === ng7 && MW.viec.dangMo(t)) co++; });
          nguonLich.forEach(function (fn) { try { co += (fn(ng7, d) || []).length; } catch (e) { /* đã ghi lỗi ở vòng trên */ } });
          var thu7 = THU_NGAN[new Date(+ng7.slice(0, 4), +ng7.slice(5, 7) - 1, +ng7.slice(8, 10)).getDay()];
          dai7.appendChild(h('a', { href: '#/lich', class: 'tq-ngay-o' + (j === 0 ? ' la-hom-nay' : '') + (co ? ' co-muc' : ''), 'aria-label': (j === 0 ? 'Hôm nay, ' : '') + thu7 + ' ' + ng7.slice(8, 10) + '/' + ng7.slice(5, 7) + (co ? ', ' + co + ' mục' : ', không có gì') },
            h('span', { class: 'tq-ngay-thu', text: thu7 }), h('strong', { text: String(+ng7.slice(8, 10)) })));
        }
        var node7 = h('div', { class: 'tq-lich7' }, dai7, coLich ? ul7 : null);
        khoi.push({ id: 'lich-7', ten: 'Lịch 7 ngày tới', thuTu: 50, dem: coLich ? 1 : 0, demHien: false, mo: true, node: node7 });

        var bd = veBieuDo(d);
        khoi.push({ id: 'bieu-do', ten: 'Biểu đồ', thuTu: 45, dem: bd ? 1 : 0, demHien: false, mo: true, node: bd });

        var moi = d.viec.slice().sort(function (a, b) { return b.ngayCapNhat - a.ngayCapNhat; }).slice(0, 5);
        khoi.push({ id: 'moi-cap-nhat', ten: 'Mới cập nhật', thuTu: 90, dem: moi.length, mo: false, node: moi.length ? dsViec(moi, opt) : null });

        return Promise.all(khoiNgoai.map(function (kn) {
          return Promise.resolve(kn.tai({ hn: hn, d: d })).then(function (r) { return r ? { id: kn.id, ten: kn.ten, thuTu: kn.thuTu, dem: r.dem, mo: false, node: r.node } : null; }, function (e) { console.error(e); return null; });
        })).then(function (ngoai) {
          ngoai.forEach(function (x) { if (x && x.node) khoi.push(x); });
          khoi.sort(function (a, b) { return a.thuTu - b.thuTu; });
          var coGi = false;
          khoi.forEach(function (x) {
            if (!x.node) return;
            coGi = true;
            var coDem = x.dem && x.demHien !== false;
            var sm = h('summary', null, h('span', { class: 'tq-tieu', text: x.ten }), coDem ? h('span', { class: 'huy-hieu tq-dem', 'aria-label': x.dem + ' mục', text: String(x.dem) }) : null);
            goc.appendChild(h('details', { class: 'the tq-khoi tq-' + x.id, open: may || x.mo }, sm, x.node));
          });
          if (!d.viec.length) {
            goc.appendChild(ui.trangThaiTrong('Chưa có việc nào', 'Gõ tên việc vào ô "Thêm nhanh" ở trên, hoặc bấm dấu + để nhập chi tiết hơn.'));
          } else if (!k.quaHan.length && !k.homNay.length && !k.khanCap.length && !k.sapDen.length && !k.tamHoanQuaHan.length) {
            goc.insertBefore(h('p', { class: 'the phu can-giua', text: 'Không có việc quá hạn hay đến hạn trong ' + nguong + ' ngày tới.' }), goc.querySelector('.tq-khoi'));
          }
          if (!may) goc.appendChild(h('a', { class: 'fab', href: '#/viec/moi', 'aria-label': 'Thêm việc mới' }, '+'));
        });
      });
    }

    var lamMoiNeuRanh = function () {
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) return;   // đang gõ dở: không làm mất chữ
      ve().catch(function (e) { console.error(e); });
    };
    var khiQuayLai = function () { lamMoiNeuRanh(); };
    var khiNhip = function () { if (MW.homNayISO() !== homNayVe) lamMoiNeuRanh(); };      // qua nửa đêm
    var khiDoiMq = function () { ui.lamMoi(); };
    MW.bus.on('quayLai', khiQuayLai); MW.bus.on('nhip60', khiNhip); MW.bus.on('lamMoiDuLieu', khiQuayLai);
    if (MQ.addEventListener) MQ.addEventListener('change', khiDoiMq);

    return ve().then(function () {
      return function () {
        MW.bus.off('quayLai', khiQuayLai); MW.bus.off('nhip60', khiNhip); MW.bus.off('lamMoiDuLieu', khiQuayLai);
        if (MQ.removeEventListener) MQ.removeEventListener('change', khiDoiMq);
      };
    }).catch(function (e) {
      MW.xoaCon(goc);
      goc.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được dữ liệu' }), h('p', { text: MW.loiChu(e, 'Đọc dữ liệu') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  ui.dangKy({ id: 'tong-quan', ten: 'Tổng quan', bieuTuong: '⌂', vung: 'chinh', thuTu: 10, ve: veTongQuan });
})();
