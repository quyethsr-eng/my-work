/* =====================================================================
   MY WORK – 13-memorable.js
   Ngày đáng nhớ: sinh nhật, kỷ niệm, lễ; lặp hằng năm theo dương lịch;
   tính tuổi / số năm; ngày 29/02 ở năm không nhuận rơi vào 28/02.
   Không lưu từng năm: mỗi năm tính ngày xảy ra từ tháng + ngày.
   (loaiLich = 'duong'; v1.2 sẽ thêm 'am', không phải đổi cấu trúc.)
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, yc = MW.db.yc;
  var nhuan = MW.lich.nhuan, soNgayThang = MW.lich.soNgayThang;
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  var BIEU_TUONG = { sinh_nhat: '🎂', ky_niem: '💞', le: '🎉' };

  /* ---------- Hàm thuần (kiểm thử riêng được) ---------- */
  // Ngày xảy ra của năm `nam` (yyyy-mm-dd). 29/02 ở năm không nhuận -> 28/02.
  function ngayXayRa(md, nam) {
    var d = md.ngay;
    if (md.thang === 2 && d === 29 && !nhuan(nam)) d = 28;
    return nam + '-' + p2(md.thang) + '-' + p2(d);
  }
  // Lần xảy ra kế tiếp kể từ ngày hn (kể cả hôm nay)
  function ngayKeTiep(md, hn) {
    var y = +String(hn).slice(0, 4);
    var iso = ngayXayRa(md, y);
    return iso < hn ? ngayXayRa(md, y + 1) : iso;
  }
  // Số tuổi / số năm tại ngày xảy ra `iso`; null nếu không có năm gốc
  function soNam(md, iso) {
    if (md.namGoc == null || md.namGoc === '') return null;
    return +String(iso).slice(0, 4) - md.namGoc;
  }
  function chuoiNam(md, iso) {
    var n = soNam(md, iso);
    if (n == null || n <= 0) return '';
    return n + (md.loai === 'sinh_nhat' ? ' tuổi' : ' năm');
  }
  function trungNgay(md, iso) { return ngayXayRa(md, +String(iso).slice(0, 4)) === iso; }
  function chuoiConLai(n) { return n === 0 ? 'Hôm nay' : n === 1 ? 'Ngày mai' : 'Còn ' + n + ' ngày'; }

  /* Kiểm tra: thang, ngay, namGoc là số hoặc chuỗi; namHienTai để chặn năm tương lai. Trả { truong: thông báo }. */
  function kiemTraND(d, namHienTai) {
    var l = {};
    var ten = String(d.ten || '').trim();
    if (!ten) l.ten = 'Hãy nhập tên.';
    else if (ten.length > 200) l.ten = 'Tên tối đa 200 ký tự (đang ' + ten.length + ').';
    var thang = String(d.thang == null ? '' : d.thang).trim(), ngay = String(d.ngay == null ? '' : d.ngay).trim();
    var nam = String(d.namGoc == null ? '' : d.namGoc).trim();
    var coThang = /^\d{1,2}$/.test(thang) && +thang >= 1 && +thang <= 12;
    if (!coThang) l.thang = 'Hãy chọn tháng.';
    if (!/^\d{1,2}$/.test(ngay) || +ngay < 1) l.ngay = 'Hãy nhập ngày là số từ 1 đến 31.';
    else if (coThang && +ngay > soNgayThang(2024, +thang)) {      // 2024 là năm nhuận: tháng 2 tối đa 29
      l.ngay = 'Tháng ' + (+thang) + ' không có ngày ' + (+ngay) + '. Tháng này có tối đa ' + soNgayThang(2024, +thang) + ' ngày.';
    }
    if (nam) {
      if (!/^\d{4}$/.test(nam) || +nam < 1900) l.namGoc = 'Năm gồm 4 chữ số, từ 1900 trở đi. Bỏ trống nếu không cần tính tuổi.';
      else if (namHienTai && +nam > namHienTai) l.namGoc = 'Năm không được lớn hơn năm hiện tại (' + namHienTai + ').';
      else if (!l.ngay && coThang && +thang === 2 && +ngay === 29 && !nhuan(+nam)) l.namGoc = 'Năm ' + nam + ' không có ngày 29/02. Hãy kiểm tra lại năm.';
    }
    if (String(d.ghiChu || '').length > 2000) l.ghiChu = 'Ghi chú tối đa 2000 ký tự.';
    return l;
  }

  function chuanHoa(m) {
    var mdn = MW.caiDat.get('nhacTruocMacDinh') || {};
    var r = { ten: '', loai: 'sinh_nhat', thang: 1, ngay: 1, namGoc: null, loaiLich: 'duong', nhacTruoc: (mdn.ngayDangNho || [0, 1, 7]).slice(),
      ghiChu: '', daXoa: 0, ngayXoa: null, ngayTao: 0, ngayCapNhat: 0 };
    for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k) && m[k] !== undefined) r[k] = m[k];
    if (r.namGoc === '') r.namGoc = null;
    return r;
  }

  /* ---------- Dữ liệu ---------- */
  function taiTatCa() {
    return MW.db.layTatCa('memorableDays').then(function (ds) {
      var tc = ds.map(chuanHoa);
      return { nd: tc.filter(function (m) { return m.daXoa !== 1; }), rac: tc.filter(function (m) { return m.daXoa === 1; }) };
    });
  }
  function tai() { return taiTatCa().then(function (d) { return d.nd; }); }
  function tao(du) {
    var luc = Date.now();
    var m = chuanHoa(Object.assign({}, du, { id: MW.taoId(), ngayTao: luc, ngayCapNhat: luc }));
    return MW.db.them('memorableDays', m).then(function () { return m; });
  }
  function sua(id, thay) {
    return MW.db.giaoDich('memorableDays', 'readwrite', function (s) {
      return yc(s.memorableDays.get(id)).then(function (raw) {
        if (!raw) throw new Error('Không tìm thấy ngày đáng nhớ');
        var m = chuanHoa(Object.assign({}, raw, thay, { id: id, ngayCapNhat: Date.now() }));
        return yc(s.memorableDays.put(m)).then(function () { return m; });
      });
    });
  }
  function doiRac(id, xoa) {
    return MW.db.giaoDich('memorableDays', 'readwrite', function (s) {
      return yc(s.memorableDays.get(id)).then(function (m) {
        if (!m) throw new Error('Không tìm thấy ngày đáng nhớ');
        var luc = Date.now();
        m.daXoa = xoa ? 1 : 0; m.ngayXoa = xoa ? luc : null; m.ngayCapNhat = luc;
        return yc(s.memorableDays.put(m));
      });
    });
  }
  function xoaMem(id) { return doiRac(id, true); }
  function khoiPhuc(id) { return doiRac(id, false); }
  function xoaHan(id) { return MW.db.xoa('memorableDays', id); }

  function ngayThang(md) { return p2(md.ngay) + '/' + p2(md.thang); }
  function tenLoai(md) { return MW.tenTheoMa(MW.LOAI_NGAY_NHO, md.loai); }

  // Dòng dùng trong Lịch (ngày iso là ngày nó xảy ra)
  function dongNho(md, iso) {
    var phu = [tenLoai(md)];
    var n = chuoiNam(md, iso);
    if (n) phu.push(n);
    if (md.thang === 2 && md.ngay === 29 && !nhuan(+iso.slice(0, 4))) phu.push('năm không nhuận, tính 28/02');
    return h('li', { class: 'dong-lich' }, h('a', { class: 'dong-lich-than', href: '#/ngay-nho/' + encodeURIComponent(md.id) },
      h('span', { class: 'dl-bt', 'aria-hidden': 'true', text: BIEU_TUONG[md.loai] || '★' }),
      h('span', { class: 'dl-nd' }, h('strong', { text: md.ten }), h('span', { class: 'phu nho', text: phu.join(' · ') }))));
  }

  MW.ngayNho = {
    ngayXayRa: ngayXayRa, ngayKeTiep: ngayKeTiep, soNam: soNam, chuoiNam: chuoiNam, trungNgay: trungNgay, kiemTra: kiemTraND, chuanHoa: chuanHoa,
    tai: tai, taiTatCa: taiTatCa, tao: tao, sua: sua, xoaMem: xoaMem, khoiPhuc: khoiPhuc, xoaHan: xoaHan, dongNho: dongNho
  };

  /* ---------- Thùng rác ---------- */
  if (MW.thungRac) {
    MW.thungRac.nguon.push({ id: 'ngay-nho', ten: 'Ngày đáng nhớ',
      tai: function () { return taiTatCa().then(function (d) { return d.rac.map(function (m) { return { id: m.id, ten: m.ten, ngayXoa: m.ngayXoa || 0, moTa: ngayThang(m) }; }); }); },
      khoiPhuc: khoiPhuc, xoaHan: xoaHan });
  }

  /* ---------- Tổng quan ---------- */
  var cache = [];
  var NGAY_TONG_QUAN = 30;
  if (MW.tongQuan) {
    MW.tongQuan.dangKyNguonLich(function (ng) {
      return cache.filter(function (md) { return trungNgay(md, ng); }).map(function (md) {
        var n = chuoiNam(md, ng);
        return { nhan: (BIEU_TUONG[md.loai] || '★') + ' ' + md.ten + (n ? ' (' + n + ')' : ''), href: '#/ngay-nho/' + encodeURIComponent(md.id) };
      });
    }, function () { return tai().then(function (ds) { cache = ds; }); });

    MW.tongQuan.dangKyKhoi({ id: 'ngay-dang-nho', ten: 'Ngày đáng nhớ sắp tới', thuTu: 60, tai: function (ctx) {
      return tai().then(function (ds) {
        var ds2 = ds.map(function (md) { var iso = ngayKeTiep(md, ctx.hn); return { md: md, iso: iso, con: MW.soNgayGiua(ctx.hn, iso) }; })
          .filter(function (x) { return x.con <= NGAY_TONG_QUAN; })
          .sort(function (a, b) { return a.con - b.con || String(a.md.ten).localeCompare(String(b.md.ten), 'vi'); });
        if (!ds2.length) return null;
        var ul = h('ul', { class: 'ds-lich' });
        ds2.forEach(function (x) {
          var n = chuoiNam(x.md, x.iso);
          ul.appendChild(h('li', { class: 'dong-lich' }, h('a', { class: 'dong-lich-than', href: '#/ngay-nho/' + encodeURIComponent(x.md.id) },
            h('span', { class: 'dl-bt', 'aria-hidden': 'true', text: BIEU_TUONG[x.md.loai] || '★' }),
            h('span', { class: 'dl-nd' }, h('strong', { text: x.md.ten }),
              h('span', { class: 'phu nho', text: [MW.ngayHienThi(x.iso), chuoiConLai(x.con), n].filter(Boolean).join(' · ') })))));
        });
        return { dem: ds2.length, node: h('div', null, h('p', { class: 'phu nho', text: 'Trong ' + NGAY_TONG_QUAN + ' ngày tới.' }), ul) };
      });
    } });
  }

  /* =====================================================================
     MÀN HÌNH DANH SÁCH
     ===================================================================== */
  function veDanhSach(vung) {
    var hop = h('div');
    vung.appendChild(ui.tieuDe('Ngày đáng nhớ', { nut: [h('a', { class: 'nut nut-chinh chi-may', href: '#/ngay-nho/moi', text: '+ Thêm ngày đáng nhớ' })] }));
    vung.appendChild(hop);
    vung.appendChild(h('a', { class: 'fab', href: '#/ngay-nho/moi', 'aria-label': 'Thêm ngày đáng nhớ' }, '+'));
    hop.appendChild(h('p', { class: 'phu can-giua', text: 'Đang tải…' }));
    var hnVe = MW.homNayISO();

    function ve() {
      return tai().then(function (ds) {
        var hn = MW.homNayISO(); hnVe = hn;
        MW.xoaCon(hop);
        if (!ds.length) {
          hop.appendChild(ui.trangThaiTrong('Chưa có ngày đáng nhớ nào', 'Thêm sinh nhật, kỷ niệm hoặc ngày lễ. Mỗi năm MY WORK tự tính ngày đến và số tuổi.',
            h('a', { class: 'nut nut-chinh', href: '#/ngay-nho/moi', text: '+ Thêm ngày đáng nhớ' })));
          return;
        }
        var xs = ds.map(function (md) { var iso = ngayKeTiep(md, hn); return { md: md, iso: iso, con: MW.soNgayGiua(hn, iso) }; })
          .sort(function (a, b) { return a.con - b.con || String(a.md.ten).localeCompare(String(b.md.ten), 'vi'); });
        hop.appendChild(h('p', { class: 'phu nho', 'aria-live': 'polite', text: xs.length + ' ngày đáng nhớ, xếp theo ngày đến gần nhất.' }));
        var ul = h('ul', { class: 'the ds-nho' });
        xs.forEach(function (x) {
          var md = x.md, n = chuoiNam(md, x.iso);
          var phu = [ngayThang(md) + (md.namGoc ? '/' + md.namGoc : ''), tenLoai(md)];
          var dong = h('span', { class: 'dl-nd' }, h('strong', { text: md.ten }), h('span', { class: 'phu nho', text: phu.join(' · ') }));
          var ben = h('span', { class: 'nho-ben' },
            h('span', { class: 'huy-hieu ' + (x.con === 0 ? 'hh-ok' : x.con <= 7 ? 'hh-canh-bao' : ''), text: chuoiConLai(x.con) }),
            n ? h('span', { class: 'phu nho', text: n + (x.con === 0 ? '' : ' (sắp tới)') }) : null);
          ul.appendChild(h('li', null, h('a', { class: 'dong-lich-than dong-nho', href: '#/ngay-nho/' + encodeURIComponent(md.id) },
            h('span', { class: 'dl-bt', 'aria-hidden': 'true', text: BIEU_TUONG[md.loai] || '★' }), dong, ben)));
        });
        hop.appendChild(ul);
      });
    }
    var khiTab = function () { ve().catch(function (e) { console.error(e); }); };
    var khiNhip = function () { if (MW.homNayISO() !== hnVe) khiTab(); };
    MW.bus.on('lamMoiDuLieu', khiTab); MW.bus.on('nhip60', khiNhip);
    return ve().then(function () {
      return function () { MW.bus.off('lamMoiDuLieu', khiTab); MW.bus.off('nhip60', khiNhip); };
    }).catch(function (e) {
      MW.xoaCon(hop);
      hop.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được ngày đáng nhớ' }), h('p', { text: MW.loiChu(e, 'Đọc ngày đáng nhớ') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  /* =====================================================================
     BIỂU MẪU
     ===================================================================== */
  function veForm(vung, id) {
    var moi = !id || id === 'moi';
    if (moi) id = null;
    var khoa = 'ngay-nho-form';
    return (id ? MW.db.lay('memorableDays', id) : Promise.resolve(null)).then(function (raw) {
      if (id && !raw) {
        vung.appendChild(ui.tieuDe('Không tìm thấy', { quayLai: 'ngay-dang-nho' }));
        vung.appendChild(ui.trangThaiTrong('Ngày đáng nhớ này không còn', 'Có thể đã bị xóa hẳn ở cửa sổ khác.', h('a', { class: 'nut', href: '#/ngay-dang-nho', text: 'Về danh sách' })));
        return;
      }
      var m = chuanHoa(raw || {});
      if (id && m.daXoa === 1) {
        vung.appendChild(ui.tieuDe('Ngày đáng nhớ', { quayLai: 'ngay-dang-nho' }));
        vung.appendChild(ui.trangThaiTrong('"' + m.ten + '" đang ở Thùng rác', 'Khôi phục để xem và sửa.', h('button', { type: 'button', class: 'nut nut-chinh', text: 'Khôi phục', onclick: function () {
          khoiPhuc(id).then(function () { ui.toast('Đã khôi phục'); ui.lamMoi(); }).catch(function (e) { ui.toast(MW.loiChu(e, 'Khôi phục'), { loai: 'loi' }); });
        } })));
        return;
      }
      var oTen = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-ten', autocomplete: 'off', value: m.ten, 'aria-required': 'true' });
      var oLoai = h('select', { class: 'o-nhap', id: khoa + '-loai' });
      MW.LOAI_NGAY_NHO.forEach(function (x) { oLoai.appendChild(h('option', { value: x.ma, text: x.ten, selected: x.ma === m.loai })); });
      var oNgay = h('input', { type: 'text', class: 'o-nhap o-so', id: khoa + '-ngay', inputmode: 'numeric', autocomplete: 'off', maxlength: '2', placeholder: '1–31', value: moi ? '' : String(m.ngay), 'aria-required': 'true' });
      var oThang = h('select', { class: 'o-nhap', id: khoa + '-thang', 'aria-required': 'true' });
      oThang.appendChild(h('option', { value: '', text: 'Chọn tháng', selected: moi }));
      for (var t = 1; t <= 12; t++) oThang.appendChild(h('option', { value: String(t), text: 'Tháng ' + t, selected: !moi && m.thang === t }));
      var oNam = h('input', { type: 'text', class: 'o-nhap o-so', id: khoa + '-nam', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', placeholder: 'Ví dụ: 1990', value: m.namGoc ? String(m.namGoc) : '' });
      var oGc = h('textarea', { class: 'o-nhap', id: khoa + '-gc', rows: '3' }); oGc.value = m.ghiChu;
      var nhac = oNhac(m.nhacTruoc, khoa);
      var xem = h('p', { class: 'phu nho xem-nho', 'aria-live': 'polite' });

      function capNhatXem() {
        var d = { ten: 'x', thang: oThang.value, ngay: oNgay.value, namGoc: oNam.value };
        var l = kiemTraND(d, +MW.homNayISO().slice(0, 4));
        if (l.thang || l.ngay || l.namGoc) { xem.textContent = ''; return; }
        var md = { thang: +d.thang, ngay: +d.ngay, namGoc: d.namGoc ? +d.namGoc : null, loai: oLoai.value };
        var hn = MW.homNayISO(), iso = ngayKeTiep(md, hn), n = chuoiNam(md, iso);
        xem.textContent = 'Lần tới: ' + MW.ngayHienThi(iso) + ' (' + chuoiConLai(MW.soNgayGiua(hn, iso)).toLowerCase() + ')' + (n ? ' · ' + n : '') +
          (md.thang === 2 && md.ngay === 29 && !nhuan(+iso.slice(0, 4)) ? ' · năm không nhuận nên tính vào 28/02' : '');
      }

      var nutLuu = h('button', { type: 'button', class: 'nut nut-chinh', text: 'Lưu', onclick: luu });
      vung.appendChild(ui.tieuDe(moi ? 'Ngày đáng nhớ mới' : 'Ngày đáng nhớ', { quayLai: 'ngay-dang-nho', nut: [nutLuu] }));
      var form = h('form', { class: 'the form-viec', novalidate: 'novalidate' });
      form.addEventListener('submit', function (ev) { ev.preventDefault(); luu(); });
      form.appendChild(ui.truong('Tên (ví dụ: Sinh nhật Lan)', oTen, { batBuoc: true }));
      form.appendChild(ui.truong('Loại', oLoai));
      form.appendChild(h('div', { class: 'hang-hai' }, ui.truong('Ngày', oNgay, { batBuoc: true }), ui.truong('Tháng', oThang, { batBuoc: true })));
      form.appendChild(ui.truong('Năm (tùy chọn)', oNam, { ghiChu: 'Có năm thì tính được tuổi (sinh nhật) hoặc số năm (kỷ niệm). Bỏ trống thì không hiện tuổi.' }));
      form.appendChild(xem);
      form.appendChild(nhac.node);
      form.appendChild(ui.truong('Ghi chú', oGc));
      if (!moi) form.appendChild(h('p', { class: 'phu nho', text: 'Tạo lúc ' + MW.thoiDiemHienThi(m.ngayTao) + ' · cập nhật ' + MW.thoiDiemHienThi(m.ngayCapNhat) }));
      vung.appendChild(form);
      capNhatXem();
      ['input', 'change'].forEach(function (s) { form.addEventListener(s, capNhatXem); });

      if (!moi) {
        vung.appendChild(h('div', { class: 'hang-nut' }, h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Chuyển vào thùng rác', onclick: function () {
          ui.hoi({ tieuDe: 'Chuyển "' + m.ten + '" vào thùng rác?', noiDung: 'Bạn có thể khôi phục ở mục Thêm → Thùng rác.', nutXacNhan: 'Chuyển vào thùng rác', nguyHiem: true })
            .then(function (co) {
              if (!co) return;
              return xoaMem(id).then(function () { ui.danhDauChuaLuu(khoa, false); ui.toast('Đã chuyển vào thùng rác'); ui.diDen('ngay-dang-nho'); });
            }).catch(function (e) { ui.toast(MW.loiChu(e, 'Xóa'), { loai: 'loi' }); });
        } })));
      }
      form.addEventListener('input', function () { ui.danhDauChuaLuu(khoa, true); });
      form.addEventListener('change', function () { ui.danhDauChuaLuu(khoa, true); });

      var dangLuu = false;
      function luu() {
        if (dangLuu) return;
        var d = { ten: oTen.value.trim(), thang: oThang.value, ngay: oNgay.value.trim(), namGoc: oNam.value.trim(), ghiChu: oGc.value.trim() };
        var l = kiemTraND(d, +MW.homNayISO().slice(0, 4));
        var thuTu = [['ten', oTen], ['ngay', oNgay], ['thang', oThang], ['namGoc', oNam], ['ghiChu', oGc]];
        var dau = null;
        thuTu.forEach(function (x) { ui.datLoi(x[1], l[x[0]] || ''); if (l[x[0]] && !dau) dau = x[1]; });
        var nh = nhac.lay();
        if (nh === null && !dau) dau = nhac.input;
        if (dau) { dau.focus(); return; }
        var du = { ten: d.ten, loai: oLoai.value, thang: +d.thang, ngay: +d.ngay, namGoc: d.namGoc ? +d.namGoc : null, loaiLich: 'duong', nhacTruoc: nh, ghiChu: d.ghiChu };
        dangLuu = true; nutLuu.disabled = true;
        (moi ? tao(du) : sua(id, du)).then(function () {
          ui.danhDauChuaLuu(khoa, false);
          ui.toast(moi ? 'Đã thêm "' + du.ten + '"' : 'Đã lưu');
          ui.diDen('ngay-dang-nho');
        }).catch(function (e) {
          ui.toast(MW.loiChu(e, 'Lưu ngày đáng nhớ'), { loai: 'loi' });
        }).then(function () { dangLuu = false; nutLuu.disabled = false; });
      }
      oTen.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); luu(); } });
      if (moi) setTimeout(function () { oTen.focus(); }, 50);
    }).catch(function (e) {
      MW.xoaCon(vung);
      vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa mở được' }), h('p', { text: MW.loiChu(e, 'Mở ngày đáng nhớ') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }
  function oNhac(chon, khoa) {
    return MW.lich.oNhacTruoc(chon, { id: khoa, tieuDe: 'Nhắc trước', nhan0: 'Đúng ngày' });
  }

  // Màn hình "Ngày nhớ" ở thanh dưới iPhone: tên đầy đủ trên máy tính
  ui.dangKy({ id: 'ngay-dang-nho', ten: 'Ngày đáng nhớ', tenNgan: 'Ngày nhớ', bieuTuong: '★', vung: 'chinh', thuTu: 40, ve: veDanhSach });
  ui.dangKy({ id: 'ngay-nho', ten: 'Ngày đáng nhớ', bieuTuong: '★', vung: 'an', thuTu: 96, thuocVe: 'ngay-dang-nho',
    ve: function (vung, ctx) {
      return veForm(vung, ctx.tham[0] || 'moi').then(function () { return function () { ui.danhDauChuaLuu('ngay-nho-form', false); }; });
    } });
})();
