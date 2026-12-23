/* =====================================================================
   MY WORK – 12-calendar.js
   Sự kiện (6 loại, nhiều ngày, liên kết việc) và màn hình Lịch:
   lịch Tháng, Tuần, Ngày (tuần bắt đầu thứ Hai) + danh sách sắp tới.
   Mọi thao tác ghi là MỘT giao dịch IndexedDB. Dùng chung với 13-memorable.js.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, yc = MW.db.yc;

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function nhuan(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function soNgayThang(y, m) { return [31, nhuan(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function ngayDau(y, m) { return y + '-' + p2(m) + '-01'; }

  /* ---------- Ô chọn "nhắc trước" dùng chung (sự kiện, ngày đáng nhớ) ----------
     chon: mảng số ngày (0 = đúng lúc). Trả { node, input, lay() } – lay() trả mảng đã sắp xếp, hoặc null nếu nhập sai. */
  function oNhacTruoc(chon, tuyChon) {
    tuyChon = tuyChon || {};
    var id = tuyChon.id || ('nhac-' + Math.floor(Math.random() * 1e9));
    chon = (chon || []).slice();
    var cb = {};
    var fs = h('fieldset', { class: 'nhom-chon' }, h('legend', { text: tuyChon.tieuDe || 'Nhắc trước' }));
    [[0, tuyChon.nhan0 || 'Đúng lúc'], [1, 'Trước 1 ngày'], [3, 'Trước 3 ngày'], [7, 'Trước 7 ngày']].forEach(function (x) {
      cb[x[0]] = h('input', { type: 'checkbox', checked: chon.indexOf(x[0]) >= 0 });
      fs.appendChild(h('label', { class: 'dong-bat' }, cb[x[0]], h('span', { text: x[1] })));
    });
    var khac = chon.filter(function (n) { return [0, 1, 3, 7].indexOf(n) < 0; });
    var o = h('input', { type: 'text', class: 'o-nhap', id: id + '-nk', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Ví dụ: 14, 30', value: khac.join(', ') });
    fs.appendChild(ui.truong('Số ngày khác (cách nhau dấu phẩy)', o, { ghiChu: 'Nhắc hiện trong ứng dụng khi đang mở.' }));
    return {
      node: fs, input: o,
      lay: function () {
        var kq = [];
        [0, 1, 3, 7].forEach(function (n) { if (cb[n].checked) kq.push(n); });
        var ds = o.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        var sai = ds.some(function (x) { return !/^\d+$/.test(x) || +x > 365; });
        ui.datLoi(o, sai ? 'Nhập các số ngày từ 0 đến 365, cách nhau dấu phẩy.' : '');
        if (sai) return null;
        ds.forEach(function (x) { if (kq.indexOf(+x) < 0) kq.push(+x); });
        return kq.sort(function (a, b) { return a - b; });
      }
    };
  }

  /* =====================================================================
     SỰ KIỆN – quy tắc và dữ liệu
     ===================================================================== */
  function chuanHoaSK(e) {
    var mdn = MW.caiDat.get('nhacTruocMacDinh') || {};
    var m = { ten: '', loai: 'hop', ngayBatDau: '', ngayKetThuc: '', canNgay: true, gioBatDau: '', gioKetThuc: '', diaDiem: '', moTa: '',
      taskId: null, nhacTruoc: (mdn.suKien || [0]).slice(), daXoa: 0, ngayXoa: null, ngayTao: 0, ngayCapNhat: 0 };
    for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k) && e[k] !== undefined) m[k] = e[k];
    if (!m.ngayKetThuc) m.ngayKetThuc = m.ngayBatDau;
    if (!m.gioBatDau) m.canNgay = true;
    if (m.taskId === '') m.taskId = null;
    return m;
  }
  function soNgaySK(e) { return MW.soNgayGiua(e.ngayBatDau, e.ngayKetThuc) + 1; }
  function chuoiGio(e) { return e.canNgay || !e.gioBatDau ? 'Cả ngày' : e.gioBatDau + (e.gioKetThuc ? '–' + e.gioKetThuc : ''); }
  function soSanhSK(a, b) {
    var x = a.canNgay ? 0 : 1, y = b.canNgay ? 0 : 1;
    if (x !== y) return x - y;
    if (a.gioBatDau !== b.gioBatDau) return a.gioBatDau < b.gioBatDau ? -1 : 1;
    return String(a.ten).localeCompare(String(b.ten), 'vi');
  }

  /* Kiểm tra dữ liệu sự kiện (hàm thuần). Trả { truong: thông báo } – rỗng nghĩa là hợp lệ.
     d: { ten, ngayBatDau, ngayKetThuc, canNgay, gioBatDau, gioKetThuc, diaDiem, moTa } (ngày dạng yyyy-mm-dd) */
  function kiemTraSK(d) {
    var l = {};
    var ten = String(d.ten || '').trim();
    if (!ten) l.ten = 'Hãy nhập tên sự kiện.';
    else if (ten.length > 200) l.ten = 'Tên sự kiện tối đa 200 ký tự (đang ' + ten.length + ').';
    if (!MW.laNgayISO(d.ngayBatDau)) l.ngayBatDau = 'Hãy nhập ngày bắt đầu (dd/mm/yyyy).';
    if (d.ngayKetThuc && !MW.laNgayISO(d.ngayKetThuc)) l.ngayKetThuc = 'Ngày kết thúc không đúng (dd/mm/yyyy).';
    else if (d.ngayKetThuc && d.ngayBatDau && d.ngayKetThuc < d.ngayBatDau) l.ngayKetThuc = 'Ngày kết thúc không được trước ngày bắt đầu.';
    if (d.canNgay === false) {
      if (!MW.laGio(d.gioBatDau)) l.gioBatDau = 'Hãy nhập giờ bắt đầu (hh:mm) hoặc chọn "Cả ngày".';
      if (d.gioKetThuc && !MW.laGio(d.gioKetThuc)) l.gioKetThuc = 'Giờ kết thúc không đúng (hh:mm).';
      else if (d.gioKetThuc && MW.laGio(d.gioBatDau) && (!d.ngayKetThuc || d.ngayKetThuc === d.ngayBatDau) && d.gioKetThuc <= d.gioBatDau) {
        l.gioKetThuc = 'Giờ kết thúc phải sau giờ bắt đầu.';
      }
    }
    if (String(d.diaDiem || '').length > 200) l.diaDiem = 'Địa điểm tối đa 200 ký tự.';
    if (String(d.moTa || '').length > 2000) l.moTa = 'Mô tả tối đa 2000 ký tự.';
    return l;
  }

  function taiSK() {
    return MW.db.layTatCa('events').then(function (ds) {
      var tatCa = ds.map(chuanHoaSK);
      return { sk: tatCa.filter(function (e) { return e.daXoa !== 1; }), rac: tatCa.filter(function (e) { return e.daXoa === 1; }) };
    });
  }

  // Kiểm tra việc liên quan còn tồn tại, trong cùng giao dịch ghi
  function kiemViecLienQuan(s, taskId) {
    if (!taskId) return Promise.resolve();
    return yc(s.tasks.get(taskId)).then(function (t) { if (!t) throw new Error('Việc liên quan không còn nữa. Hãy chọn việc khác hoặc bỏ liên kết.'); });
  }
  function taoSK(d) {
    return MW.db.giaoDich(['events', 'tasks'], 'readwrite', function (s) {
      return kiemViecLienQuan(s, d.taskId).then(function () {
        var luc = Date.now();
        var e = chuanHoaSK(Object.assign({}, d, { id: MW.taoId(), ngayTao: luc, ngayCapNhat: luc }));
        return yc(s.events.add(e)).then(function () { return e; });
      });
    });
  }
  function suaSK(id, thay) {
    return MW.db.giaoDich(['events', 'tasks'], 'readwrite', function (s) {
      return yc(s.events.get(id)).then(function (raw) {
        if (!raw) throw new Error('Không tìm thấy sự kiện');
        return kiemViecLienQuan(s, thay.taskId).then(function () {
          var e = chuanHoaSK(Object.assign({}, raw, thay, { id: id, ngayCapNhat: Date.now() }));
          return yc(s.events.put(e)).then(function () { return e; });
        });
      });
    });
  }
  function doiRacSK(id, xoa) {
    return MW.db.giaoDich('events', 'readwrite', function (s) {
      return yc(s.events.get(id)).then(function (e) {
        if (!e) throw new Error('Không tìm thấy sự kiện');
        var luc = Date.now();
        e.daXoa = xoa ? 1 : 0; e.ngayXoa = xoa ? luc : null; e.ngayCapNhat = luc;
        return yc(s.events.put(e));
      });
    });
  }
  function xoaMemSK(id) { return doiRacSK(id, true); }
  function khoiPhucSK(id) { return doiRacSK(id, false); }
  function xoaHanSK(id) { return MW.db.xoa('events', id); }

  // Sự kiện trải qua ngày iso?
  function phuNgay(e, iso) { return e.ngayBatDau <= iso && iso <= e.ngayKetThuc; }

  MW.suKien = {
    chuanHoa: chuanHoaSK, kiemTra: kiemTraSK, tai: taiSK, tao: taoSK, sua: suaSK, xoaMem: xoaMemSK, khoiPhuc: khoiPhucSK, xoaHan: xoaHanSK,
    soNgay: soNgaySK, phuNgay: phuNgay, soSanh: soSanhSK, chuoiGio: chuoiGio
  };
  MW.lich = { nhuan: nhuan, soNgayThang: soNgayThang, oNhacTruoc: oNhacTruoc };

  /* ---------- Tìm kiếm: màn Công việc tìm cả sự kiện (NT07) ---------- */
  if (MW.timThem) {
    MW.timThem.push({ id: 'su-kien', ten: 'Sự kiện', tim: function (q) {
      return taiSK().then(function (d) {
        var hn = MW.homNayISO();
        var kq = d.sk.filter(function (e) {
          return MW.chuanHoaTim([e.ten, e.moTa, e.diaDiem, MW.tenTheoMa(MW.LOAI_SU_KIEN, e.loai)].join(' ')).indexOf(q) >= 0;
        });
        kq.sort(function (a, b) {
          var ta = a.ngayKetThuc >= hn, tb = b.ngayKetThuc >= hn;
          if (ta !== tb) return ta ? -1 : 1;
          return ta ? (a.ngayBatDau < b.ngayBatDau ? -1 : 1) : (a.ngayBatDau < b.ngayBatDau ? 1 : -1);
        });
        return kq.map(function (e) {
          var phu = [MW.ngayHienThi(e.ngayBatDau) + (e.ngayKetThuc !== e.ngayBatDau ? '–' + MW.ngayHienThi(e.ngayKetThuc) : ''), chuoiGio(e)];
          if (e.diaDiem) phu.push(e.diaDiem);
          return { tieuDe: '▪ ' + e.ten, phu: phu.join(' · '), href: '#/su-kien/' + encodeURIComponent(e.id) };
        });
      });
    } });
  }

  /* ---------- Thùng rác ---------- */
  if (MW.thungRac) {
    MW.thungRac.nguon.push({ id: 'su-kien', ten: 'Sự kiện',
      tai: function () { return taiSK().then(function (d) { return d.rac.map(function (e) { return { id: e.id, ten: e.ten, ngayXoa: e.ngayXoa || 0, moTa: MW.ngayHienThi(e.ngayBatDau) }; }); }); },
      khoiPhuc: khoiPhucSK, xoaHan: xoaHanSK });
  }

  /* ---------- Tổng quan: sự kiện trong "Lịch 7 ngày" ---------- */
  var cacheSK = [];
  if (MW.tongQuan) {
    MW.tongQuan.dangKyNguonLich(function (ng) {
      return cacheSK.filter(function (e) { return phuNgay(e, ng); }).sort(soSanhSK).map(function (e) {
        var n = soNgaySK(e);
        return { nhan: (e.canNgay ? '' : e.gioBatDau + ' ') + e.ten + (n > 1 ? ' (ngày ' + (MW.soNgayGiua(e.ngayBatDau, ng) + 1) + '/' + n + ')' : ''), href: '#/su-kien/' + encodeURIComponent(e.id) };
      });
    }, function () { return taiSK().then(function (d) { cacheSK = d.sk; }); });
  }

  /* =====================================================================
     BIỂU MẪU SỰ KIỆN (thêm / sửa / chi tiết)
     ===================================================================== */
  function veFormSK(vung, id, ngayMacDinh) {
    var moi = !id || id === 'moi';
    if (moi) id = null;
    var khoa = 'su-kien-form';
    return Promise.all([id ? MW.db.lay('events', id) : null, MW.db.layTatCa('tasks')]).then(function (kq) {
      var raw = kq[0], tatCaViec = kq[1].map(MW.viec.chuanHoa);
      if (id && !raw) {
        vung.appendChild(ui.tieuDe('Không tìm thấy sự kiện', { quayLai: 'lich' }));
        vung.appendChild(ui.trangThaiTrong('Sự kiện này không còn', 'Có thể đã bị xóa hẳn ở cửa sổ khác.', h('a', { class: 'nut', href: '#/lich', text: 'Về Lịch' })));
        return;
      }
      var e = chuanHoaSK(raw || {});
      if (id && e.daXoa === 1) {
        vung.appendChild(ui.tieuDe('Sự kiện', { quayLai: 'lich' }));
        vung.appendChild(ui.trangThaiTrong('"' + e.ten + '" đang ở Thùng rác', 'Khôi phục để xem và sửa.', h('button', { type: 'button', class: 'nut nut-chinh', text: 'Khôi phục', onclick: function () {
          khoiPhucSK(id).then(function () { ui.toast('Đã khôi phục sự kiện'); ui.lamMoi(); }).catch(function (er) { ui.toast(MW.loiChu(er, 'Khôi phục'), { loai: 'loi' }); });
        } })));
        return;
      }
      var ngayMd = MW.laNgayISO(ngayMacDinh) ? ngayMacDinh : MW.homNayISO();

      var oTen = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-ten', autocomplete: 'off', value: e.ten, 'aria-required': 'true' });
      var oLoai = h('select', { class: 'o-nhap', id: khoa + '-loai' });
      MW.LOAI_SU_KIEN.forEach(function (x) { oLoai.appendChild(h('option', { value: x.ma, text: x.ten, selected: x.ma === e.loai })); });
      var ngBd = MW.oNgay(khoa + '-bd', moi ? ngayMd : e.ngayBatDau);
      var ngKt = MW.oNgay(khoa + '-kt', moi || e.ngayKetThuc === e.ngayBatDau ? '' : e.ngayKetThuc, { goiY: function () { return ngBd.lay() || ''; } });
      var cbCa = h('input', { type: 'checkbox', id: khoa + '-ca', checked: e.canNgay });
      var oG1 = h('input', { type: 'time', class: 'o-nhap', id: khoa + '-g1', value: e.gioBatDau || '' });
      var oG2 = h('input', { type: 'time', class: 'o-nhap', id: khoa + '-g2', value: e.gioKetThuc || '' });
      var hangGio = h('div', { class: 'hang-hai' }, ui.truong('Giờ bắt đầu', oG1, { batBuoc: true }), ui.truong('Giờ kết thúc (tùy chọn)', oG2));
      function hienGio() { hangGio.hidden = cbCa.checked; if (cbCa.checked) { ui.datLoi(oG1, ''); ui.datLoi(oG2, ''); } }
      cbCa.addEventListener('change', hienGio);
      var oDd = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-dd', autocomplete: 'off', value: e.diaDiem });
      var oMoTa = h('textarea', { class: 'o-nhap', id: khoa + '-mota', rows: '3' }); oMoTa.value = e.moTa;
      var oViec = h('select', { class: 'o-nhap', id: khoa + '-viec' });
      oViec.appendChild(h('option', { value: '', text: 'Không liên kết việc nào', selected: !e.taskId }));
      tatCaViec.filter(function (t) { return t.daXoa !== 1 || t.id === e.taskId; })
        .sort(function (a, b) { return a.ma < b.ma ? 1 : -1; })
        .forEach(function (t) {
          var ten = t.ten.length > 60 ? t.ten.slice(0, 60) + '…' : t.ten;
          oViec.appendChild(h('option', { value: t.id, text: t.ma + ' · ' + ten + (t.daXoa === 1 ? ' (trong thùng rác)' : ''), selected: t.id === e.taskId }));
        });
      var nhac = oNhacTruoc(e.nhacTruoc, { id: khoa, tieuDe: 'Nhắc trước sự kiện', nhan0: 'Đúng lúc (ngày bắt đầu, đúng giờ nếu có giờ)' });

      var nutLuu = h('button', { type: 'button', class: 'nut nut-chinh', text: 'Lưu', onclick: luu });
      vung.appendChild(ui.tieuDe(moi ? 'Sự kiện mới' : 'Sự kiện', { quayLai: 'lich', nut: [nutLuu] }));

      var form = h('form', { class: 'the form-viec', novalidate: 'novalidate' });
      form.addEventListener('submit', function (ev) { ev.preventDefault(); luu(); });
      form.appendChild(ui.truong('Tên sự kiện', oTen, { batBuoc: true }));
      form.appendChild(ui.truong('Loại', oLoai));
      form.appendChild(MW.truongNgay('Ngày bắt đầu (dd/mm/yyyy) *', ngBd));
      form.appendChild(MW.truongNgay('Ngày kết thúc (dd/mm/yyyy) – bỏ trống nếu chỉ một ngày', ngKt));
      form.appendChild(h('label', { class: 'dong-bat', for: khoa + '-ca' }, cbCa, h('span', { text: 'Cả ngày' })));
      form.appendChild(hangGio);
      var ct = h('details', { class: 'chi-tiet-form', open: !moi || undefined }, h('summary', { text: 'Chi tiết' }));
      ct.appendChild(ui.truong('Địa điểm', oDd));
      ct.appendChild(ui.truong('Mô tả', oMoTa));
      ct.appendChild(ui.truong('Việc liên quan', oViec));
      ct.appendChild(nhac.node);
      form.appendChild(ct);
      if (!moi) {
        var tin = ['Tạo lúc ' + MW.thoiDiemHienThi(e.ngayTao) + ' · cập nhật ' + MW.thoiDiemHienThi(e.ngayCapNhat)];
        form.appendChild(h('p', { class: 'phu nho', text: tin.join(' · ') }));
        if (e.taskId) {
          var tv = tatCaViec.filter(function (t) { return t.id === e.taskId; })[0];
          if (tv) form.appendChild(h('p', null, h('a', { href: '#/viec/' + encodeURIComponent(tv.id), text: 'Mở việc liên quan: ' + tv.ma + ' ' + tv.ten })));
        }
      }
      vung.appendChild(form);
      hienGio();

      if (!moi) {
        vung.appendChild(h('div', { class: 'hang-nut' },
          h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Chuyển vào thùng rác', onclick: function () {
            ui.hoi({ tieuDe: 'Chuyển "' + e.ten + '" vào thùng rác?', noiDung: 'Sự kiện sẽ biến mất khỏi Lịch và Tổng quan. Bạn có thể khôi phục ở mục Thêm → Thùng rác.', nutXacNhan: 'Chuyển vào thùng rác', nguyHiem: true })
              .then(function (co) {
                if (!co) return;
                return xoaMemSK(id).then(function () { ui.danhDauChuaLuu(khoa, false); ui.toast('Đã chuyển sự kiện vào thùng rác'); ui.diDen('lich'); });
              }).catch(function (er) { ui.toast(MW.loiChu(er, 'Xóa sự kiện'), { loai: 'loi' }); });
          } })));
      }

      function danhDau() { ui.danhDauChuaLuu(khoa, true); }
      form.addEventListener('input', danhDau); form.addEventListener('change', danhDau);

      function thuThap() {
        var ca = cbCa.checked;
        var bd = ngBd.lay(), kt = ngKt.lay();
        var du = { ten: oTen.value.trim(), ngayBatDau: bd || '', ngayKetThuc: kt === null ? 'sai' : (kt || bd || ''), canNgay: ca,
          gioBatDau: ca ? '' : oG1.value, gioKetThuc: ca ? '' : oG2.value, diaDiem: oDd.value.trim(), moTa: oMoTa.value.trim() };
        if (bd === null) du.ngayBatDau = 'sai';
        var l = kiemTraSK(du);
        var thuTu = [['ten', oTen], ['ngayBatDau', ngBd.input], ['ngayKetThuc', ngKt.input], ['gioBatDau', oG1], ['gioKetThuc', oG2], ['diaDiem', oDd], ['moTa', oMoTa]];
        var dau = null;
        thuTu.forEach(function (x) {
          var m = l[x[0]] || '';
          if (m === 'Hãy nhập ngày bắt đầu (dd/mm/yyyy).' && bd === null) m = 'Ngày không đúng. Hãy nhập dạng dd/mm/yyyy, ví dụ 31/12/2026.';
          ui.datLoi(x[1], m);
          if (m && !dau) dau = x[1];
        });
        var nh = nhac.lay();
        if (nh === null && !dau) dau = nhac.input;
        if (dau) {
          if (dau !== oTen && dau !== ngBd.input && dau !== ngKt.input && dau !== oG1 && dau !== oG2) ct.open = true;
          dau.focus();
          return null;
        }
        du.taskId = oViec.value || null;
        du.loai = oLoai.value;
        du.nhacTruoc = nh;
        return du;
      }

      var dangLuu = false;
      function luu() {
        if (dangLuu) return;
        var du = thuThap();
        if (!du) return;
        dangLuu = true; nutLuu.disabled = true;
        (moi ? taoSK(du) : suaSK(id, du)).then(function () {
          ui.danhDauChuaLuu(khoa, false);
          ui.toast(moi ? 'Đã thêm sự kiện "' + du.ten + '"' : 'Đã lưu sự kiện');
          MW.lich.chonNgay(du.ngayBatDau);
          ui.diDen('lich');
        }).catch(function (er) {
          ui.toast(MW.loiChu(er, 'Lưu sự kiện'), { loai: 'loi' });
        }).then(function () { dangLuu = false; nutLuu.disabled = false; });
      }
      oTen.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); luu(); } });
      if (moi) setTimeout(function () { oTen.focus(); }, 50);
    }).catch(function (er) {
      MW.xoaCon(vung);
      vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa mở được sự kiện này' }), h('p', { text: MW.loiChu(er, 'Mở sự kiện') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  /* =====================================================================
     MÀN HÌNH LỊCH
     ===================================================================== */
  var tt = { tab: 'thang', y: 0, m: 0, chon: '', soNgay: 30 };      // trạng thái trong phiên
  function khoiTaoTt() {
    if (tt.y) return;
    var hn = MW.homNayISO();
    tt.y = +hn.slice(0, 4); tt.m = +hn.slice(5, 7); tt.chon = hn;
  }
  function datThang(y, m) {
    while (m < 1) { m += 12; y--; }
    while (m > 12) { m -= 12; y++; }
    tt.y = y; tt.m = m;
  }
  MW.lich.chonNgay = function (iso) {
    if (!MW.laNgayISO(iso)) return;
    tt.chon = iso; tt.y = +iso.slice(0, 4); tt.m = +iso.slice(5, 7);
  };

  // Gom mọi thứ rơi vào từng ngày trong khoảng [tu, den] (yyyy-mm-dd)
  function dungBan(du, tu, den) {
    var map = {};
    var o = function (iso) { return map[iso] || (map[iso] = { sk: [], viec: [], nho: [] }); };
    du.sk.forEach(function (e) {
      var a = e.ngayBatDau > tu ? e.ngayBatDau : tu, b = e.ngayKetThuc < den ? e.ngayKetThuc : den;
      for (var d = a; d <= b; d = MW.congNgay(d, 1)) o(d).sk.push(e);
    });
    du.viec.forEach(function (t) { if (t.han && t.han >= tu && t.han <= den) o(t.han).viec.push(t); });
    if (du.nho.length && MW.ngayNho) {
      for (var d = tu; d <= den; d = MW.congNgay(d, 1)) {
        for (var i = 0; i < du.nho.length; i++) if (MW.ngayNho.trungNgay(du.nho[i], d)) o(d).nho.push(du.nho[i]);
      }
    }
    Object.keys(map).forEach(function (k) {
      map[k].sk.sort(soSanhSK);
      map[k].viec.sort(MW.viec.soSanhHan);
      map[k].nho.sort(function (a, b) { return String(a.ten).localeCompare(String(b.ten), 'vi'); });
    });
    return map;
  }

  function dongSK(e, iso) {
    var phu = [MW.tenTheoMa(MW.LOAI_SU_KIEN, e.loai), chuoiGio(e)];
    if (e.diaDiem) phu.push(e.diaDiem);
    var n = soNgaySK(e);
    if (n > 1) phu.push('ngày ' + (MW.soNgayGiua(e.ngayBatDau, iso) + 1) + '/' + n);
    return h('li', { class: 'dong-lich' }, h('a', { class: 'dong-lich-than', href: '#/su-kien/' + encodeURIComponent(e.id) },
      h('span', { class: 'dl-bt', 'aria-hidden': 'true', text: '▪' }),
      h('span', { class: 'dl-nd' }, h('strong', { text: e.ten }), h('span', { class: 'phu nho', text: phu.join(' · ') }))));
  }

  var THU_NGAN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  var MQ = window.matchMedia ? window.matchMedia('(min-width: 900px)') : { matches: false };

  function veLich(vung) {
    khoiTaoTt();
    var du = null;
    var hopTab = h('div', { class: 'lich-tab' });
    var hop = h('div', { class: 'lich-noi' });
    var nutThem = h('a', { class: 'nut nut-chinh chi-may', href: '#/su-kien/moi', text: '+ Thêm sự kiện' });
    var fab = h('a', { class: 'fab', href: '#/su-kien/moi', 'aria-label': 'Thêm sự kiện' }, '+');
    vung.appendChild(ui.tieuDe('Lịch', { nut: [nutThem] }));
    vung.appendChild(hopTab);
    vung.appendChild(hop);
    vung.appendChild(fab);
    hop.appendChild(h('p', { class: 'phu can-giua', text: 'Đang tải…' }));

    function hrefThem() { return '#/su-kien/moi/' + (tt.tab === 'sap' ? MW.homNayISO() : tt.chon); }

    function veTab() {
      MW.xoaCon(hopTab);
      var nut = function (nhan, ma) {
        return h('button', { type: 'button', 'aria-pressed': tt.tab === ma ? 'true' : 'false', text: nhan, onclick: function () {
          tt.tab = ma;
          if (ma === 'thang') { tt.y = +tt.chon.slice(0, 4); tt.m = +tt.chon.slice(5, 7); }
          ve();
        } });
      };
      hopTab.appendChild(h('div', { class: 'phan-doan', role: 'group', 'aria-label': 'Kiểu xem lịch' }, nut('Tháng', 'thang'), nut('Tuần', 'tuan'), nut('Ngày', 'ngay'), nut('Sắp tới', 'sap')));
    }

    function nap() {
      return Promise.all([taiSK(), MW.viec.tai(), MW.ngayNho ? MW.ngayNho.tai() : Promise.resolve([])]).then(function (r) {
        du = { sk: r[0].sk, viec: r[1].viec, nhomMap: r[1].nhomMap, hn: r[1].hn, nho: r[2] };
        ve();
      }).catch(function (e) {
        MW.xoaCon(hop);
        hop.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được lịch' }), h('p', { text: MW.loiChu(e, 'Đọc lịch') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
      });
    }

    function ve(focusIso) {
      if (!du) return;
      var href = hrefThem();
      nutThem.setAttribute('href', href); fab.setAttribute('href', href);
      veTab();
      MW.xoaCon(hop);
      if (tt.tab === 'thang') veThang(focusIso);
      else if (tt.tab === 'tuan') veTuan(focusIso);
      else if (tt.tab === 'ngay') veNgay(focusIso);
      else veSapToi();
    }

    /* ---- Lịch tháng ---- */
    function veThang(focusIso) {
      var dau = ngayDau(tt.y, tt.m), nNgay = soNgayThang(tt.y, tt.m);
      var wd = (new Date(tt.y, tt.m - 1, 1).getDay() + 6) % 7;            // 0 = thứ Hai
      var tuan = Math.ceil((wd + nNgay) / 7);
      var tu = MW.congNgay(dau, -wd), den = MW.congNgay(tu, tuan * 7 - 1);
      var map = dungBan(du, tu, den);
      var khung = h('div', { class: 'lich-khung' });
      var trai = h('div', { class: 'lich-trai' });
      var phai = h('div', { class: 'lich-phai' });

      trai.appendChild(h('div', { class: 'lich-hang' },
        h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Tháng trước', text: '‹', onclick: function () { datThang(tt.y, tt.m - 1); ve(); } }),
        h('h2', { class: 'lich-thang-ten', 'aria-live': 'polite', text: 'Tháng ' + tt.m + '/' + tt.y }),
        h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Tháng sau', text: '›', onclick: function () { datThang(tt.y, tt.m + 1); ve(); } }),
        h('button', { type: 'button', class: 'nut', text: 'Hôm nay', onclick: function () { MW.lich.chonNgay(du.hn); ve(du.hn); } })));

      var luoi = h('div', { class: 'lich-luoi', role: 'group', 'aria-label': 'Lịch tháng ' + tt.m + ' năm ' + tt.y });
      THU_NGAN.forEach(function (t) { luoi.appendChild(h('div', { class: 'lich-thu', 'aria-hidden': 'true', text: t })); });
      for (var i = 0; i < tuan * 7; i++) {
        (function (iso) {
          var cs = map[iso] || { sk: [], viec: [], nho: [] };
          var viecMo = cs.viec.filter(function (t) { return !MW.viec.laDong(t); }).length;
          var mk = [];
          if (cs.sk.length) mk.push(h('span', { class: 'mk mk-sk', text: '● ' + cs.sk.length }));
          if (viecMo) mk.push(h('span', { class: 'mk mk-viec', text: '☐ ' + viecMo }));
          if (cs.nho.length) mk.push(h('span', { class: 'mk mk-nho', text: '★ ' + cs.nho.length }));
          var kt = [];
          if (cs.sk.length) kt.push(cs.sk.length + ' sự kiện');
          if (viecMo) kt.push(viecMo + ' việc đến hạn');
          if (cs.nho.length) kt.push(cs.nho.length + ' ngày đáng nhớ');
          var khac = iso.slice(0, 7) !== dau.slice(0, 7);
          var am = MW.amLich && MW.amLich.sangAm(iso);
          var amChu = am ? (am.ngay === 1 ? am.ngay + '/' + am.thang + (am.nhuan ? 'N' : '') : String(am.ngay)) : '';
          var cls = 'lich-o' + (khac ? ' khac-thang' : '') + (iso === du.hn ? ' la-hom-nay' : '') + (iso === tt.chon ? ' dang-chon' : '');
          var o = h('button', { type: 'button', class: cls, 'data-ngay': iso, 'aria-pressed': iso === tt.chon ? 'true' : 'false',
            'aria-current': iso === du.hn ? 'date' : null,
            'aria-label': MW.ngayDayDu(iso) + (am ? ', âm lịch ' + am.ngay + '/' + am.thang + (am.nhuan ? ' nhuận' : '') : '') + (iso === du.hn ? ', hôm nay' : '') + ': ' + (kt.length ? kt.join(', ') : 'không có gì'),
            onclick: function () { MW.lich.chonNgay(iso); ve(iso); } },
            h('span', { class: 'lich-so', text: String(+iso.slice(8, 10)) }), h('span', { class: 'lich-am' + (am && am.ngay === 1 ? ' dau-thang' : ''), 'aria-hidden': 'true', text: amChu }), h('span', { class: 'lich-mk', 'aria-hidden': 'true' }, mk));
          luoi.appendChild(o);
        })(MW.congNgay(tu, i));
      }
      trai.appendChild(luoi);
      trai.appendChild(h('p', { class: 'phu nho lich-chu-thich', text: '● Sự kiện   ☐ Việc đến hạn   ★ Ngày đáng nhớ   (số = số lượng trong ngày)' }));
      khung.appendChild(trai);

      /* Danh sách của ngày đang chọn */
      var cs = (dungBan(du, tt.chon, tt.chon)[tt.chon]) || { sk: [], viec: [], nho: [] };
      var pn = h('section', { class: 'the lich-ngay', 'aria-label': 'Chi tiết ngày ' + MW.ngayHienThi(tt.chon) });
      pn.appendChild(h('h2', { text: MW.ngayDayDu(tt.chon) + (tt.chon === du.hn ? ' · Hôm nay' : '') }));
      if (!cs.sk.length && !cs.viec.length && !cs.nho.length) {
        pn.appendChild(h('p', { class: 'phu', text: 'Không có sự kiện, việc đến hạn hay ngày đáng nhớ trong ngày này.' }));
        pn.appendChild(h('a', { class: 'nut', href: '#/su-kien/moi/' + tt.chon, text: '+ Thêm sự kiện ngày này' }));
      } else {
        if (cs.sk.length) { pn.appendChild(h('h3', { text: 'Sự kiện' })); var u1 = h('ul', { class: 'ds-lich' }); cs.sk.forEach(function (e) { u1.appendChild(dongSK(e, tt.chon)); }); pn.appendChild(u1); }
        if (cs.viec.length) {
          pn.appendChild(h('h3', { text: 'Việc đến hạn' }));
          var u2 = h('ul', { class: 'ds-viec' });
          cs.viec.forEach(function (t) { u2.appendChild(MW.viec.dongViec(t, { hn: du.hn, nhomMap: du.nhomMap, khiXong: nap })); });
          pn.appendChild(u2);
        }
        if (cs.nho.length) { pn.appendChild(h('h3', { text: 'Ngày đáng nhớ' })); var u3 = h('ul', { class: 'ds-lich' }); cs.nho.forEach(function (md) { u3.appendChild(MW.ngayNho.dongNho(md, tt.chon)); }); pn.appendChild(u3); }
      }
      phai.appendChild(pn);
      khung.appendChild(phai);
      hop.appendChild(khung);
      if (focusIso) { var f = hop.querySelector('[data-ngay="' + focusIso + '"]'); if (f) f.focus(); }
    }


    /* ---- Thanh chuyển kỳ dùng chung cho Tuần và Ngày: ‹ nhãn › [Nay] ---- */
    function thanhKy(nhan, truoc, sau, moTaTruoc, moTaSau, chuNay) {
      return h('div', { class: 'lich-hang lich-ky' },
        h('button', { type: 'button', class: 'nut nut-vuong', 'data-f': 'truoc', 'aria-label': moTaTruoc, text: '‹', onclick: truoc }),
        h('h2', { class: 'lich-thang-ten', 'aria-live': 'polite', text: nhan }),
        h('button', { type: 'button', class: 'nut nut-vuong', 'data-f': 'sau', 'aria-label': moTaSau, text: '›', onclick: sau }),
        h('button', { type: 'button', class: 'nut', 'data-f': 'nay', text: chuNay, onclick: function () { MW.lich.chonNgay(du.hn); ve('nay'); } }));
    }
    function datTieuDiem(f) {
      if (!f) return;
      var x = hop.querySelector('[data-f="' + f + '"]') || hop.querySelector('[data-ngay="' + f + '"]');
      if (x) x.focus();
    }
    function doiNgayChon(n, f) { MW.lich.chonNgay(MW.congNgay(tt.chon, n)); ve(f); }

    /* ---- Lịch tuần: 7 thẻ ngày (máy tính 7 cột, iPhone xếp dọc), kèm tỷ lệ hoàn thành tuần ---- */
    function veTuan(focus) {
      var ky = MW.baoCao ? MW.baoCao.khoangKy('tuan', tt.chon) : null;
      var tu = ky ? ky.tu : MW.congNgay(tt.chon, -(((new Date(+tt.chon.slice(0, 4), +tt.chon.slice(5, 7) - 1, +tt.chon.slice(8, 10)).getDay()) + 6) % 7));
      var den = MW.congNgay(tu, 6);
      var laTuanNay = du.hn >= tu && du.hn <= den;
      var so = MW.baoCao ? MW.baoCao.tuanSo(tu) : '';
      var khung = h('div', { class: 'lich-tuan' });
      khung.appendChild(thanhKy('Tuần ' + so + ' · ' + MW.ngayHienThi(tu) + ' – ' + MW.ngayHienThi(den),
        function () { doiNgayChon(-7, 'truoc'); }, function () { doiNgayChon(7, 'sau'); }, 'Tuần trước', 'Tuần sau', 'Tuần này'));
      /* Tỷ lệ hoàn thành tuần (quy tắc 6): Hoàn thành ÷ (Tổng − Hủy bỏ), theo hạn gốc */
      if (MW.baoCao) {
        var r = MW.baoCao.tinh(du.viec, ky, du.hn, du.nhomMap), mau = r.tong - r.huy;
        var chu = mau > 0 ? (laTuanNay ? 'Tuần này' : 'Tuần ' + so) + ': ' + r.xong + '/' + mau + ' việc xong (' + r.tiLe + '%)'
                          : (laTuanNay ? 'Tuần này' : 'Tuần ' + so) + ': chưa có việc nào tính tỷ lệ (–)';
        khung.appendChild(h('p', { class: 'lich-tile', role: 'status', 'data-tile': mau > 0 ? String(r.tiLe) : '' },
          h('strong', { text: chu }),
          mau > 0 ? h('span', { class: 'lich-tile-bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + r.tiLe + '%' })) : null));
      }
      var map = dungBan(du, tu, den);
      var luoi = h('div', { class: 'tuan-luoi' });
      for (var i = 0; i < 7; i++) {
        (function (iso, i) {
          var cs = map[iso] || { sk: [], viec: [], nho: [] };
          var thuc = h('section', { class: 'the tuan-the' + (iso === du.hn ? ' la-hom-nay' : '') + (iso === tt.chon ? ' dang-chon' : ''), 'data-ngay-the': iso, 'aria-label': MW.ngayDayDu(iso) });
          thuc.appendChild(h('div', { class: 'tuan-dau' },
            h('button', { type: 'button', class: 'tuan-dau-nut', 'data-ngay': iso, 'aria-label': MW.ngayDayDu(iso) + (iso === du.hn ? ', hôm nay' : '') + ': xem lịch ngày',
              onclick: function () { MW.lich.chonNgay(iso); tt.tab = 'ngay'; ve(); } },
              h('span', { class: 'tuan-thu', text: THU_NGAN[i] }), h('span', { class: 'tuan-so', text: MW.ngayHienThi(iso).slice(0, 5) }),
              iso === du.hn ? h('span', { class: 'tuan-nay', text: 'Hôm nay' }) : null),
            h('a', { class: 'nut nut-vuong tuan-them', href: '#/su-kien/moi/' + iso, 'aria-label': 'Thêm sự kiện ngày ' + MW.ngayHienThi(iso), text: '+' })));
          if (!cs.sk.length && !cs.viec.length && !cs.nho.length) {
            thuc.appendChild(h('p', { class: 'phu nho tuan-trong', text: 'Không có gì' }));
          } else {
            var ul = h('ul', { class: 'ds-lich tuan-ds' });
            cs.nho.forEach(function (md) { ul.appendChild(MW.ngayNho.dongNho(md, iso)); });
            cs.sk.forEach(function (e) { ul.appendChild(dongSK(e, iso)); });
            cs.viec.forEach(function (t) { ul.appendChild(MW.viec.dongViec(t, { hn: du.hn, nhomMap: du.nhomMap, khiXong: nap })); });
            thuc.appendChild(ul);
          }
          luoi.appendChild(thuc);
        })(MW.congNgay(tu, i), i);
      }
      khung.appendChild(luoi);
      hop.appendChild(khung);
      datTieuDiem(focus);
    }

    /* ---- Lịch ngày: "Cả ngày" + lưới giờ 00–24 ---- */
    var CAO_GIO = 52;                                                    // px mỗi giờ
    function phut(g) { return +g.slice(0, 2) * 60 + +g.slice(3, 5); }
    // Chia làn: sự kiện chồng giờ xếp cạnh nhau. Trả về mảng {e, tu, den, lan, soLan}
    function chiaLan(ds) {
      var it = ds.map(function (e) {
        var a = phut(e.gioBatDau), b = e.gioKetThuc && e.ngayKetThuc === e.ngayBatDau ? phut(e.gioKetThuc) : a + 60;
        if (b <= a) b = a + 60;
        return { e: e, tu: a, den: b, hien: Math.max(b, a + 30) };    // 'hien' = điểm cuối dùng để xét chồng (khối thấp nhất 30 phút)
      }).sort(function (x, y) { return x.tu - y.tu || y.den - x.den; });
      var nhom = [], cur = null;
      it.forEach(function (x) {
        if (!cur || x.tu >= cur.cuoi) { cur = { ds: [], cuoi: 0, lan: [] }; nhom.push(cur); }
        var l = 0; while (cur.lan[l] !== undefined && cur.lan[l] > x.tu) l++;
        cur.lan[l] = x.hien; x.lan = l; cur.ds.push(x);
        if (x.hien > cur.cuoi) cur.cuoi = x.hien;
      });
      nhom.forEach(function (g) { g.ds.forEach(function (x) { x.soLan = g.lan.length; }); });
      return it;
    }
    var RONG_TOI_THIEU = 96, LE_TRAI_LUOI = 62;     // L11: bề rộng tối thiểu một khối sự kiện; 56 px cột giờ + 6 px lề phải
    function veNgay(focus) {
      var iso = tt.chon;
      var cs = (dungBan(du, iso, iso)[iso]) || { sk: [], viec: [], nho: [] };
      var khung = h('div', { class: 'lich-ngay-xem' });
      khung.appendChild(thanhKy(MW.ngayDayDu(iso) + (iso === du.hn ? ' · Hôm nay' : ''),
        function () { doiNgayChon(-1, 'truoc'); }, function () { doiNgayChon(1, 'sau'); }, 'Ngày trước', 'Ngày sau', 'Nay'));
      var caNgay = cs.sk.filter(function (e) { return e.canNgay || !e.gioBatDau || e.ngayBatDau !== e.ngayKetThuc; });
      var coGio = cs.sk.filter(function (e) { return caNgay.indexOf(e) < 0; });
      var pc = h('section', { class: 'the ln-ca', 'aria-label': 'Cả ngày' }, h('h3', { text: 'Cả ngày' }));
      if (!caNgay.length && !cs.viec.length && !cs.nho.length) pc.appendChild(h('p', { class: 'phu nho', text: 'Không có mục cả ngày.' }));
      else {
        var ul = h('ul', { class: 'ds-lich' });
        cs.nho.forEach(function (md) { ul.appendChild(MW.ngayNho.dongNho(md, iso)); });
        caNgay.forEach(function (e) { ul.appendChild(dongSK(e, iso)); });
        cs.viec.forEach(function (t) { ul.appendChild(MW.viec.dongViec(t, { hn: du.hn, nhomMap: du.nhomMap, khiXong: nap })); });
        pc.appendChild(ul);
      }
      khung.appendChild(pc);

      var cuon = h('div', { class: 'ln-cuon', tabindex: '0', role: 'region', 'aria-label': 'Lưới giờ ngày ' + MW.ngayHienThi(iso) });
      var luoi = h('div', { class: 'ln-luoi', style: 'height:' + (24 * CAO_GIO) + 'px' });
      for (var g = 0; g < 24; g++) {
        luoi.appendChild(h('div', { class: 'ln-gio', style: 'top:' + (g * CAO_GIO) + 'px' }, h('span', { text: (g < 10 ? '0' : '') + g + ':00' })));
      }
      var lop = h('div', { class: 'ln-lop' });
      var sm = Infinity, lanMax = 1;
      var dsLan = chiaLan(coGio);
      dsLan.forEach(function (x) { if (x.soLan > lanMax) lanMax = x.soLan; });
      luoi.style.minWidth = (LE_TRAI_LUOI + lanMax * RONG_TOI_THIEU) + 'px';   // L11: mỗi khối chồng giờ rộng ≥ 96 px, thiếu chỗ thì cuộn ngang
      dsLan.forEach(function (x) {
        var e = x.e, cao = Math.max((x.den - x.tu) * CAO_GIO / 60, 30);
        if (x.tu < sm) sm = x.tu;
        var phu = [chuoiGio(e)]; if (e.diaDiem) phu.push(e.diaDiem);
        lop.appendChild(h('a', { class: 'ln-sk', href: '#/su-kien/' + encodeURIComponent(e.id), 'data-sk': e.id,
          'aria-label': e.ten + ', ' + chuoiGio(e) + (e.diaDiem ? ', ' + e.diaDiem : ''), title: e.ten,
          style: 'top:' + (x.tu * CAO_GIO / 60) + 'px;height:' + cao + 'px;left:' + (x.lan * 100 / x.soLan) + '%;width:' + (100 / x.soLan) + '%' },
          h('strong', { text: e.ten }), h('span', { class: 'nho', text: phu.join(' · ') })));
      });
      if (iso === du.hn) {
        var nay = new Date(), ph = nay.getHours() * 60 + nay.getMinutes();
        lop.appendChild(h('div', { class: 'ln-bay-gio', 'aria-hidden': 'true', style: 'top:' + (ph * CAO_GIO / 60) + 'px' }));
      }
      luoi.appendChild(lop);
      cuon.appendChild(luoi);
      if (!coGio.length) khung.appendChild(h('p', { class: 'phu nho', text: 'Không có sự kiện theo giờ trong ngày này.' }));
      var nhac = h('p', { class: 'phu nho ln-keo-ngang', hidden: true, text: 'Kéo ngang để xem hết' });
      khung.appendChild(nhac);
      khung.appendChild(cuon);
      khung.appendChild(h('div', { class: 'hang-nut' }, h('a', { class: 'nut', href: '#/su-kien/moi/' + iso, text: '+ Thêm sự kiện ngày này' })));
      hop.appendChild(khung);
      nhac.hidden = !(cuon.scrollWidth > cuon.clientWidth + 1);
      cuon.scrollTop = Math.max(0, (sm === Infinity ? 7 * 60 : sm) * CAO_GIO / 60 - 8);
      datTieuDiem(focus);
    }

    /* ---- Danh sách sắp tới ---- */
    function veSapToi() {
      var tu = du.hn, den = MW.congNgay(tu, tt.soNgay - 1);
      var map = dungBan(du, tu, den);
      var cacNgay = Object.keys(map).sort();
      hop.appendChild(h('p', { class: 'phu nho', text: 'Từ hôm nay (' + MW.ngayHienThi(tu) + ') đến ' + MW.ngayHienThi(den) + '.' }));
      if (!cacNgay.length) {
        hop.appendChild(ui.trangThaiTrong('Chưa có gì sắp tới', 'Không có sự kiện, việc đến hạn hay ngày đáng nhớ trong ' + tt.soNgay + ' ngày tới.',
          h('a', { class: 'nut nut-chinh', href: '#/su-kien/moi/' + tu, text: '+ Thêm sự kiện' })));
      }
      cacNgay.forEach(function (iso) {
        var cs = map[iso];
        var chuHn = iso === tu ? ' · Hôm nay' : iso === MW.congNgay(tu, 1) ? ' · Ngày mai' : '';
        var ul = h('ul', { class: 'ds-lich' });
        cs.sk.forEach(function (e) { ul.appendChild(dongSK(e, iso)); });
        cs.viec.forEach(function (t) { ul.appendChild(MW.viec.dongViec(t, { hn: du.hn, nhomMap: du.nhomMap, khiXong: nap })); });
        cs.nho.forEach(function (md) { ul.appendChild(MW.ngayNho.dongNho(md, iso)); });
        hop.appendChild(h('section', { class: 'the lich-ngay' }, h('h2', { text: MW.ngayDayDu(iso) + chuHn }), ul));
      });
      hop.appendChild(h('button', { type: 'button', class: 'nut', text: 'Xem thêm 30 ngày', onclick: function () { tt.soNgay += 30; ve(); } }));
    }

    var khiDoiMq = function () { ui.lamMoi(); };
    var khiTrangThai = function () { if (du) nap(); };
    var khiNhip = function () { if (du && MW.homNayISO() !== du.hn) nap(); };
    MW.bus.on('lamMoiDuLieu', khiTrangThai); MW.bus.on('nhip60', khiNhip); MW.bus.on('quayLai', khiNhip);
    if (MQ.addEventListener) MQ.addEventListener('change', khiDoiMq);

    return nap().then(function () {
      return function () {
        MW.bus.off('lamMoiDuLieu', khiTrangThai); MW.bus.off('nhip60', khiNhip); MW.bus.off('quayLai', khiNhip);
        if (MQ.removeEventListener) MQ.removeEventListener('change', khiDoiMq);
      };
    });
  }

  ui.dangKy({ id: 'lich', ten: 'Lịch', bieuTuong: '▦', vung: 'chinh', thuTu: 30, ve: veLich });
  ui.dangKy({ id: 'su-kien', ten: 'Sự kiện', bieuTuong: '▪', vung: 'an', thuTu: 97, thuocVe: 'lich',
    ve: function (vung, ctx) {
      return veFormSK(vung, ctx.tham[0] || 'moi', ctx.tham[1]).then(function () { return function () { ui.danhDauChuaLuu('su-kien-form', false); }; });
    } });
})();
