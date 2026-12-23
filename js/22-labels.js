/* =====================================================================
   MY WORK – 22-labels.js  (v1.2)
   MW.danhMuc: tên, màu, thứ tự HIỆN HÀNH của Trạng thái và Ưu tiên.
   - Mã bên trong (chua_bat_dau, hoan_thanh, khan_cap…) KHÔNG đổi; chỉ tên, màu, thứ tự (trạng thái) đổi.
   - Lưu trong kho settings: khóa tuyChinhTrangThai, tuyChinhUuTien (đi theo tệp sao lưu).
     Dạng: { thuTu: [mã…] (chỉ trạng thái), muc: { mã: { ten, mau } } }; null = mặc định.
   - Dữ liệu lưu hỏng hoặc bị sửa tay: bỏ qua phần sai, dùng mặc định, không báo lỗi, không ghi đè.
   - Màu chọn trong bảng 10 màu dựng sẵn (CSS biến --dm-<id>-nen/-chu/-net, có bản sáng và tối).
   Phải nạp sau 02-db.js, 03-ui.js (dùng MW.caiDat, MW.ui); các tệp màn hình chỉ gọi lúc chạy.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  var TOI_DA_TEN = 24;
  var KHOA = { trangThai: 'tuyChinhTrangThai', uuTien: 'tuyChinhUuTien' };

  /* Bảng 10 màu (giá trị cụ thể ở css/app.css; kiểm tương phản chữ ≥ 4,5:1 khi kiểm thử) */
  var PALET = [
    { id: 'xam', ten: 'Xám' }, { id: 'xanh', ten: 'Xanh dương' }, { id: 'troi', ten: 'Xanh da trời' },
    { id: 'luc', ten: 'Xanh lá' }, { id: 'ngoc', ten: 'Xanh ngọc' }, { id: 'vang', ten: 'Vàng' },
    { id: 'cam', ten: 'Cam' }, { id: 'do', ten: 'Đỏ' }, { id: 'hong', ten: 'Hồng' }, { id: 'tim', ten: 'Tím' }
  ];
  function laMau(id) { for (var i = 0; i < PALET.length; i++) if (PALET[i].id === id) return true; return false; }
  function tenMau(id) { for (var i = 0; i < PALET.length; i++) if (PALET[i].id === id) return PALET[i].ten; return ''; }

  /* Mặc định: tên lấy từ MW.TRANG_THAI / MW.UU_TIEN; màu giữ đúng màu cũ */
  var MAU_MD = { chua_bat_dau: 'xam', dang_thuc_hien: 'xanh', tam_hoan: 'vang', hoan_thanh: 'luc', huy_bo: 'do',
    thap: 'xam', trung_binh: 'xanh', cao: 'vang', khan_cap: 'do' };
  var Y_NGHIA = {
    chua_bat_dau: 'Việc mới tạo, chưa làm.',
    dang_thuc_hien: 'Đang làm; quá hạn thì tính là "Quá hạn".',
    tam_hoan: 'Dừng lại; không tính quá hạn, không tính trễ hạn.',
    hoan_thanh: 'Đóng việc và ghi ngày hoàn thành.',
    huy_bo: 'Đóng việc; không tính vào tỷ lệ hoàn thành.',
    thap: 'Mức thấp nhất.', trung_binh: 'Mức mặc định của việc mới.',
    cao: 'Có nhãn "▲" ở danh sách việc đang mở.', khan_cap: 'Có nhãn "‼" và khối riêng ở Tổng quan.'
  };
  var BIEU_TUONG = { hoan_thanh: '✓ ', huy_bo: '✕ ', tam_hoan: '⏸ ', khan_cap: '‼ ', cao: '▲ ' };

  function nguon(loai) { return loai === 'uuTien' ? MW.UU_TIEN : MW.TRANG_THAI; }
  function macDinh(loai) {
    return nguon(loai).map(function (z) { return { ma: z.ma, ten: z.ten, mau: MAU_MD[z.ma] }; });
  }

  /* Đọc cấu hình đã lưu, kiểm tra, trộn với mặc định. Trả mảng theo thứ tự hiển thị. */
  function hienHanh(loai) {
    var md = macDinh(loai), cf = null;
    try { cf = MW.caiDat.get(KHOA[loai]); } catch (_) { cf = null; }
    if (!cf || typeof cf !== 'object') return md;
    var muc = cf.muc && typeof cf.muc === 'object' ? cf.muc : {};
    var kq = md.map(function (m) {
      var o = muc[m.ma], r = { ma: m.ma, ten: m.ten, mau: m.mau };
      if (o && typeof o === 'object') {
        if (typeof o.ten === 'string' && o.ten.trim().length >= 1 && o.ten.trim().length <= TOI_DA_TEN) r.ten = o.ten.trim();
        if (typeof o.mau === 'string' && laMau(o.mau)) r.mau = o.mau;
      }
      return r;
    });
    // Tên trùng nhau (không phân biệt hoa thường, dấu) → coi cấu hình hỏng, dùng mặc định
    var thay = {};
    for (var i = 0; i < kq.length; i++) {
      var k = MW.chuanHoaTim(kq[i].ten);
      if (thay[k]) return md;
      thay[k] = 1;
    }
    if (loai === 'trangThai' && Array.isArray(cf.thuTu) && cf.thuTu.length === kq.length) {
      var theoMa = {}, hopLe = true, da = {}, sx = [];
      kq.forEach(function (r) { theoMa[r.ma] = r; });
      cf.thuTu.forEach(function (ma) { if (!theoMa[ma] || da[ma]) hopLe = false; else { da[ma] = 1; sx.push(theoMa[ma]); } });
      if (hopLe && sx.length === kq.length) kq = sx;
    }
    return kq;
  }
  function tim(loai, ma) {
    var ds = hienHanh(loai);
    for (var i = 0; i < ds.length; i++) if (ds[i].ma === ma) return ds[i];
    return null;
  }

  var danhMuc = {
    PALET: PALET, TOI_DA_TEN: TOI_DA_TEN,
    trangThai: function () { return hienHanh('trangThai'); },
    uuTien: function () { return hienHanh('uuTien'); },
    ds: hienHanh,
    macDinh: macDinh,
    // Tên hiện hành; mã lạ (dữ liệu từ nơi khác) thì trả nguyên mã, như MW.tenTheoMa
    ten: function (loai, ma) { var m = tim(loai, ma); return m ? m.ten : (ma || ''); },
    idMau: function (loai, ma) { var m = tim(loai, ma); return m ? m.mau : 'xam'; },
    // Giá trị CSS dùng cho nền chấm, nét SVG: tự đổi theo chủ đề sáng/tối
    mau: function (loai, ma) { return 'var(--dm-' + danhMuc.idMau(loai, ma) + '-net)'; },
    lop: function (loai, ma) { return 'dm-' + danhMuc.idMau(loai, ma); },
    // Thứ tự hiện hành của mã trạng thái (dùng cho sắp xếp)
    thuTuMa: function (loai) { var o = {}; hienHanh(loai).forEach(function (m, i) { o[m.ma] = i; }); return o; },
    cham: function (loai, ma) { return h('span', { class: 'cham-mau', style: 'background:' + danhMuc.mau(loai, ma), 'aria-hidden': 'true' }); },
    // Huy hiệu (chip): luôn kèm chữ, biểu tượng riêng một số mục để không chỉ phân biệt bằng màu
    huyHieu: function (loai, ma) {
      return h('span', { class: 'huy-hieu ' + danhMuc.lop(loai, ma), text: (BIEU_TUONG[ma] || '') + danhMuc.ten(loai, ma) });
    },
    yNghia: function (ma) { return Y_NGHIA[ma] || ''; },
    // '' nếu hợp lệ, ngược lại là thông báo lỗi
    kiemTen: function (loai, ma, ten) {
      var t = String(ten == null ? '' : ten).trim();
      if (!t) return 'Tên không được để trống.';
      if (t.length > TOI_DA_TEN) return 'Tên tối đa ' + TOI_DA_TEN + ' ký tự.';
      var k = MW.chuanHoaTim(t), ds = hienHanh(loai);
      for (var i = 0; i < ds.length; i++) {
        if (ds[i].ma !== ma && MW.chuanHoaTim(ds[i].ten) === k) return 'Trùng với "' + ds[i].ten + '". Hãy chọn tên khác.';
      }
      return '';
    }
  };
  MW.danhMuc = danhMuc;

  /* ---------- Lưu ---------- */
  function luuCauHinh(loai, ds) {
    // Chỉ lưu phần khác mặc định; không có gì khác thì lưu null (= mặc định)
    var md = macDinh(loai), muc = {}, khac = false;
    ds.forEach(function (r, i) {
      var m = md.filter(function (x) { return x.ma === r.ma; })[0];
      if (r.ten !== m.ten || r.mau !== m.mau) { muc[r.ma] = { ten: r.ten, mau: r.mau }; khac = true; }
      if (loai === 'trangThai' && md[i].ma !== r.ma) khac = true;
    });
    var cf = null;
    if (khac) {
      cf = { muc: muc };
      if (loai === 'trangThai') cf.thuTu = ds.map(function (r) { return r.ma; });
    }
    return MW.caiDat.set(KHOA[loai], cf).then(function () { MW.bus.emit('caiDatDoi', KHOA[loai]); });
  }

  /* ---------- Màn hình trong Cài đặt ---------- */
  function veMuc(loai, hop, m, i, tong, ve) {
    var coDoiCho = loai === 'trangThai';
    var dong = h('li', { class: 'dm-dong' });
    if (coDoiCho) {
      dong.appendChild(h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Chuyển "' + m.ten + '" lên', disabled: i === 0, text: '↑',
        onclick: function () { doiCho(loai, i, -1, ve); } }));
      dong.appendChild(h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Chuyển "' + m.ten + '" xuống', disabled: i === tong - 1, text: '↓',
        onclick: function () { doiCho(loai, i, 1, ve); } }));
    }
    dong.appendChild(h('span', { class: 'dm-nd' },
      h('span', { class: 'huy-hieu ' + 'dm-' + m.mau, text: (BIEU_TUONG[m.ma] || '') + m.ten }),
      h('span', { class: 'phu nho dm-yn', text: Y_NGHIA[m.ma] || '' })));
    dong.appendChild(h('button', { type: 'button', class: 'nut', text: 'Sửa', 'aria-label': 'Sửa "' + m.ten + '"', onclick: function () { sua(loai, m, ve); } }));
    return dong;
  }
  function doiCho(loai, i, huong, ve) {
    var ds = hienHanh(loai), j = i + huong;
    if (j < 0 || j >= ds.length) return;
    var t = ds[i]; ds[i] = ds[j]; ds[j] = t;
    luuCauHinh(loai, ds).then(function () { ui.toast('Đã đổi thứ tự'); ve(); })
      .catch(function (e) { ui.toast(MW.loiChu(e, 'Đổi thứ tự trạng thái'), { loai: 'loi' }); });
  }
  function sua(loai, m, ve) {
    var chon = m.mau;
    var o = h('input', { type: 'text', class: 'o-nhap', id: 'dm-ten', maxlength: String(TOI_DA_TEN + 20), autocomplete: 'off', value: m.ten });
    var xem = h('span', { class: 'huy-hieu dm-' + chon });
    var luoi = h('div', { class: 'dm-luoi', role: 'radiogroup', 'aria-label': 'Màu' });
    function capNhatXem() { xem.className = 'huy-hieu dm-' + chon; xem.textContent = (BIEU_TUONG[m.ma] || '') + (o.value.trim() || '(chưa có tên)'); }
    var nutM = {};
    PALET.forEach(function (p) {
      var b = h('button', { type: 'button', class: 'dm-o dm-' + p.id, role: 'radio', 'aria-checked': p.id === chon ? 'true' : 'false', 'aria-label': p.ten, title: p.ten,
        text: p.id === chon ? '✓' : '', onclick: function () {
          chon = p.id;
          PALET.forEach(function (q) { nutM[q.id].setAttribute('aria-checked', q.id === chon ? 'true' : 'false'); nutM[q.id].textContent = q.id === chon ? '✓' : ''; });
          capNhatXem();
        } });
      nutM[p.id] = b; luoi.appendChild(b);
    });
    o.addEventListener('input', function () { capNhatXem(); if (o.getAttribute('aria-invalid')) ui.datLoi(o, danhMuc.kiemTen(loai, m.ma, o.value)); });
    o.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var bt = document.querySelector('.hop .nut-chinh'); if (bt) bt.click(); } });
    capNhatXem();
    var nd = h('div', null,
      ui.truong('Tên (tối đa ' + TOI_DA_TEN + ' ký tự)', o, { batBuoc: true, ghiChu: 'Ý nghĩa cố định: ' + (Y_NGHIA[m.ma] || '') }),
      h('div', { class: 'truong' }, h('div', { class: 'dm-nhan', text: 'Màu' }), luoi),
      h('div', { class: 'truong' }, h('div', { class: 'dm-nhan', text: 'Xem trước' }), xem));
    ui.hop({ tieuDe: 'Sửa "' + m.ten + '"', noiDung: nd, macDinh: 'luu',
      nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'luu', ten: 'Lưu', loai: 'chinh' }],
      kiem: function (ma) {
        if (ma !== 'luu') return true;
        var loi = danhMuc.kiemTen(loai, m.ma, o.value);
        ui.datLoi(o, loi);
        return !loi;
      } }).then(function (ma) {
      if (ma !== 'luu') return;
      var ds = hienHanh(loai).map(function (r) { return r.ma === m.ma ? { ma: r.ma, ten: o.value.trim(), mau: chon } : r; });
      return luuCauHinh(loai, ds).then(function () { ui.toast('Đã lưu'); ve(); });
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu tên và màu'), { loai: 'loi' }); });
  }
  function khoiPhuc(loai, ve) {
    var ten = loai === 'trangThai' ? 'trạng thái' : 'ưu tiên';
    ui.hoi({ tieuDe: 'Khôi phục mặc định?', noiDung: 'Tên, màu' + (loai === 'trangThai' ? ' và thứ tự' : '') + ' của ' + ten + ' trở về như ban đầu. Việc đã có không bị đổi.',
      nutXacNhan: 'Khôi phục', nguyHiem: true }).then(function (co) {
      if (!co) return;
      return luuCauHinh(loai, macDinh(loai)).then(function () { ui.toast('Đã khôi phục mặc định'); ve(); });
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Khôi phục mặc định'), { loai: 'loi' }); });
  }

  // Vẽ nội dung mục "Trạng thái và ưu tiên" vào hop (Node)
  danhMuc.veManHinh = function (hop) {
    function ve() {
      MW.xoaCon(hop);
      [['trangThai', 'Trạng thái', 'Đổi tên, màu và thứ tự hiển thị. Mã bên trong và cách tính (quá hạn, hoàn thành…) không đổi.'],
       ['uuTien', 'Ưu tiên (thứ tự cố định)', 'Chỉ đổi tên và màu; thứ tự Thấp → Khẩn cấp giữ nguyên vì là mức độ.']].forEach(function (g) {
        var loai = g[0], ds = hienHanh(loai);
        var ul = h('ul', { class: 'dm-ds' });
        ds.forEach(function (m, i) { ul.appendChild(veMuc(loai, hop, m, i, ds.length, ve)); });
        hop.appendChild(h('fieldset', { class: 'nhom-chon dm-nhom' }, h('legend', { text: g[1] }), h('p', { class: 'phu nho', text: g[2] }), ul,
          h('div', { class: 'hang-nut' }, h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Khôi phục mặc định', onclick: function () { khoiPhuc(loai, ve); } }))));
      });
    }
    ve();
  };
})();
