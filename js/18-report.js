/* =====================================================================
   MY WORK – 18-report.js (v1.1, luồng 2)
   Màn Báo cáo: kỳ Ngày / Tuần / Tháng / Năm, số liệu và 4 biểu đồ SVG tự vẽ.
   Quy ước (YC-20261222-02, điểm 7 và 8):
   - Việc thuộc kỳ theo HẠN GỐC (hanGoc, nếu trống thì han); không có hạn thì theo ngày tạo.
   - Tỷ lệ hoàn thành = Hoàn thành ÷ (Tổng − Hủy bỏ); mẫu số 0 thì hiện "–".
   - Đúng hạn: Hoàn thành, ngày hoàn thành ≤ hạn gốc.
     Trễ hạn: Hoàn thành sau hạn gốc, hoặc chưa xong (Chưa bắt đầu / Đang thực hiện) mà hạn gốc đã qua.
     Hủy bỏ không tính; Tạm hoãn không tính trễ; việc không có hạn không xếp đúng/trễ.
   Nhãn do người dùng đặt (tên nhóm…) luôn đưa vào bằng textContent, không qua innerHTML.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;
  var NS = 'http://www.w3.org/2000/svg';
  var THU_NGAN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];      // tuần bắt đầu Thứ Hai
  var MAU_DUNG = '#16a34a', MAU_TRE = '#ef4444';
  var TOI_DA_TRE = 20, TOI_DA_NHOM = 8;

  /* ---------- Ngày tháng (hàm thuần, theo giờ địa phương) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dt(i) { var a = i.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function isoCua(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function thuSo(i) { return (dt(i).getDay() + 6) % 7; }            // 0 = Thứ Hai … 6 = Chủ nhật
  function cuoiThang(i) { var y = +i.slice(0, 4), m = +i.slice(5, 7); return y + '-' + p2(m) + '-' + p2(new Date(y, m, 0).getDate()); }
  function dauThangCong(i, n) { return isoCua(new Date(+i.slice(0, 4), +i.slice(5, 7) - 1 + n, 1)); }
  function ngayTaoISO(ms) { return ms ? isoCua(new Date(ms)) : ''; }
  function tuanSo(thuHai) {          // số tuần ISO của tuần bắt đầu bằng thuHai (tính theo thứ Năm của tuần)
    var t = MW.congNgay(thuHai, 3);
    return Math.floor(MW.soNgayGiua(t.slice(0, 4) + '-01-01', t) / 7) + 1;
  }
  function ngayThang(i) { return i.slice(8, 10) + '/' + i.slice(5, 7); }

  /* Khoảng của kỳ + các mốc con cho biểu đồ 4 */
  function khoangKy(loai, neo) {
    var tu, den, nhan, moc = [], i, n, c, ket;
    if (loai === 'ngay') {
      tu = den = neo; nhan = MW.ngayDayDu(neo);
      for (i = 6; i >= 0; i--) { n = MW.congNgay(neo, -i); moc.push({ tu: n, den: n, nhan: THU_NGAN[thuSo(n)] + ' ' + ngayThang(n), day: ngayThang(n) }); }
    } else if (loai === 'tuan') {
      tu = MW.congNgay(neo, -thuSo(neo)); den = MW.congNgay(tu, 6);
      nhan = 'Tuần ' + tuanSo(tu) + ' · ' + MW.ngayHienThi(tu) + ' – ' + MW.ngayHienThi(den);
      for (i = 0; i < 7; i++) { n = MW.congNgay(tu, i); moc.push({ tu: n, den: n, nhan: THU_NGAN[i] + ' ' + ngayThang(n), day: THU_NGAN[i] }); }
    } else if (loai === 'thang') {
      tu = neo.slice(0, 8) + '01'; den = cuoiThang(neo);
      nhan = 'Tháng ' + neo.slice(5, 7) + '/' + neo.slice(0, 4);
      c = tu;
      while (c <= den) {
        ket = MW.congNgay(c, 6 - thuSo(c)); if (ket > den) ket = den;
        moc.push({ tu: c, den: ket, nhan: c === ket ? ngayThang(c) : ngayThang(c) + '–' + ngayThang(ket), day: c.slice(8, 10) + (c === ket ? '' : '–' + ket.slice(8, 10)) });
        c = MW.congNgay(ket, 1);
      }
    } else {
      var nam = neo.slice(0, 4);
      tu = nam + '-01-01'; den = nam + '-12-31'; nhan = 'Năm ' + nam;
      for (i = 1; i <= 12; i++) { c = nam + '-' + p2(i) + '-01'; moc.push({ tu: c, den: cuoiThang(c), nhan: 'Tháng ' + i + '/' + nam, day: 'T' + i }); }
    }
    return { loai: loai, tu: tu, den: den, nhan: nhan, moc: moc };
  }
  function doiKy(loai, neo, huong) {
    if (loai === 'ngay') return MW.congNgay(neo, huong);
    if (loai === 'tuan') return MW.congNgay(neo, 7 * huong);
    if (loai === 'thang') return dauThangCong(neo, huong);
    return (+neo.slice(0, 4) + huong) + '-01-01';
  }

  /* ---------- Quy tắc tính (hàm thuần) ---------- */
  function dangMo(t) { return t.trangThai === 'chua_bat_dau' || t.trangThai === 'dang_thuc_hien'; }
  function hanGocCua(t) { return t.hanGoc || t.han || ''; }
  function ngayThuoc(t) { return hanGocCua(t) || ngayTaoISO(t.ngayTao); }
  // '' = không xếp; 'dung' | 'tre'
  function phanLoai(t, hn) {
    var g = hanGocCua(t);
    if (!g) return '';
    if (t.trangThai === 'hoan_thanh') { var nx = t.ngayHoanThanh || ngayTaoISO(t.ngayCapNhat) || g; return nx <= g ? 'dung' : 'tre'; }
    if (dangMo(t) && g < hn) return 'tre';
    return '';
  }
  // Việc thuộc kỳ (cùng quy tắc với tinh): dùng cho Xuất CSV
  function viecTrongKy(viec, ky) {
    return viec.filter(function (t) { if (t.daXoa === 1) return false; var ng = ngayThuoc(t); return !!ng && ng >= ky.tu && ng <= ky.den; })
      .sort(function (a, b) { var x = hanGocCua(a), y = hanGocCua(b); return x < y ? -1 : x > y ? 1 : (a.ma < b.ma ? -1 : 1); });
  }
  function tinh(viec, ky, hn, nhomMap) {
    var r = { tong: 0, xong: 0, huy: 0, hoan: 0, khongHan: 0, dung: 0, tre: 0, tiLe: null,
      theoTT: {}, theoUT: {}, theoNhom: [], moc: [], treDs: [] };
    MW.TRANG_THAI.forEach(function (z) { r.theoTT[z.ma] = 0; });
    MW.UU_TIEN.forEach(function (z) { r.theoUT[z.ma] = 0; });
    var nhom = {}, ds = [];
    viec.forEach(function (t) {
      if (t.daXoa === 1) return;
      var ng = ngayThuoc(t);
      if (!ng || ng < ky.tu || ng > ky.den) return;
      ds.push(t); r.tong++;
      if (r.theoTT[t.trangThai] !== undefined) r.theoTT[t.trangThai]++;
      if (r.theoUT[t.uuTien] !== undefined) r.theoUT[t.uuTien]++;
      if (t.trangThai === 'hoan_thanh') r.xong++;
      else if (t.trangThai === 'huy_bo') r.huy++;
      else if (t.trangThai === 'tam_hoan') r.hoan++;
      if (!hanGocCua(t)) r.khongHan++;
      var pl = phanLoai(t, hn);
      if (pl === 'dung') r.dung++; else if (pl === 'tre') { r.tre++; r.treDs.push(t); }
      var k = t.nhomId && nhomMap && nhomMap[t.nhomId] ? t.nhomId : '_none';
      nhom[k] = (nhom[k] || 0) + 1;
    });
    var mau = r.tong - r.huy;
    r.tiLe = mau > 0 ? Math.round(r.xong * 100 / mau) : null;
    var dsN = Object.keys(nhom).map(function (k) {
      var g = k === '_none' ? null : nhomMap[k];
      return { ten: g ? g.ten : 'Chưa phân nhóm', n: nhom[k], mau: g && /^#[0-9a-fA-F]{3,8}$/.test(g.mau || '') ? g.mau : '#64748b' };
    }).sort(function (a, b) { return b.n - a.n || String(a.ten).localeCompare(String(b.ten), 'vi'); });
    if (dsN.length > TOI_DA_NHOM) {
      var cacNhomKhac = dsN.slice(TOI_DA_NHOM - 1), s = 0;
      cacNhomKhac.forEach(function (x) { s += x.n; });
      dsN = dsN.slice(0, TOI_DA_NHOM - 1).concat([{ ten: 'Các nhóm khác (' + cacNhomKhac.length + ')', n: s, mau: '#64748b' }]);
    }
    r.theoNhom = dsN;
    // Mốc con: tính trên mọi việc có hạn gốc nằm trong mốc (khớp bảng tổng ở tuần/tháng/năm)
    ky.moc.forEach(function (m) { r.moc.push({ nhan: m.nhan, day: m.day, dung: 0, tre: 0 }); });
    viec.forEach(function (t) {
      if (t.daXoa === 1) return;
      var g = hanGocCua(t); if (!g) return;
      var pl = phanLoai(t, hn); if (!pl) return;
      for (var i = 0; i < ky.moc.length; i++) if (g >= ky.moc[i].tu && g <= ky.moc[i].den) { r.moc[i][pl]++; break; }
    });
    r.treDs.sort(function (a, b) { return hanGocCua(a) < hanGocCua(b) ? -1 : hanGocCua(a) > hanGocCua(b) ? 1 : (a.ma < b.ma ? -1 : 1); });
    return r;
  }

  /* ---------- SVG ---------- */
  function el(tag, at, text) {
    var e = document.createElementNS(NS, tag);
    if (at) for (var k in at) if (Object.prototype.hasOwnProperty.call(at, k)) {
      // màu dạng var(--…) đặt qua style để chắc chắn chạy trên mọi trình duyệt
      if ((k === 'fill' || k === 'stroke') && String(at[k]).indexOf('var(') === 0) e.style.setProperty(k, at[k]);
      else e.setAttribute(k, at[k]);
    }
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function cat(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function veVong(r) {
    var svg = el('svg', { viewBox: '0 0 42 42', class: 'bd-vong', role: 'img', 'aria-label': 'Biểu đồ vòng: số việc theo trạng thái, tổng ' + r.tong + ' việc' });
    svg.appendChild(el('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: 'var(--mau-vien)', 'stroke-width': 6 }));
    var off = 25;
    MW.danhMuc.trangThai().forEach(function (z) {
      var p = r.theoTT[z.ma] * 100 / r.tong;
      if (!p) return;
      svg.appendChild(el('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: MW.danhMuc.mau('trangThai', z.ma), 'stroke-width': 6,
        'stroke-dasharray': p.toFixed(3) + ' ' + (100 - p).toFixed(3), 'stroke-dashoffset': off.toFixed(3) }));
      off -= p;
    });
    svg.appendChild(el('text', { x: 21, y: 21.5, 'text-anchor': 'middle', class: 'bd-so' }, r.tong));
    svg.appendChild(el('text', { x: 21, y: 27, 'text-anchor': 'middle', class: 'bd-nhan' }, 'việc'));
    return svg;
  }

  // Cột ngang: ds = [{ten, n, mau}]
  function veCotNgang(ds, nhanAria) {
    var W = 320, H1 = 30, max = 1;
    ds.forEach(function (x) { if (x.n > max) max = x.n; });
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + (ds.length * H1 + 4), class: 'bc-svg', role: 'img', 'aria-label': nhanAria });
    ds.forEach(function (x, i) {
      var y = i * H1, w = Math.max(3, Math.round((W - 40) * x.n / max));
      var t = el('text', { x: 0, y: y + 11, class: 'bc-t' }, cat(x.ten, 34));
      t.appendChild(el('title', null, x.ten));
      svg.appendChild(t);
      svg.appendChild(el('rect', { x: 0, y: y + 16, width: w, height: 9, rx: 4, fill: x.mau }));
      svg.appendChild(el('text', { x: w + 5, y: y + 24.5, class: 'bc-t bc-gt' }, x.n));
    });
    return svg;
  }

  // Cột đứng (có thể xếp chồng): cot = [{nhan, doan:[{v, mau}]}], đoạn đầu nằm dưới cùng
  function veCotDung(cot, nhanAria) {
    var W = 320, H = 176, day = 142, dinh = 18, max = 1;
    cot.forEach(function (c) { var s = 0; c.doan.forEach(function (d) { s += d.v; }); c.tong = s; if (s > max) max = s; });
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'bc-svg', role: 'img', 'aria-label': nhanAria });
    svg.appendChild(el('line', { x1: 4, y1: day, x2: W - 4, y2: day, stroke: 'var(--mau-vien-dam)', 'stroke-width': 1 }));
    var o = (W - 8) / cot.length, bw = Math.min(40, o * 0.62);
    cot.forEach(function (c, i) {
      var x = 4 + o * i + (o - bw) / 2, y = day;
      c.doan.forEach(function (d) {
        if (!d.v) return;
        var hh = (day - dinh) * d.v / max;
        y -= hh;
        svg.appendChild(el('rect', { x: x.toFixed(2), y: y.toFixed(2), width: bw.toFixed(2), height: hh.toFixed(2), fill: d.mau, stroke: 'var(--mau-the)', 'stroke-width': 0.6 }));
      });
      svg.appendChild(el('text', { x: (x + bw / 2).toFixed(2), y: (y - 4).toFixed(2), 'text-anchor': 'middle', class: 'bc-t bc-gt' }, c.tong));
      svg.appendChild(el('text', { x: (x + bw / 2).toFixed(2), y: day + 14, 'text-anchor': 'middle', class: 'bc-t' }, c.nhan));
    });
    return svg;
  }

  /* ---------- Thành phần giao diện ---------- */
  function cham(mau) { return h('span', { class: 'cham-mau', style: 'background:' + mau, 'aria-hidden': 'true' }); }
  function bangSo(tieuDe, cotTen, hang, coTong) {
    // hang = [{mau?, ten, so:[...]}]  (so là mảng chuỗi/số)
    var t = h('table', { class: 'bc-bang' });
    t.appendChild(h('caption', { class: 'an-chu', text: tieuDe }));
    var tr = h('tr'); tr.appendChild(h('th', { scope: 'col', text: cotTen[0] }));
    cotTen.slice(1).forEach(function (c) { tr.appendChild(h('th', { scope: 'col', class: 'so', text: c })); });
    t.appendChild(h('thead', null, tr));
    var tb = h('tbody');
    hang.forEach(function (x) {
      var r = h('tr'); var o = h('th', { scope: 'row' });
      if (x.mau) o.appendChild(cham(x.mau));
      o.appendChild(h('span', { text: x.ten }));
      r.appendChild(o);
      x.so.forEach(function (s) { r.appendChild(h('td', { class: 'so', text: String(s) })); });
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return t;
  }
  function khungBd(tieu, ...con) {
    var d = h('section', { class: 'the bc-bd' }, h('h3', { class: 'bd-tieu-de', text: tieu }));
    con.forEach(function (c) { if (c) d.appendChild(c); });
    return d;
  }
  var phanTram = function (n, tong) { return tong ? Math.round(n * 100 / tong) + '%' : '–'; };

  function veKetQua(vung, ky, r, hn) {
    var goc = h('div', { class: 'bc-kq' });
    vung.appendChild(goc);
    var so = function (n, nhan, lop) { return h('li', { class: 'bc-so ' + (lop || '') }, h('strong', { text: String(n) }), h('span', { text: nhan })); };
    goc.appendChild(h('ul', { class: 'bc-cac-so', 'aria-label': 'Số liệu của kỳ' },
      so(r.tong, 'Tổng', ''), so(r.xong, MW.danhMuc.ten('trangThai', 'hoan_thanh'), 'bc-luc'), so(r.tiLe === null ? '–' : r.tiLe + '%', 'Tỷ lệ', 'bc-xanh'),
      so(r.dung, 'Đúng hạn', 'bc-luc'), so(r.tre, 'Trễ hạn', r.tre ? 'bc-do' : '')));
    goc.appendChild(h('p', { class: 'phu nho bc-phu', text: MW.danhMuc.ten('trangThai', 'huy_bo') + ' ' + r.huy + ' · ' + MW.danhMuc.ten('trangThai', 'tam_hoan') + ' ' + r.hoan + ' · Không có hạn ' + r.khongHan }));
    if (!r.tong) {
      goc.appendChild(h('div', { class: 'the trang-thai' }, h('h2', { text: 'Chưa có việc nào trong kỳ này' }),
        h('p', { class: 'phu', text: 'Việc được xếp vào kỳ theo hạn gốc (việc không có hạn thì theo ngày tạo). Thử chọn kỳ khác bằng nút ‹ ›.' })));
      var d0 = h('details', { class: 'the bc-cach' }, h('summary', { text: 'Cách tính' }));
      goc.appendChild(d0); cachTinh(d0);
      return;
    }
    var luoi = h('div', { class: 'bc-luoi' });
    goc.appendChild(luoi);

    /* 1. Theo trạng thái (vòng) */
    var hangTT = [];
    MW.danhMuc.trangThai().forEach(function (z) { if (r.theoTT[z.ma]) hangTT.push({ mau: MW.danhMuc.mau('trangThai', z.ma), ten: z.ten, so: [r.theoTT[z.ma], phanTram(r.theoTT[z.ma], r.tong)] }); });
    luoi.appendChild(khungBd('Việc theo trạng thái', h('div', { class: 'bd-hang' }, h('div', { class: 'bd-hinh' }, veVong(r)),
      h('div', { class: 'bc-bang-cuon' }, bangSo('Số việc theo trạng thái', ['Trạng thái', 'Số việc', 'Tỷ lệ'], hangTT)))));

    /* 2. Theo nhóm (cột ngang) */
    luoi.appendChild(khungBd('Việc theo nhóm', veCotNgang(r.theoNhom, 'Biểu đồ cột ngang: số việc theo nhóm'),
      bangSo('Số việc theo nhóm', ['Nhóm', 'Số việc'], r.theoNhom.map(function (x) { return { mau: x.mau, ten: x.ten, so: [x.n] }; }))));

    /* 3. Theo mức ưu tiên (cột đứng) */
    var cotUT = MW.danhMuc.uuTien().map(function (z) { return { nhan: z.ten, doan: [{ v: r.theoUT[z.ma], mau: MW.danhMuc.mau('uuTien', z.ma) }] }; });
    luoi.appendChild(khungBd('Việc theo mức ưu tiên', veCotDung(cotUT, 'Biểu đồ cột: số việc theo mức ưu tiên'),
      bangSo('Số việc theo mức ưu tiên', ['Mức ưu tiên', 'Số việc'], MW.danhMuc.uuTien().map(function (z) { return { mau: MW.danhMuc.mau('uuTien', z.ma), ten: z.ten, so: [r.theoUT[z.ma]] }; }))));

    /* 4. Đúng hạn / trễ hạn theo mốc con (cột xếp chồng) */
    var tong4 = 0; r.moc.forEach(function (m) { tong4 += m.dung + m.tre; });
    var tieu4 = 'Đúng hạn / trễ hạn ' + (ky.loai === 'ngay' ? '(7 ngày gần nhất đến ngày chọn)' : ky.loai === 'tuan' ? 'theo ngày' : ky.loai === 'thang' ? 'theo tuần' : 'theo tháng');
    var noi4;
    if (!tong4) noi4 = h('p', { class: 'phu can-giua', text: 'Chưa có việc có hạn để xếp đúng hạn hay trễ hạn.' });
    else noi4 = veCotDung(r.moc.map(function (m) { return { nhan: m.day, doan: [{ v: m.dung, mau: MAU_DUNG }, { v: m.tre, mau: MAU_TRE }] }; }), 'Biểu đồ cột xếp chồng: số việc đúng hạn và trễ hạn theo mốc con của kỳ');
    luoi.appendChild(khungBd(tieu4, noi4,
      h('ul', { class: 'bc-chu-thich' }, h('li', null, cham(MAU_DUNG), h('span', { text: 'Đúng hạn' })), h('li', null, cham(MAU_TRE), h('span', { text: 'Trễ hạn' }))),
      tong4 ? bangSo('Đúng hạn và trễ hạn theo mốc', ['Mốc', 'Đúng hạn', 'Trễ hạn'], r.moc.map(function (m) { return { ten: m.nhan, so: [m.dung, m.tre] }; })) : null));

    /* Danh sách việc trễ hạn */
    if (r.treDs.length) {
      var ul = h('ul', { class: 'bc-ds-tre' });
      r.treDs.slice(0, TOI_DA_TRE).forEach(function (t) {
        ul.appendChild(h('li', null, h('a', { href: '#/viec/' + encodeURIComponent(t.id) },
          h('strong', { text: t.ma }), h('span', { class: 'bc-tre-ten', text: ' ' + t.ten }),
          h('span', { class: 'phu nho', text: ' · hạn gốc ' + MW.ngayHienThi(hanGocCua(t)) + ' · ' + MW.danhMuc.ten('trangThai', t.trangThai) }))));
      });
      goc.appendChild(h('section', { class: 'the bc-tre' }, h('h3', { class: 'bd-tieu-de', text: 'Việc trễ hạn (' + r.treDs.length + (r.treDs.length > TOI_DA_TRE ? ', hiện ' + TOI_DA_TRE + ' việc cũ nhất' : '') + ')' }), ul));
    }
    var d = h('details', { class: 'the bc-cach' }, h('summary', { text: 'Cách tính' }));
    goc.appendChild(d); cachTinh(d);
  }

  function cachTinh(d) {
    [
      'Việc thuộc kỳ theo hạn gốc (hạn lúc đặt đầu tiên). Dời hạn không đưa việc sang kỳ khác. Việc không có hạn thì theo ngày tạo.',
      'Tỷ lệ hoàn thành = Hoàn thành ÷ (Tổng − Hủy bỏ). Không còn việc nào để chia thì hiện "–".',
      'Đúng hạn: Hoàn thành, ngày hoàn thành không muộn hơn hạn gốc.',
      'Trễ hạn: Hoàn thành sau hạn gốc, hoặc chưa xong (Chưa bắt đầu, Đang thực hiện) mà hạn gốc đã qua. Hủy bỏ không tính. Tạm hoãn không tính trễ. Việc không có hạn không xếp đúng hay trễ.',
      'Việc trong Thùng rác không được tính.'
    ].forEach(function (s) { d.appendChild(h('p', { class: 'phu', text: s })); });
  }

  /* ---------- Màn hình ---------- */
  var tt = { loai: 'tuan', neo: '' };      // trạng thái trong phiên

  function veBaoCao(vung) {
    var hn0 = MW.homNayISO();
    if (!tt.neo) tt.neo = hn0;
    var nutXuat = h('button', { type: 'button', class: 'nut', id: 'bc-xuat-csv', text: 'Xuất CSV', onclick: function () {
      if (!du || !MW.xuat) return;
      var ky = khoangKy(tt.loai, tt.neo), hn = du.hn;
      nutXuat.disabled = true;
      Promise.resolve().then(function () { return MW.xuat.xuatViecKy(viecTrongKy(du.viec, ky), du.nhomMap, ky, function (t) { return phanLoai(t, hn); }); })
        .catch(function (e) { ui.toast(MW.loiChu(e, 'Xuất CSV'), { loai: 'loi' }); })
        .then(function () { nutXuat.disabled = false; });
    } });
    vung.appendChild(ui.tieuDe('Báo cáo', { quayLai: 'them', nut: MW.xuat ? [nutXuat] : null }));
    var hopKy = h('div', { class: 'bc-dieu' });
    var hopNoi = h('div', { class: 'bc-noi' });
    vung.appendChild(hopKy); vung.appendChild(hopNoi);
    var du = null, cho = false;

    function veKy() {
      MW.xoaCon(hopKy);
      var nut = function (nhan, ma) {
        return h('button', { type: 'button', 'aria-pressed': tt.loai === ma ? 'true' : 'false', text: nhan, onclick: function () { tt.loai = ma; ve(); } });
      };
      hopKy.appendChild(h('div', { class: 'phan-doan', role: 'group', 'aria-label': 'Kỳ báo cáo' }, nut('Ngày', 'ngay'), nut('Tuần', 'tuan'), nut('Tháng', 'thang'), nut('Năm', 'nam')));
      var ky = khoangKy(tt.loai, tt.neo);
      hopKy.appendChild(h('div', { class: 'bc-chuyen' },
        h('button', { type: 'button', class: 'nut', 'aria-label': 'Kỳ trước', text: '‹', onclick: function () { tt.neo = doiKy(tt.loai, tt.neo, -1); ve(); } }),
        h('strong', { class: 'bc-ky', 'aria-live': 'polite', text: ky.nhan }),
        h('button', { type: 'button', class: 'nut', 'aria-label': 'Kỳ sau', text: '›', onclick: function () { tt.neo = doiKy(tt.loai, tt.neo, 1); ve(); } }),
        h('button', { type: 'button', class: 'nut', text: 'Nay', onclick: function () { tt.neo = MW.homNayISO(); ve(); } })));
      return ky;
    }
    function ve() {
      var ky = veKy();
      MW.xoaCon(hopNoi);
      if (!du) { hopNoi.appendChild(h('p', { class: 'phu can-giua', text: 'Đang tải…' })); return; }
      var r = tinh(du.viec, ky, du.hn, du.nhomMap);
      veKetQua(hopNoi, ky, r, du.hn);
    }
    function nap() {
      return MW.viec.tai().then(function (d) { du = { viec: d.viec, nhomMap: d.nhomMap, hn: d.hn }; ve(); })
        .catch(function (e) {
          MW.xoaCon(hopNoi);
          hopNoi.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được dữ liệu' }), h('p', { text: MW.loiChu(e, 'Đọc báo cáo') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
        });
    }
    var lamMoi = function () { if (!cho) { cho = true; nap().then(function () { cho = false; }); } };
    MW.bus.on('quayLai', lamMoi); MW.bus.on('lamMoiDuLieu', lamMoi);
    veKy();
    return nap().then(function () {
      return function () { MW.bus.off('quayLai', lamMoi); MW.bus.off('lamMoiDuLieu', lamMoi); };
    });
  }

  MW.baoCao = { khoangKy: khoangKy, doiKy: doiKy, viecTrongKy: viecTrongKy, tinh: tinh, phanLoai: phanLoai, tuanSo: tuanSo };

  ui.dangKy({ id: 'bao-cao', ten: 'Báo cáo', bieuTuong: '▤', vung: 'them', thuTu: 12, moTa: 'Số liệu và biểu đồ theo ngày, tuần, tháng, năm', ve: veBaoCao });
})();
