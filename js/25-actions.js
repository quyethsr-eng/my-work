/* =====================================================================
   MY WORK – 25-actions.js  (v1.3.3, YC-20261223-03)
   Nút thao tác nhanh cho việc: Hoàn thành / Mở lại, Tạm hoãn / Làm tiếp, Dời lịch, kèm Hoàn tác.
   - Không đổi cấu trúc dữ liệu: dùng đúng MW.viec.datHoanThanh, moLai, doiHan, suaViec.
   - Giao diện: bảng thao tác (moBang), thanh thao tác nhanh trong màn chi tiết (thanh),
     ba nút nhỏ trong bảng máy tính (nutBang).
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  function V() { return MW.viec; }
  function dongDa(t) { return t.trangThai === 'hoan_thanh' || t.trangThai === 'huy_bo'; }

  // Chạy một thao tác, báo kết quả kèm nút Hoàn tác (trả về trạng thái/hạn trước đó bằng chính hàm sửa việc)
  function chay(t, lam, thongBao, giuLai, khiXong) {
    var truoc = { trangThai: t.trangThai, tienDo: t.tienDo, han: t.han || '' };
    return lam().then(function (kq) {
      if (kq && kq.doi === false) { ui.toast('Không có gì thay đổi'); return; }
      ui.toast(thongBao, { ms: 6500, hanhDong: { ten: 'Hoàn tác', khiBam: function () {
        var thay = {}; giuLai.forEach(function (k) { thay[k] = truoc[k]; });
        V().suaViec(t.id, thay, 'Hoàn tác').then(function () {
          ui.toast('Đã hoàn tác ' + t.ma);
          if (khiXong) khiXong();
        }).catch(function (e) { ui.toast(MW.loiChu(e, 'Hoàn tác'), { loai: 'loi' }); });
      } } });
      if (khiXong) khiXong();
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Cập nhật việc'), { loai: 'loi' }); });
  }

  function hoanThanh(t, khiXong) { return chay(t, function () { return V().datHoanThanh(t.id); }, 'Đã hoàn thành ' + t.ma, ['trangThai', 'tienDo'], khiXong); }
  function moLai(t, khiXong) { return chay(t, function () { return V().moLai(t.id); }, 'Đã mở lại ' + t.ma, ['trangThai', 'tienDo'], khiXong); }
  function tamHoan(t, khiXong) { return chay(t, function () { return V().suaViec(t.id, { trangThai: 'tam_hoan' }, ''); }, 'Đã tạm hoãn ' + t.ma, ['trangThai'], khiXong); }
  function lamTiep(t, khiXong) { return chay(t, function () { return V().suaViec(t.id, { trangThai: 'dang_thuc_hien' }, ''); }, 'Đang làm tiếp ' + t.ma, ['trangThai'], khiXong); }
  function doiLich(t, iso, khiXong) {
    var datMoi = !t.han;
    return chay(t, function () { return V().doiHan(t.id, iso); }, (datMoi ? 'Đã đặt hạn ' : 'Đã dời ') + t.ma + ' sang ' + MW.ngayHienThi(iso) + (datMoi ? '' : ' (đã dời ' + ((t.soLanDoi || 0) + 1) + ' lần)'), ['han'], khiXong);
  }

  function nutLon(bt, chu, phu, onclick) {
    return h('button', { type: 'button', class: 'tt-nut', onclick: onclick },
      h('span', { class: 'tt-bt', 'aria-hidden': 'true', text: bt }), h('span', { class: 'tt-chu' }, h('b', { text: chu }), phu ? h('small', { text: phu }) : null));
  }

  // Mở một hộp có các nút to; trả Promise<mã nút đã bấm | null>
  function hopNut(tieuDe, ds) {
    var chon = null, dong = null;
    var node = h('div', { class: 'tt-luoi' }, ds.map(function (d) {
      return nutLon(d.bt, d.chu, d.phu, function () { chon = d.ma; if (dong) dong.click(); });
    }));
    return ui.hop({ tieuDe: tieuDe, noiDung: node, nut: [{ ma: 'dong', ten: 'Đóng' }], macDinh: 'dong',
      khiMo: function (nut, hop) { dong = nut.dong; hop.classList.add('hop-thao-tac'); } }).then(function () { return chon; });
  }

  function bangDoi(t, khiXong) {
    var hn = MW.homNayISO();
    var ds = [
      { ma: 'hn', bt: '📅', chu: 'Hôm nay', phu: MW.ngayHienThi(hn) },
      { ma: 'nm', bt: '🌅', chu: 'Ngày mai', phu: MW.ngayHienThi(MW.congNgay(hn, 1)) },
      { ma: 'b7', bt: '🗓', chu: '+7 ngày', phu: MW.ngayHienThi(MW.congNgay(hn, 7)) },
      { ma: 'ch', bt: '🔎', chu: 'Chọn ngày…', phu: 'Mở bảng lịch' }
    ];
    return hopNut((t.han ? 'Dời lịch · ' : 'Đặt hạn · ') + t.ma, ds).then(function (ma) {
      if (!ma) return;
      if (ma === 'ch') {
        return V().chonNgay(t.han || '', t.han || hn).then(function (iso) { if (iso) return doiLich(t, iso, khiXong); });
      }
      return doiLich(t, ma === 'hn' ? hn : ma === 'nm' ? MW.congNgay(hn, 1) : MW.congNgay(hn, 7), khiXong);
    });
  }

  // Bảng thao tác của một việc: tối đa 3 lựa chọn theo trạng thái
  function moBang(t, khiXong) {
    var ds;
    if (dongDa(t)) ds = [{ ma: 'mo', bt: '↺', chu: 'Mở lại', phu: 'Đưa về "Đang thực hiện"' }];
    else ds = [
      { ma: 'xong', bt: '✓', chu: 'Hoàn thành', phu: 'Đánh dấu đã xong' },
      t.trangThai === 'tam_hoan' ? { ma: 'tiep', bt: '▶', chu: 'Làm tiếp', phu: 'Bỏ tạm hoãn' } : { ma: 'hoan', bt: '⏸', chu: 'Tạm hoãn', phu: 'Không nhắc nữa' },
      { ma: 'doi', bt: '📅', chu: t.han ? 'Dời lịch' : 'Đặt hạn', phu: t.han ? 'Hiện: ' + MW.ngayHienThi(t.han) : 'Chưa có hạn' }
    ];
    return hopNut(t.ma + ' · ' + t.ten, ds).then(function (ma) {
      if (ma === 'xong') return hoanThanh(t, khiXong);
      if (ma === 'mo') return moLai(t, khiXong);
      if (ma === 'hoan') return tamHoan(t, khiXong);
      if (ma === 'tiep') return lamTiep(t, khiXong);
      if (ma === 'doi') return bangDoi(t, khiXong);
    });
  }

  // Nút "Thao tác" cuối dòng việc
  function nutDong(t, khiXong) {
    return h('button', { type: 'button', class: 'nut nut-nho nut-thao-tac', 'aria-label': 'Thao tác với ' + t.ma + ' ' + t.ten, text: 'Thao tác',
      onclick: function (e) { e.stopPropagation(); e.preventDefault(); moBang(t, khiXong); } });
  }

  // Ba nút nhỏ trong bảng máy tính: Xong / Hoãn / Dời
  function nutBang(t, khiXong) {
    function nut(chu, tip, fn) {
      return h('button', { type: 'button', class: 'nut nut-nho nut-bang', text: chu, title: tip, 'aria-label': tip + ' ' + t.ma,
        onclick: function (e) { e.stopPropagation(); e.preventDefault(); fn(); } });
    }
    if (dongDa(t)) return h('div', { class: 'tt-bang' }, nut('Mở lại', 'Mở lại việc', function () { moLai(t, khiXong); }));
    return h('div', { class: 'tt-bang' },
      nut('Xong', 'Đánh dấu hoàn thành', function () { hoanThanh(t, khiXong); }),
      t.trangThai === 'tam_hoan' ? nut('Tiếp', 'Làm tiếp', function () { lamTiep(t, khiXong); }) : nut('Hoãn', 'Tạm hoãn', function () { tamHoan(t, khiXong); }),
      nut(t.han ? 'Dời' : 'Đặt hạn', t.han ? 'Dời lịch' : 'Đặt hạn', function () { bangDoi(t, khiXong); }));
  }

  // Thanh thao tác nhanh ở đầu màn chi tiết. Thao tác lưu ngay, nên form đang sửa dở thì báo trước.
  function thanh(t, khiXong) {
    function chan() {
      if (ui.coFormChuaLuu()) { ui.thongBao('Hãy lưu trước', 'Bạn đang sửa dở. Hãy bấm Lưu (hoặc bỏ thay đổi) trước khi dùng nút thao tác.'); return true; }
      return false;
    }
    function bao(fn) { return function () { if (!chan()) fn(); }; }
    var ds;
    if (dongDa(t)) ds = [nutLon('↺', 'Mở lại', '', bao(function () { moLai(t, khiXong); }))];
    else ds = [
      nutLon('✓', 'Hoàn thành', '', bao(function () { hoanThanh(t, khiXong); })),
      t.trangThai === 'tam_hoan' ? nutLon('▶', 'Làm tiếp', '', bao(function () { lamTiep(t, khiXong); })) : nutLon('⏸', 'Tạm hoãn', '', bao(function () { tamHoan(t, khiXong); })),
      nutLon('📅', t.han ? 'Dời lịch' : 'Đặt hạn', '', bao(function () { bangDoi(t, khiXong); }))
    ];
    return h('div', { class: 'tt-thanh', role: 'group', 'aria-label': 'Thao tác nhanh' }, ds);
  }

  MW.thaoTac = { moBang: moBang, nutDong: nutDong, nutBang: nutBang, thanh: thanh,
    hoanThanh: hoanThanh, moLai: moLai, tamHoan: tamHoan, lamTiep: lamTiep, doiLich: doiLich };
})();
