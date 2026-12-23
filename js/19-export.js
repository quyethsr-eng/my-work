/* =====================================================================
   MY WORK – 19-export.js
   Xuất ra ngoài (v1.1): CSV (việc, sự kiện, ngày đáng nhớ, việc trong kỳ báo cáo) và lịch .ics.
   - Chỉ ĐỌC dữ liệu; không ghi gì vào IndexedDB, không ghi "Sao lưu gần nhất".
   - Giao tệp bằng cơ chế của Sao lưu (iPhone: bảng chia sẻ; Windows: tải xuống).
   - CSV: UTF-8 có BOM, dấu phân cách ; (đổi được sang ,), ngày dd/mm/yyyy,
     ô bắt đầu bằng = + - @ được chèn dấu ' để Excel không chạy thành công thức.
   - .ics: chỉ sự kiện và hạn việc chưa xong (ngày đáng nhớ KHÔNG đưa vào); UID cố định để nhập lại không nhân đôi.
   - Việc trong Thùng rác không bao giờ có mặt (các hàm tải đã loại bỏ).
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- CSV (hàm thuần) ---------- */
  function csvO(v, dau) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (s.indexOf('"') >= 0 || s.indexOf(';') >= 0 || s.indexOf(',') >= 0 || /[\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  // hang: mảng các mảng ô; hàng đầu là tiêu đề
  function taoCsv(hang, dau) {
    dau = dau === ',' ? ',' : ';';
    return '\uFEFF' + hang.map(function (r) { return r.map(function (o) { return csvO(o, dau); }).join(dau); }).join('\r\n') + '\r\n';
  }
  function luc(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  var CoKhong = function (b) { return b ? 'Có' : 'Không'; };

  function hangViec(ds, nhomMap, tuy) {
    tuy = tuy || {};
    var tieu = ['Mã', 'Tên việc', 'Mô tả', 'Nhóm', 'Từ khóa', 'Ngày bắt đầu', 'Hạn', 'Giờ hạn', 'Hạn gốc', 'Ưu tiên', 'Trạng thái', 'Tiến độ (%)',
      'Ngày hoàn thành', 'Số lần dời hạn', 'Việc định kỳ', 'Ghi chú', 'Kết quả', 'Ngày tạo'];
    if (tuy.phanLoai) tieu.push('Đúng/trễ hạn');
    tieu.push('Việc con');                                  // v1.3: cột cuối
    var hang = [tieu];
    ds.forEach(function (t) {
      var r = [t.ma, t.ten, t.moTa, t.nhomId && nhomMap && nhomMap[t.nhomId] ? nhomMap[t.nhomId].ten : 'Chưa phân nhóm', (t.tuKhoa || []).join(', '),
        MW.ngayHienThi(t.ngayBatDau), MW.ngayHienThi(t.han), t.gioHan || '', MW.ngayHienThi(t.hanGoc),
        MW.danhMuc.ten('uuTien', t.uuTien), MW.danhMuc.ten('trangThai', t.trangThai), t.tienDo,
        MW.ngayHienThi(t.ngayHoanThanh), t.soLanDoi || 0, t.ruleId ? 'Có' : '', t.ghiChu, t.ketQua, luc(t.ngayTao)];
      if (tuy.phanLoai) { var pl = tuy.phanLoai(t); r.push(pl === 'dung' ? 'Đúng hạn' : pl === 'tre' ? 'Trễ hạn' : ''); }
      r.push(t.viecCon && t.viecCon.length ? MW.viecCon.chu(t.viecCon) + ' việc con' : '');   // v1.3 (có chữ để Excel không đổi "2/5" thành ngày)
      hang.push(r);
    });
    return hang;
  }
  function hangSuKien(ds, viecMa) {
    var hang = [['Tên sự kiện', 'Loại', 'Ngày bắt đầu', 'Giờ bắt đầu', 'Ngày kết thúc', 'Giờ kết thúc', 'Cả ngày', 'Địa điểm', 'Mô tả', 'Nhắc trước (ngày)', 'Việc liên quan']];
    ds.forEach(function (e) {
      hang.push([e.ten, MW.tenTheoMa(MW.LOAI_SU_KIEN, e.loai), MW.ngayHienThi(e.ngayBatDau), e.canNgay ? '' : e.gioBatDau, MW.ngayHienThi(e.ngayKetThuc),
        e.canNgay ? '' : e.gioKetThuc, CoKhong(e.canNgay), e.diaDiem, e.moTa, (e.nhacTruoc || []).join(', '), e.taskId && viecMa ? (viecMa[e.taskId] || '') : '']);
    });
    return hang;
  }
  function hangNgayNho(ds) {
    var hang = [['Tên', 'Loại', 'Ngày', 'Tháng', 'Năm gốc', 'Lịch', 'Ngày dương kế tiếp', 'Nhắc trước (ngày)', 'Ghi chú']];
    var hn = MW.homNayISO();
    ds.forEach(function (m) {
      var kt = MW.ngayNho.ngayKeTiep(m, hn);
      hang.push([m.ten, MW.tenTheoMa(MW.LOAI_NGAY_NHO, m.loai), m.ngay, m.thang, m.namGoc == null ? '' : m.namGoc, m.loaiLich === 'am' ? 'Âm lịch' : 'Dương lịch',
        kt ? MW.ngayHienThi(kt) : '', (m.nhacTruoc || []).join(', '), m.ghiChu]);
    });
    return hang;
  }

  /* ---------- .ics (hàm thuần) ---------- */
  function thoat(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }
  // Gập dòng: tối đa 75 byte UTF-8 mỗi dòng (kể cả dấu cách đầu dòng nối), không cắt giữa ký tự
  function gapDong(dong) {
    var enc = new TextEncoder(), kq = [], cur = '', n = 0;
    for (var ch of dong) {
      var b = enc.encode(ch).length;
      if (n + b > 75) { kq.push(cur); cur = ' '; n = 1; }
      cur += ch; n += b;
    }
    kq.push(cur);
    return kq.join('\r\n');
  }
  function ngayI(iso) { return String(iso).replace(/-/g, ''); }
  function gioI(iso, gio) { return ngayI(iso) + 'T' + gio.slice(0, 2) + gio.slice(3, 5) + '00'; }
  function phutCuaGio(g) { return +g.slice(0, 2) * 60 + +g.slice(3, 5); }
  function congPhutLocal(iso, gio, phut) {
    var d = new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +gio.slice(0, 2), +gio.slice(3, 5) + phut, 0);
    return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + p2(d.getHours()) + p2(d.getMinutes()) + '00';
  }
  function utc(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z'); }
  function thoiLuong(phut) {
    if (phut === 0) return 'PT0S';
    var dau = phut < 0 ? '-' : '', m = Math.abs(phut), d = Math.floor(m / 1440), r = m % 1440, g = Math.floor(r / 60), ph = r % 60;
    return dau + 'P' + (d ? d + 'D' : '') + (g || ph ? 'T' + (g ? g + 'H' : '') + (ph ? ph + 'M' : '') : '');
  }
  function dsNgayNhac(a) {
    if (!Array.isArray(a)) return [0];
    var kq = [];
    a.forEach(function (n) { n = Number(n); if (isFinite(n) && n >= 0 && n <= 365 && Math.floor(n) === n && kq.indexOf(n) < 0) kq.push(n); });
    return kq;
  }
  function dsGioNhac(a) {
    var kq = [];
    (Array.isArray(a) ? a : []).forEach(function (g) { if (MW.laGio(g) && kq.indexOf(g) < 0) kq.push(g); });
    return kq.length ? kq : ['11:00', '16:00'];
  }
  // Mốc báo (phút so với DTSTART) – cùng quy tắc với nhắc trong ứng dụng (14-reminders.js)
  //  gioBD: giờ bắt đầu nếu sự kiện có giờ (mốc "đúng lúc" = đúng giờ đó); gioRieng: giờ riêng của việc (gioHan)
  function mocBao(nhacTruoc, gioNhac, gioBD, gioRieng) {
    var kq = [];
    var them = function (p) { if (kq.indexOf(p) < 0) kq.push(p); };
    dsNgayNhac(nhacTruoc).forEach(function (n) {
      if (gioBD) {
        if (n === 0) them(0); else them(phutCuaGio(gioNhac[0]) - phutCuaGio(gioBD) - n * 1440);
      } else if (n === 0) {
        (gioRieng && MW.laGio(gioRieng) ? [gioRieng] : gioNhac).forEach(function (g) { them(phutCuaGio(g)); });
      } else them(phutCuaGio(gioNhac[0]) - n * 1440);
    });
    return kq;
  }
  function veBao(dong, phut, tieuDe) {
    dong.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + thoat(tieuDe), 'TRIGGER:' + thoiLuong(phut), 'END:VALARM');
  }

  /* du = { viec[] (chưa vào Thùng rác), suKien[], nhom{}, viecMa{} }, tuy = { gioNhac, nhacBat, bayGio(ms) }
     -> { text, soSuKien, soHanViec } */
  function taoIcs(du, tuy) {
    tuy = tuy || {};
    var gioNhac = dsGioNhac(tuy.gioNhac), bat = tuy.nhacBat || {}, bay = tuy.bayGio || Date.now();
    var dong = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MY WORK//VI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:MY WORK'];
    var soSK = 0, soHan = 0;

    var sk = (du.suKien || []).filter(function (e) { return e.daXoa !== 1 && MW.laNgayISO(e.ngayBatDau); }).sort(function (a, b) {
      return a.ngayBatDau < b.ngayBatDau ? -1 : a.ngayBatDau > b.ngayBatDau ? 1 : String(a.gioBatDau || '').localeCompare(String(b.gioBatDau || '')) || (a.id < b.id ? -1 : 1);
    });
    sk.forEach(function (e) {
      var ketThuc = MW.laNgayISO(e.ngayKetThuc) && e.ngayKetThuc >= e.ngayBatDau ? e.ngayKetThuc : e.ngayBatDau;
      var coGio = !e.canNgay && MW.laGio(e.gioBatDau);
      dong.push('BEGIN:VEVENT', 'UID:sk-' + e.id + '@mywork', 'DTSTAMP:' + utc(e.ngayCapNhat || bay));
      if (coGio) {
        dong.push('DTSTART:' + gioI(e.ngayBatDau, e.gioBatDau));
        var cuoi;
        if (MW.laGio(e.gioKetThuc) && (ketThuc > e.ngayBatDau || e.gioKetThuc > e.gioBatDau)) cuoi = gioI(ketThuc, e.gioKetThuc);
        else if (ketThuc > e.ngayBatDau) cuoi = ngayI(MW.congNgay(ketThuc, 1)) + 'T000000';       // nhiều ngày, không giờ kết thúc: đến hết ngày cuối
        else cuoi = congPhutLocal(e.ngayBatDau, e.gioBatDau, 60);                                  // không giờ kết thúc: dài 1 giờ
        dong.push('DTEND:' + cuoi);
      } else {
        dong.push('DTSTART;VALUE=DATE:' + ngayI(e.ngayBatDau), 'DTEND;VALUE=DATE:' + ngayI(MW.congNgay(ketThuc, 1)));
      }
      dong.push('SUMMARY:' + thoat(e.ten));
      var mt = [MW.tenTheoMa(MW.LOAI_SU_KIEN, e.loai)];
      if (e.moTa) mt.push(e.moTa);
      if (e.taskId && du.viecMa && du.viecMa[e.taskId]) mt.push('Việc liên quan: ' + du.viecMa[e.taskId]);
      dong.push('DESCRIPTION:' + thoat(mt.join('\n')));
      if (e.diaDiem) dong.push('LOCATION:' + thoat(e.diaDiem));
      if (bat.suKien !== false) mocBao(e.nhacTruoc, gioNhac, coGio ? e.gioBatDau : null, null).forEach(function (p) { veBao(dong, p, e.ten); });
      dong.push('END:VEVENT');
      soSK++;
    });

    var vi = (du.viec || []).filter(function (t) { return t.daXoa !== 1 && t.han && MW.laNgayISO(t.han) && t.trangThai !== 'hoan_thanh' && t.trangThai !== 'huy_bo'; })
      .sort(function (a, b) { return a.han < b.han ? -1 : a.han > b.han ? 1 : (a.ma < b.ma ? -1 : 1); });
    vi.forEach(function (t) {
      var ten = 'Hạn: ' + t.ma + ' ' + t.ten;
      dong.push('BEGIN:VEVENT', 'UID:viec-' + t.id + '@mywork', 'DTSTAMP:' + utc(t.ngayCapNhat || bay),
        'DTSTART;VALUE=DATE:' + ngayI(t.han), 'DTEND;VALUE=DATE:' + ngayI(MW.congNgay(t.han, 1)), 'TRANSP:TRANSPARENT', 'SUMMARY:' + thoat(ten));
      var mt = ['Ưu tiên: ' + MW.danhMuc.ten('uuTien', t.uuTien), 'Trạng thái: ' + MW.danhMuc.ten('trangThai', t.trangThai)];
      if (t.nhomId && du.nhom && du.nhom[t.nhomId]) mt.push('Nhóm: ' + du.nhom[t.nhomId].ten);
      if (t.gioHan) mt.push('Giờ hạn: ' + t.gioHan);
      if (t.moTa) mt.push(t.moTa);
      dong.push('DESCRIPTION:' + thoat(mt.join('\n')));
      if (bat.viecDenHan !== false) mocBao(t.nhacTruoc, gioNhac, null, t.gioHan).forEach(function (p) { veBao(dong, p, ten); });
      dong.push('END:VEVENT');
      soHan++;
    });
    dong.push('END:VCALENDAR');
    return { text: dong.map(gapDong).join('\r\n') + '\r\n', soSuKien: soSK, soHanViec: soHan };
  }

  /* ---------- Giao tệp ---------- */
  function tenTepXuat(loai, duoi) {
    var d = new Date();
    return 'mywork_' + loai + '_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '.' + duoi;
  }
  function giao(ten, text, mime, nhanTep) {
    var f = { ten: ten, blob: new Blob([text], { type: mime }), loai: mime, nhanTep: nhanTep };
    return MW.saoLuu.giaoTep(f);          // true = đã giao; false = người dùng hủy
  }
  function dau() { return MW.caiDat.get('dauCsv') === ',' ? ',' : ';'; }
  function xuatCsv(loai, hang, nhanTep) {
    var n = hang.length - 1;
    if (n < 1) { ui.toast('Chưa có dòng nào để xuất.'); return Promise.resolve(false); }
    return giao(tenTepXuat(loai, 'csv'), taoCsv(hang, dau()), 'text/csv;charset=utf-8', nhanTep || 'Tệp CSV').then(function (ok) {
      if (ok) ui.toast('Đã xuất ' + MW.soHienThi(n) + ' dòng.');
      return ok;
    });
  }

  /* ---------- Xuất từ nơi khác ---------- */
  // Danh sách việc đang hiển thị ở màn Công việc (đã lọc, đã sắp xếp)
  function xuatViec(ds, nhomMap) { return xuatCsv('viec', hangViec(ds, nhomMap), 'Danh sách việc'); }
  // Việc trong kỳ báo cáo
  function xuatViecKy(ds, nhomMap, ky, phanLoai) {
    return xuatCsv('baocao_' + ngayI(ky.tu) + '-' + ngayI(ky.den), hangViec(ds, nhomMap, { phanLoai: phanLoai }), 'Việc trong kỳ báo cáo');
  }

  /* ---------- Màn hình "Xuất ra ngoài" ---------- */
  function lamViec(nut, viec) {
    nut.disabled = true;
    return Promise.resolve().then(viec).catch(function (e) { ui.toast(MW.loiChu(e, 'Xuất tệp'), { loai: 'loi' }); })
      .then(function () { nut.disabled = false; });
  }
  function dong(tieu, mota, nut) {
    return h('div', { class: 'xuat-dong' }, h('div', { class: 'xuat-nd' }, h('strong', { text: tieu }), h('span', { class: 'phu nho', text: mota })), nut);
  }
  function veXuat(vung) {
    vung.appendChild(ui.tieuDe('Xuất ra ngoài', { quayLai: 'them' }));
    var goc = h('div', { class: 'luoi-the' });
    vung.appendChild(goc);

    /* CSV */
    var tC = h('section', { class: 'the' }, h('h2', { text: 'Danh sách (CSV)' }),
      h('p', { class: 'phu nho', text: 'Mở bằng Excel. Tệp mã hóa UTF-8 để hiện đúng tiếng Việt, ngày dạng dd/mm/yyyy. Việc trong Thùng rác không được xuất.' }));
    var phamVi = h('select', { class: 'o-nhap', id: 'xuat-pham-vi', 'aria-label': 'Phạm vi danh sách việc' },
      h('option', { value: 'tat', text: 'Tất cả việc' }), h('option', { value: 'chua', text: 'Chỉ việc chưa xong' }));
    tC.appendChild(ui.truong('Phạm vi danh sách việc', phamVi));
    var nutViec = h('button', { type: 'button', class: 'nut nut-chinh', id: 'xuat-viec', text: 'Xuất', 'aria-label': 'Xuất danh sách việc CSV', onclick: function () {
      lamViec(nutViec, function () {
        return MW.viec.tai().then(function (d) {
          var ds = phamVi.value === 'chua' ? d.viec.filter(function (t) { return !MW.viec.laDong(t); }) : d.viec;
          ds = ds.slice().sort(MW.viec.soSanhHan);
          return xuatCsv('viec', hangViec(ds, d.nhomMap), 'Danh sách việc');
        });
      });
    } });
    var nutSk = h('button', { type: 'button', class: 'nut nut-chinh', id: 'xuat-sukien', text: 'Xuất', 'aria-label': 'Xuất sự kiện CSV', onclick: function () {
      lamViec(nutSk, function () {
        return Promise.all([MW.suKien.tai(), MW.viec.tai()]).then(function (r) {
          var ma = {}; r[1].viec.concat(r[1].rac).forEach(function (t) { ma[t.id] = t.ma; });
          var ds = r[0].sk.slice().sort(MW.suKien.soSanh ? function (a, b) { return a.ngayBatDau < b.ngayBatDau ? -1 : a.ngayBatDau > b.ngayBatDau ? 1 : MW.suKien.soSanh(a, b); } : undefined);
          return xuatCsv('sukien', hangSuKien(ds, ma), 'Danh sách sự kiện');
        });
      });
    } });
    var nutNn = h('button', { type: 'button', class: 'nut nut-chinh', id: 'xuat-ngaynho', text: 'Xuất', 'aria-label': 'Xuất ngày đáng nhớ CSV', onclick: function () {
      lamViec(nutNn, function () {
        return MW.ngayNho.tai().then(function (ds) {
          ds = ds.slice().sort(function (a, b) { return a.thang - b.thang || a.ngay - b.ngay || String(a.ten).localeCompare(String(b.ten), 'vi'); });
          return xuatCsv('ngaynho', hangNgayNho(ds), 'Danh sách ngày đáng nhớ');
        });
      });
    } });
    tC.appendChild(dong('Danh sách việc', 'Mã, tên, nhóm, hạn, ưu tiên, trạng thái…', nutViec));
    tC.appendChild(dong('Sự kiện', 'Tên, ngày giờ, địa điểm, nhắc trước…', nutSk));
    tC.appendChild(dong('Ngày đáng nhớ', 'Tên, ngày, tháng, năm gốc, lịch (dương/âm), ngày dương kế tiếp…', nutNn));
    var cd = MW.caiDat.get('dauCsv') === ',' ? ',' : ';';
    var rd = function (gt, nhan) {
      var r = h('input', { type: 'radio', name: 'dau-csv', value: gt, checked: cd === gt, onchange: function () {
        if (!r.checked) return;
        MW.caiDat.set('dauCsv', gt).then(function () { ui.toast('Đã lưu dấu phân cách'); MW.bus.emit('caiDatDoi', 'dauCsv'); })
          .catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu cài đặt'), { loai: 'loi' }); });
      } });
      return h('label', { class: 'dong-bat' }, r, h('span', { text: nhan }));
    };
    tC.appendChild(h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Dấu phân cách cột' }),
      rd(';', 'Dấu chấm phẩy ;  (Excel tiếng Việt)'), rd(',', 'Dấu phẩy ,  (Excel tiếng Anh, Google Sheets)')));
    tC.appendChild(h('p', { class: 'phu nho', text: 'Muốn xuất việc trong một kỳ: vào Báo cáo → Xuất CSV. Muốn xuất đúng danh sách đang lọc: vào Công việc → Xuất CSV.' }));
    goc.appendChild(tC);

    /* .ics */
    var tI = h('section', { class: 'the' }, h('h2', { text: 'Lịch (.ics)' }),
      h('p', { class: 'phu nho', text: 'Gồm sự kiện và hạn của việc chưa xong (hạn việc thành sự kiện cả ngày "Hạn: CV… tên"). Không gồm ngày đáng nhớ.' }));
    var nutIcs = h('button', { type: 'button', class: 'nut nut-chinh', id: 'xuat-ics', text: 'Xuất', 'aria-label': 'Xuất lịch ics', onclick: function () {
      lamViec(nutIcs, function () {
        return Promise.all([MW.suKien.tai(), MW.viec.tai()]).then(function (r) {
          var ma = {}; r[1].viec.concat(r[1].rac).forEach(function (t) { ma[t.id] = t.ma; });
          var kq = taoIcs({ viec: r[1].viec, suKien: r[0].sk, nhom: r[1].nhomMap, viecMa: ma },
            { gioNhac: MW.caiDat.get('gioNhac'), nhacBat: MW.caiDat.get('nhacBat') });
          var tong = kq.soSuKien + kq.soHanViec;
          if (!tong) { ui.toast('Chưa có sự kiện hoặc hạn việc nào để xuất.'); return false; }
          return giao(tenTepXuat('lich', 'ics'), kq.text, 'text/calendar;charset=utf-8', 'Tệp lịch').then(function (ok) {
            if (ok) ui.toast('Đã xuất ' + MW.soHienThi(tong) + ' mục (' + kq.soSuKien + ' sự kiện, ' + kq.soHanViec + ' hạn việc).');
            return ok;
          });
        });
      });
    } });
    tI.appendChild(dong('Sự kiện + hạn việc chưa xong', 'Có chuông báo theo "nhắc trước" và giờ nhắc trong Cài đặt.', nutIcs));
    tI.appendChild(h('p', { class: 'phu nho', text: 'Đưa vào Lịch iPhone: xuất tệp, chọn Lưu vào Tệp, mở tệp .ics rồi bấm "Thêm tất cả". Nhập lại cùng tệp không làm nhân đôi.' }));
    tI.appendChild(h('p', { class: 'canh-bao', text: 'Chỉ một chiều: việc đã xong hoặc đã xóa trong MY WORK không tự mất khỏi Lịch iPhone. Muốn dọn, hãy xóa lịch đã nhập trong ứng dụng Lịch rồi nhập lại tệp mới.' }));
    goc.appendChild(tI);
    return null;
  }

  MW.xuat = { csvO: csvO, taoCsv: taoCsv, hangViec: hangViec, hangSuKien: hangSuKien, hangNgayNho: hangNgayNho,
    thoat: thoat, gapDong: gapDong, thoiLuong: thoiLuong, mocBao: mocBao, taoIcs: taoIcs,
    xuatViec: xuatViec, xuatViecKy: xuatViecKy };

  ui.dangKy({ id: 'xuat', ten: 'Xuất ra ngoài', bieuTuong: '⇪', vung: 'them', thuTu: 25, moTa: 'CSV cho Excel, lịch .ics cho iPhone', ve: veXuat });
})();
