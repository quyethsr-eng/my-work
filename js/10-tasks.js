/* =====================================================================
   MY WORK – 10-tasks.js
   Công việc: dữ liệu (thêm, sửa, lịch sử, thùng rác), danh sách – tìm – lọc,
   biểu mẫu việc, Thùng rác. Mọi thao tác ghi là MỘT giao dịch IndexedDB.
   Dùng chung cho Tổng quan (11-overview.js) qua MW.viec.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, yc = MW.db.yc;

  /* ---------- Quy tắc tính (hàm thuần) ---------- */
  var HANG_UU_TIEN = { thap: 1, trung_binh: 2, cao: 3, khan_cap: 4 };
  function dangMo(t) { return t.trangThai === 'chua_bat_dau' || t.trangThai === 'dang_thuc_hien'; }
  function laDong(t) { return t.trangThai === 'hoan_thanh' || t.trangThai === 'huy_bo'; }
  // Quá hạn: hạn < hôm nay và trạng thái không phải Hoàn thành / Hủy bỏ / Tạm hoãn
  function laQuaHan(t, hn) { return !!t.han && t.han < hn && dangMo(t); }
  function laTamHoanQuaHan(t, hn) { return !!t.han && t.han < hn && t.trangThai === 'tam_hoan'; }
  function soSanhHan(a, b) {
    if (a.han !== b.han) { if (!a.han) return 1; if (!b.han) return -1; return a.han < b.han ? -1 : 1; }
    return (HANG_UU_TIEN[b.uuTien] || 0) - (HANG_UU_TIEN[a.uuTien] || 0) || (a.ma < b.ma ? -1 : 1);
  }

  function chuanHoa(t) {
    var mdn = MW.caiDat.get('nhacTruocMacDinh') || {};
    var m = {
      ma: '', ten: '', moTa: '', nhomId: null, tuKhoa: [], ngayBatDau: '', han: '', hanGoc: '',
      uuTien: 'trung_binh', trangThai: 'chua_bat_dau', tienDo: 0, ghiChu: '', ketQua: '', ngayHoanThanh: '',
      nhacTruoc: (mdn.viec || [0]).slice(), soLanDoi: 0, daXoa: 0, ngayXoa: null,
      ruleId: null, luotDinhKy: null, gioHan: null, viecCon: [], ngayTao: 0, ngayCapNhat: 0
    };
    for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k) && t[k] !== undefined) m[k] = t[k];
    if (m.nhomId === '') m.nhomId = null;
    m.viecCon = MW.viecCon ? MW.viecCon.chuanHoa(m.viecCon) : (Array.isArray(m.viecCon) ? m.viecCon : []);   // v1.3
    return m;
  }

  // Chia việc vào các khối của Tổng quan. Mỗi việc chỉ nằm MỘT khối: Quá hạn > Hôm nay > Khẩn cấp > Sắp đến hạn.
  function phanKhoi(ds, hn, nguong) {
    var gioiHan = MW.congNgay(hn, nguong);
    var kq = { quaHan: [], tamHoanQuaHan: [], homNay: [], khanCap: [], sapDen: [], dangLam: 0 };
    ds.forEach(function (t) {
      if (t.daXoa === 1) return;
      if (t.trangThai === 'dang_thuc_hien') kq.dangLam++;
      if (laTamHoanQuaHan(t, hn)) { kq.tamHoanQuaHan.push(t); return; }
      if (!dangMo(t)) return;
      if (laQuaHan(t, hn)) kq.quaHan.push(t);
      else if (t.han === hn) kq.homNay.push(t);
      else if (t.uuTien === 'khan_cap') kq.khanCap.push(t);
      else if (t.han && t.han > hn && t.han <= gioiHan) kq.sapDen.push(t);
    });
    ['quaHan', 'tamHoanQuaHan', 'homNay', 'khanCap', 'sapDen'].forEach(function (k) { kq[k].sort(soSanhHan); });
    return kq;
  }

  /* ---------- Dữ liệu ---------- */
  function maCV(n) { var s = String(n); while (s.length < 4) s = '0' + s; return 'CV' + s; }
  function cat(v) { return typeof v === 'string' && v.length > 200 ? v.slice(0, 200) + '…' : v; }

  function tai() {
    return Promise.all([MW.db.layTatCa('tasks'), MW.db.layTatCa('taskGroups')]).then(function (kq) {
      var nhom = kq[1].sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0) || String(a.ten).localeCompare(String(b.ten), 'vi'); });
      var map = {}; nhom.forEach(function (g) { map[g.id] = g; });
      var tatCa = kq[0].map(chuanHoa);
      return { viec: tatCa.filter(function (t) { return t.daXoa !== 1; }), rac: tatCa.filter(function (t) { return t.daXoa === 1; }),
        nhom: nhom, nhomMap: map, hn: MW.homNayISO() };
    });
  }

  function lsMoi(taskId, luc, loai, truong, cu, moi, ghiChu) {
    return { id: MW.taoId(), taskId: taskId, luc: luc, loai: loai, truong: truong || '', cu: cu === undefined ? null : cu, moi: moi === undefined ? null : moi, ghiChu: ghiChu || '' };
  }

  // Thêm việc: tăng bộ đếm + ghi việc + ghi dòng lịch sử "tạo" trong MỘT giao dịch
  // them(s, t): tùy chọn, chạy trong CÙNG giao dịch (v1.1: ghi quy tắc lặp cùng lượt đầu)
  function taoViec(d, them) {
    return MW.db.giaoDich(['tasks', 'taskHistory', 'settings', 'recurringRules', 'attachments'], 'readwrite', function (s) {
      return MW.db.tangBoDem(s.settings, 'task').then(function (n) {
        var luc = Date.now();
        var t = chuanHoa(Object.assign({}, d, { id: MW.taoId(), ma: maCV(n), ngayTao: luc, ngayCapNhat: luc }));
        if (t.han && !t.hanGoc) t.hanGoc = t.han;
        if (t.trangThai === 'hoan_thanh') { t.tienDo = 100; t.ngayHoanThanh = MW.homNayISO(); }
        return yc(s.tasks.add(t)).then(function () { return yc(s.taskHistory.add(lsMoi(t.id, luc, 'tao', '', null, null, ''))); })
          .then(function () { return them ? them(s, t) : null; })
          .then(function () { return t; });
      });
    });
  }

  // Sửa việc: chỉ những trường thật sự đổi mới ghi lịch sử (mỗi trường một dòng)
  function suaViec(id, thay, ghiChuLs) {
    return MW.db.giaoDich(['tasks', 'taskHistory', 'taskGroups'], 'readwrite', function (s) {
      return yc(s.tasks.get(id)).then(function (raw) {
        if (!raw) throw new Error('Không tìm thấy việc');
        var t = chuanHoa(raw), bg = Object.assign({}, t), luc = Date.now(), hn = MW.homNayISO(), ls = [];
        return yc(s.taskGroups.getAll()).then(function (gs) {
          var ten = {}; gs.forEach(function (g) { ten[g.id] = g.ten; });
          Object.keys(thay).forEach(function (k) {
            var a = t[k], b = thay[k];
            if (JSON.stringify(a) === JSON.stringify(b)) return;
            bg[k] = b;
            var loai = k === 'trangThai' ? 'doi_trang_thai' : k === 'tienDo' ? 'doi_tien_do' : k === 'han' ? 'doi_han' : 'sua';
            var cu = a, moi = b;
            if (k === 'viecCon') {                                  // v1.3: ghi MỘT dòng "a/b → c/d" cho cả danh sách việc con
              cu = MW.viecCon.chu(a) || '0/0'; moi = MW.viecCon.chu(b) || '0/0';
              if (cu === moi) moi += ' (sửa danh sách)';
            }
            if (k === 'nhomId') { cu = a ? (ten[a] || '') : 'Chưa phân nhóm'; moi = b ? (ten[b] || '') : 'Chưa phân nhóm'; }
            if (k === 'trangThai') { if (b === 'hoan_thanh') loai = 'hoan_thanh'; else if (a === 'hoan_thanh') loai = 'mo_lai'; }
            ls.push(lsMoi(id, luc + ls.length, loai, k, cat(cu), cat(moi), ghiChuLs));
          });
          if (!ls.length) return { doi: false, viec: t };
          if (bg.trangThai === 'hoan_thanh' && t.trangThai !== 'hoan_thanh') { bg.tienDo = 100; bg.ngayHoanThanh = hn; }
          else if (t.trangThai === 'hoan_thanh' && bg.trangThai !== 'hoan_thanh') {
            bg.ngayHoanThanh = '';
            if (bg.viecCon && bg.viecCon.length && !('tienDo' in thay)) bg.tienDo = MW.viecCon.tienDo(bg.viecCon);   // v1.3: mở lại thì tính lại từ việc con
          }
          if (bg.han !== t.han) { if (t.han) bg.soLanDoi = (t.soLanDoi || 0) + 1; if (!bg.hanGoc) bg.hanGoc = bg.han; }   // hanGoc không đổi khi dời
          bg.ngayCapNhat = luc;
          return yc(s.tasks.put(bg)).then(function () {
            return Promise.all(ls.map(function (x) { return yc(s.taskHistory.add(x)); }));
          }).then(function () { return { doi: true, viec: bg }; });
        });
      });
    });
  }

  function datHoanThanh(id) { return suaViec(id, { trangThai: 'hoan_thanh' }, ''); }
  function moLai(id) { return suaViec(id, { trangThai: 'dang_thuc_hien' }, ''); }
  function doiHan(id, iso) { return suaViec(id, { han: iso }, 'Dời hạn'); }

  function doiThungRac(id, xoa) {
    return MW.db.giaoDich(['tasks', 'taskHistory'], 'readwrite', function (s) {
      return yc(s.tasks.get(id)).then(function (t) {
        if (!t) throw new Error('Không tìm thấy việc');
        var luc = Date.now();
        t.daXoa = xoa ? 1 : 0; t.ngayXoa = xoa ? luc : null; t.ngayCapNhat = luc;
        return yc(s.tasks.put(t)).then(function () { return yc(s.taskHistory.add(lsMoi(id, luc, xoa ? 'xoa' : 'khoi_phuc'))); });
      });
    });
  }
  function xoaMem(id) { return doiThungRac(id, true); }
  function khoiPhuc(id) { return doiThungRac(id, false); }

  function demSuKienLienKet(id) { return MW.db.layTheoChiMuc('events', 'taskId', id).then(function (ds) { return ds.length; }); }
  // Xóa hẳn: xóa việc + lịch sử, bỏ liên kết ở sự kiện (không xóa sự kiện) – một giao dịch
  function xoaHan(id) {
    return MW.db.giaoDich(['tasks', 'taskHistory', 'events', 'attachments'], 'readwrite', function (s) {
      return (MW.dinhKem ? MW.dinhKem.xoaTheoViec(s, id) : Promise.resolve()).then(function () { return yc(s.taskHistory.index('taskId').getAllKeys(id)); }).then(function (ks) {
        return Promise.all(ks.map(function (k) { return yc(s.taskHistory.delete(k)); }));
      }).then(function () { return yc(s.events.index('taskId').getAll(id)); }).then(function (evs) {
        return Promise.all(evs.map(function (e) { e.taskId = null; e.ngayCapNhat = Date.now(); return yc(s.events.put(e)); }));
      }).then(function () { return yc(s.tasks.delete(id)); });
    });
  }

  function lichSu(id) {
    return MW.db.layTheoChiMuc('taskHistory', 'taskId', id).then(function (ds) { return ds.sort(function (a, b) { return b.luc - a.luc; }); });
  }

  function taoNhom(ten) {
    return MW.db.giaoDich('taskGroups', 'readwrite', function (s) {
      return yc(s.taskGroups.getAll()).then(function (ds) {
        var k = MW.chuanHoaTim(ten);
        for (var i = 0; i < ds.length; i++) if (MW.chuanHoaTim(ds[i].ten) === k) throw new Error('TRUNG');
        var mauDs = ['#1d4ed8', '#15803d', '#b45309', '#b91c1c', '#7e22ce', '#0e7490', '#be185d', '#475569'];
        var thuTu = ds.reduce(function (m, g) { return Math.max(m, g.thuTu || 0); }, 0) + 1;
        var g = { id: MW.taoId(), ten: ten, mau: mauDs[ds.length % mauDs.length], thuTu: thuTu, ngayTao: Date.now(), ngayCapNhat: Date.now() };
        return yc(s.taskGroups.add(g)).then(function () { return g; });
      });
    });
  }

  function themNhanh(ten) {
    ten = (ten || '').trim();
    if (!ten) return Promise.reject(new Error('Hãy nhập tên việc.'));
    if (ten.length > 200) return Promise.reject(new Error('Tên việc tối đa 200 ký tự.'));
    return taoViec({ ten: ten });
  }

  /* ---------- Hiển thị dùng chung ---------- */
  var TEN_TRUONG = { ten: 'tên việc', moTa: 'mô tả', nhomId: 'nhóm', tuKhoa: 'từ khóa', ngayBatDau: 'ngày bắt đầu', uuTien: 'ưu tiên',
    ghiChu: 'ghi chú', ketQua: 'kết quả', nhacTruoc: 'nhắc trước', trangThai: 'trạng thái', tienDo: 'tiến độ', han: 'hạn', viecCon: 'việc con' };
  function giaTriLs(truong, v) {
    if (v == null || v === '') return '(trống)';
    if (truong === 'trangThai') return MW.danhMuc.ten('trangThai', v);
    if (truong === 'uuTien') return MW.danhMuc.ten('uuTien', v);
    if (truong === 'tienDo') return v + '%';
    if (truong === 'han' || truong === 'ngayBatDau') return MW.ngayHienThi(v) || '(trống)';
    if (Array.isArray(v)) return v.length ? v.join(', ') : '(trống)';
    var s = String(v); return s.length > 60 ? s.slice(0, 60) + '…' : s;
  }
  function moTaLs(l) {
    var so = function () { return giaTriLs(l.truong, l.cu) + ' → ' + giaTriLs(l.truong, l.moi); };
    var m;
    switch (l.loai) {
      case 'tao': m = 'Tạo việc'; break;
      case 'doi_trang_thai': m = 'Đổi trạng thái: ' + so(); break;
      case 'doi_tien_do': m = 'Đổi tiến độ: ' + so(); break;
      case 'doi_han': m = 'Đổi hạn: ' + so(); break;
      case 'hoan_thanh': m = 'Hoàn thành'; break;
      case 'mo_lai': m = 'Mở lại'; break;
      case 'xoa': m = 'Chuyển vào thùng rác'; break;
      case 'khoi_phuc': m = 'Khôi phục từ thùng rác'; break;
      case 'dinh_kem_them': m = 'Thêm tệp đính kèm: ' + (l.moi || ''); break;
      case 'dinh_kem_xoa': m = 'Xóa tệp đính kèm: ' + (l.cu || ''); break;
      default: m = 'Sửa ' + (TEN_TRUONG[l.truong] || l.truong) + (l.cu != null || l.moi != null ? ': ' + so() : '');
    }
    return m + (l.ghiChu ? ' (' + l.ghiChu + ')' : '');
  }

  function tenNhom(t, nhomMap) { return t.nhomId && nhomMap[t.nhomId] ? nhomMap[t.nhomId].ten : 'Chưa phân nhóm'; }
  function huyHieu(t, hn) {
    var a = [];
    var th = function (lop, chu) { a.push(h('span', { class: 'huy-hieu ' + lop, text: chu })); };
    if (laQuaHan(t, hn)) th('hh-loi', '⚠ Quá hạn');
    else if (laTamHoanQuaHan(t, hn)) th('hh-canh-bao', '⏸ Tạm hoãn, đã qua hạn');
    else if (t.trangThai === 'hoan_thanh' || t.trangThai === 'huy_bo' || t.trangThai === 'tam_hoan') a.push(MW.danhMuc.huyHieu('trangThai', t.trangThai));
    if (dangMo(t) || t.trangThai === 'tam_hoan') {
      if (t.uuTien === 'khan_cap' || t.uuTien === 'cao') a.push(MW.danhMuc.huyHieu('uuTien', t.uuTien));
    }
    return a;
  }
  function chuHan(t) { return t.han ? 'hạn ' + MW.ngayHienThi(t.han) : 'không có hạn'; }

  function chuyenHoanThanh(t, khiXong) {
    var xong = t.trangThai === 'hoan_thanh';
    (xong ? moLai(t.id) : datHoanThanh(t.id)).then(function () {
      ui.toast(xong ? 'Đã mở lại ' + t.ma : 'Đã hoàn thành ' + t.ma);
      if (khiXong) khiXong();
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Cập nhật việc'), { loai: 'loi' }); });
  }
  function doiHanNhanh(t, iso, khiXong) {
    doiHan(t.id, iso).then(function () {
      ui.toast('Đã dời ' + t.ma + ' sang ' + MW.ngayHienThi(iso));
      if (khiXong) khiXong();
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Dời hạn'), { loai: 'loi' }); });
  }

  // Một dòng việc (iPhone và các khối Tổng quan). opt: {hn, nhomMap, khiXong, hienDoi, moPane(t)}
  function dongViec(t, opt) {
    var xong = t.trangThai === 'hoan_thanh';
    var nut = h('button', { type: 'button', class: 'nut-tron' + (xong ? ' da-chon' : ''), 'aria-pressed': xong ? 'true' : 'false',
      'aria-label': (xong ? 'Mở lại ' : 'Đánh dấu hoàn thành ') + t.ma + ' ' + t.ten,
      onclick: function (e) { e.stopPropagation(); chuyenHoanThanh(t, opt.khiXong); } }, xong ? '✓' : '');
    var meta = [tenNhom(t, opt.nhomMap || {}), chuHan(t)];
    if (t.tienDo > 0 && t.tienDo < 100) meta.push(t.tienDo + '%');
    if (t.viecCon && t.viecCon.length) meta.push(MW.viecCon.chu(t.viecCon));   // v1.3
    var lk = h('a', { class: 'dv-than', href: '#/viec/' + encodeURIComponent(t.id) },
      h('span', { class: 'dv-ten' }, h('span', { class: 'dv-ma', text: t.ma }), ' ', h('span', { class: 'dv-ten-chu', text: t.ten })),
      h('span', { class: 'dv-phu phu nho' }, meta.join(' · '), ' ', huyHieu(t, opt.hn)));
    if (opt.moPane) lk.addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); opt.moPane(t); });
    var li = h('li', { class: 'dong-viec' + (xong || t.trangThai === 'huy_bo' ? ' da-xong' : '') }, nut, lk);
    if (MW.thaoTac) li.appendChild(MW.thaoTac.nutDong(t, opt.khiXong || function () { ui.lamMoi(); }));   // v1.3.3
    if (opt.hienDoi) {
      li.appendChild(h('div', { class: 'dv-doi' },
        h('button', { type: 'button', class: 'nut nut-nho', text: 'Dời hôm nay', onclick: function () { doiHanNhanh(t, opt.hn, opt.khiXong); } }),
        h('button', { type: 'button', class: 'nut nut-nho', text: 'Dời ngày mai', onclick: function () { doiHanNhanh(t, MW.congNgay(opt.hn, 1), opt.khiXong); } })));
    }
    return li;
  }

  /* ---------- Bảng lịch chọn ngày ----------
     Tự vẽ, không dùng bảng lịch của trình duyệt: Safari iPhone không mở được bảng đó từ một ô ẩn.
     chonNgay(iso | '', goiY) – goiY: ngày để mở đúng tháng khi ô còn trống. Trả Promise<'yyyy-mm-dd' | '' (xóa ngày) | null (đóng, không đổi)> */
  var LICH_NAM_DAU = 1900, LICH_NAM_CUOI = 2100;
  function chonNgay(iso, goiY) {
    var hn = MW.homNayISO(), con = iso || goiY || hn, y = +con.slice(0, 4), m = +con.slice(5, 7), kq = null, nutDong = null;
    var hai = function (n) { return (n < 10 ? '0' : '') + n; };
    var luoi = h('div', { class: 'cn-luoi' });
    var selThang = h('select', { class: 'o-nhap', 'aria-label': 'Tháng' });
    for (var i = 1; i <= 12; i++) selThang.appendChild(h('option', { value: String(i), text: 'Tháng ' + i }));
    var selNam = h('select', { class: 'o-nhap', 'aria-label': 'Năm' });
    for (var n = LICH_NAM_DAU; n <= LICH_NAM_CUOI; n++) selNam.appendChild(h('option', { value: String(n), text: String(n) }));
    var nutTruoc = h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Tháng trước', text: '‹', onclick: function () { doiThang(-1); } });
    var nutSau = h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Tháng sau', text: '›', onclick: function () { doiThang(1); } });
    function chon(v) { kq = v; nutDong.click(); }
    function doiThang(d) {
      var t = y * 12 + (m - 1) + d;
      if (t < LICH_NAM_DAU * 12 || t > LICH_NAM_CUOI * 12 + 11) return;
      y = Math.floor(t / 12); m = t % 12 + 1; ve();
    }
    function ve(focusIso) {
      selThang.value = String(m); selNam.value = String(y);
      nutTruoc.disabled = y === LICH_NAM_DAU && m === 1; nutSau.disabled = y === LICH_NAM_CUOI && m === 12;
      MW.xoaCon(luoi);
      ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach(function (t) { luoi.appendChild(h('span', { class: 'cn-thu', 'aria-hidden': 'true', text: t })); });
      var trong = (new Date(y, m - 1, 1).getDay() + 6) % 7, so = new Date(y, m, 0).getDate();
      for (var k = 0; k < trong; k++) luoi.appendChild(h('span', { 'aria-hidden': 'true' }));
      for (var d = 1; d <= so; d++) (function (ng) {
        luoi.appendChild(h('button', { type: 'button', 'data-ngay': ng, class: 'cn-o' + (ng === hn ? ' la-hom-nay' : '') + (ng === iso ? ' dang-chon' : ''),
          'aria-label': MW.ngayDayDu(ng) + (ng === hn ? ', hôm nay' : ''), 'aria-pressed': ng === iso ? 'true' : 'false', text: String(+ng.slice(8, 10)), onclick: function () { chon(ng); } }));
      })(y + '-' + hai(m) + '-' + hai(d));
      if (focusIso) { var o = luoi.querySelector('[data-ngay="' + focusIso + '"]'); if (o) o.focus(); }
    }
    luoi.addEventListener('keydown', function (e) {            // phím mũi tên trên máy tính
      var b = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], ng = e.target.getAttribute && e.target.getAttribute('data-ngay');
      if (!b || !ng) return;
      e.preventDefault();
      var moi = MW.congNgay(ng, b), nm = +moi.slice(0, 4);
      if (nm < LICH_NAM_DAU || nm > LICH_NAM_CUOI) return;
      y = nm; m = +moi.slice(5, 7); ve(moi);
    });
    selThang.addEventListener('change', function () { m = +selThang.value; ve(); });
    selNam.addEventListener('change', function () { y = +selNam.value; ve(); });
    if (y < LICH_NAM_DAU || y > LICH_NAM_CUOI) { y = +hn.slice(0, 4); m = +hn.slice(5, 7); }
    ve();
    var nd = h('div', { class: 'cn' }, h('div', { class: 'cn-dau' }, selThang, selNam, h('span', { class: 'cn-gian' }), nutTruoc, nutSau), luoi);
    var cacNut = [{ ma: 'nay', ten: 'Hôm nay' }, { ma: 'dong', ten: 'Xong' }];
    if (iso) cacNut.unshift({ ma: 'xoa', ten: 'Đặt lại' });
    return ui.hop({ tieuDe: 'Chọn ngày', noiDung: nd, nut: cacNut, macDinh: 'dong',
      khiMo: function (nut, nen) {
        nutDong = nut.dong;
        nen.classList.add('hop-lich');
        nen.addEventListener('click', function (e) { if (e.target === nen) nutDong.click(); });   // chạm ra ngoài để đóng
        setTimeout(function () { var o = luoi.querySelector('.dang-chon') || luoi.querySelector('.la-hom-nay'); if (o) o.focus(); }, 30);   // sau khi hộp thoại tự đặt tiêu điểm
      } }).then(function (ma) { return ma === 'nay' ? hn : ma === 'xoa' ? '' : ma === 'dong' ? kq : null; });
  }

  /* ---------- Ô ngày dd/mm/yyyy (có nút chọn bằng lịch) ---------- */
  // tuyChon.goiY(): trả ngày ISO để bảng lịch mở đúng tháng khi ô còn trống
  function oNgay(id, iso, tuyChon) {
    var o = h('input', { type: 'text', class: 'o-nhap', id: id, inputmode: 'numeric', placeholder: 'dd/mm/yyyy', autocomplete: 'off', value: MW.ngayHienThi(iso) });
    var nut = h('button', { type: 'button', class: 'nut nut-vuong o-ngay-nut', 'aria-label': 'Chọn ngày bằng lịch', 'aria-haspopup': 'dialog',
      onclick: moLich });
    function moLich() {
      nut.focus();                                           // cất bàn phím đang mở; Safari không tự chuyển con trỏ vào nút khi chạm
      chonNgay(MW.ngayLuu(o.value.trim()) || '', (tuyChon && tuyChon.goiY && tuyChon.goiY()) || '').then(function (kq) {
        if (kq === null) return;                             // đóng, không đổi
        o.value = kq ? MW.ngayHienThi(kq) : '';
        o.dispatchEvent(new Event('input', { bubbles: true }));
        o.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) {
      // Điện thoại: bàn phím số của iPhone không có dấu "/", nên chạm vào ô cũng mở bảng lịch
      o.readOnly = true;
      o.addEventListener('click', moLich);
    } else {
      // Máy tính: gõ liền 23122026 tự thành 23/12/2026
      o.addEventListener('input', function () { var m = /^(\d{2})(\d{2})(\d{4})$/.exec(o.value.trim()); if (m) o.value = m[1] + '/' + m[2] + '/' + m[3]; });
    }
    nut.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/></svg>';
    return { input: o, node: h('div', { class: 'o-ngay' }, o, nut),
      lay: function () { var v = o.value.trim(); if (!v) return ''; return MW.ngayLuu(v) || null; } };   // null = sai
  }
  function truongNgay(nhan, ng) {
    var id = ng.input.id;
    ng.input.setAttribute('aria-describedby', id + '-loi');
    return h('div', { class: 'truong' }, h('label', { for: id, text: nhan }), ng.node, h('div', { class: 'loi-dong', id: id + '-loi', role: 'alert' }));
  }

  /* =====================================================================
     MÀN HÌNH CÔNG VIỆC
     ===================================================================== */
  var LOC0 = { tim: '', nhom: [], trangThai: [], uuTien: [], tu: '', den: '', sapXep: 'han', huong: 1 };
  // Sao sâu các mảng: nếu chỉ Object.assign thì bộ lọc dùng chung mảng với LOC0 (lỗi L01)
  function locMoi(giu) { return Object.assign({}, LOC0, { nhom: [], trangThai: [], uuTien: [] }, giu || {}); }
  var loc = locMoi();                                      // bộ lọc giữ trong phiên (không lưu ổ đĩa)
  function demLoc(L) { return (L.nhom.length ? 1 : 0) + (L.trangThai.length ? 1 : 0) + (L.uuTien.length ? 1 : 0) + (L.tu || L.den ? 1 : 0); }
  function xoaLoc() { loc = locMoi({ tim: loc.tim, sapXep: loc.sapXep, huong: loc.huong }); }

  function chuaTu(t, nhomMap, q) {
    var kho = [t.ma, t.ten, t.moTa, t.ghiChu, t.ketQua, (t.tuKhoa || []).join(' '), tenNhom(t, nhomMap), MW.viecCon ? MW.viecCon.tenGop(t.viecCon) : ''].join(' ');
    return MW.chuanHoaTim(kho).indexOf(q) >= 0;
  }
  function locViec(ds, L, nhomMap) {
    var q = MW.chuanHoaTim(L.tim);
    return ds.filter(function (t) {
      if (q && !chuaTu(t, nhomMap, q)) return false;
      if (L.nhom.length && L.nhom.indexOf(t.nhomId || '_none') < 0) return false;
      if (L.trangThai.length && L.trangThai.indexOf(t.trangThai) < 0) return false;
      if (L.uuTien.length && L.uuTien.indexOf(t.uuTien) < 0) return false;
      if (L.tu && (!t.han || t.han < L.tu)) return false;
      if (L.den && (!t.han || t.han > L.den)) return false;
      return true;
    });
  }
  function sapXepViec(ds, L) {
    var a = ds.slice(), hg = L.huong;
    var dongCuoi = function (x, y) { var d = (laDong(x) ? 1 : 0) - (laDong(y) ? 1 : 0); return d; };
    a.sort(function (x, y) {
      if (L.sapXep === 'han') return dongCuoi(x, y) || hg * soSanhHan(x, y);
      if (L.sapXep === 'uutien') return dongCuoi(x, y) || hg * ((HANG_UU_TIEN[y.uuTien] || 0) - (HANG_UU_TIEN[x.uuTien] || 0)) || soSanhHan(x, y);
      if (L.sapXep === 'tao') return hg * (y.ngayTao - x.ngayTao);
      if (L.sapXep === 'ma') return hg * (x.ma < y.ma ? -1 : x.ma > y.ma ? 1 : 0);
      if (L.sapXep === 'ten') return hg * String(x.ten).localeCompare(String(y.ten), 'vi');
      if (L.sapXep === 'nhom') return hg * 0;
      if (L.sapXep === 'trangthai') { var tuTT = MW.danhMuc.thuTuMa('trangThai'); return hg * ((tuTT[x.trangThai] == null ? 99 : tuTT[x.trangThai]) - (tuTT[y.trangThai] == null ? 99 : tuTT[y.trangThai])); }
      if (L.sapXep === 'tiendo') return hg * (y.tienDo - x.tienDo);
      return 0;
    });
    return a;
  }

  // Khối nhập bộ lọc (dùng cho tờ phủ trên iPhone và khung trái trên máy tính)
  function khoiBoLoc(L, d, khiDoi) {
    var goc = h('div', { class: 'bo-loc' });
    var nhomCb = function (tieu, ds, kieu) {
      var fs = h('fieldset', { class: 'nhom-chon' }, h('legend', { text: tieu }));
      ds.forEach(function (x) {
        var cb = h('input', { type: 'checkbox', checked: L[kieu].indexOf(x.ma) >= 0, onchange: function () {
          var i = L[kieu].indexOf(x.ma);
          if (cb.checked && i < 0) L[kieu].push(x.ma); if (!cb.checked && i >= 0) L[kieu].splice(i, 1);
          if (khiDoi) khiDoi();
        } });
        fs.appendChild(h('label', { class: 'dong-bat' }, cb, h('span', { text: x.ten })));
      });
      return fs;
    };
    var dsNhom = [{ ma: '_none', ten: 'Chưa phân nhóm' }].concat(d.nhom.map(function (g) { return { ma: g.id, ten: g.ten }; }));
    goc.appendChild(nhomCb('Nhóm', dsNhom, 'nhom'));
    goc.appendChild(nhomCb('Trạng thái', MW.danhMuc.trangThai(), 'trangThai'));
    goc.appendChild(nhomCb('Ưu tiên', MW.danhMuc.uuTien(), 'uuTien'));
    var tu = oNgay('loc-tu', L.tu), den = oNgay('loc-den', L.den);
    var doiNgay = function () {
      var a = tu.lay(), b = den.lay();
      ui.datLoi(tu.input, a === null ? 'Ngày không đúng (dd/mm/yyyy).' : '');
      ui.datLoi(den.input, b === null ? 'Ngày không đúng (dd/mm/yyyy).' : '');
      if (a === null || b === null) return;
      if (a && b && a > b) { ui.datLoi(den.input, '"Đến ngày" phải sau "Từ ngày".'); return; }
      L.tu = a; L.den = b; if (khiDoi) khiDoi();
    };
    tu.input.addEventListener('change', doiNgay); den.input.addEventListener('change', doiNgay);
    goc.appendChild(h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Hạn' }), truongNgay('Từ ngày', tu), truongNgay('Đến ngày', den)));
    goc.kiem = function () { doiNgay(); return tu.lay() !== null && den.lay() !== null && !(tu.lay() && den.lay() && tu.lay() > den.lay()); };
    return goc;
  }

  var MQ = window.matchMedia ? window.matchMedia('(min-width: 900px)') : { matches: false };
  var CAC_COT = [['ma', 'Mã'], ['ten', 'Tên việc'], ['nhom', 'Nhóm'], ['han', 'Hạn'], ['uutien', 'Ưu tiên'], ['trangthai', 'Trạng thái'], ['tiendo', '%']];

  function veCongViec(vung) {
    var d = null, mayTinh = MQ.matches, ctrlPane = null;
    var hopDs = h('div', { class: 'cv-ds' });
    var hopNgoai = h('div', { class: 'cv-ngoai' });          // kết quả tìm ở nơi khác (sự kiện…)
    var kenNgoai = 0;
    var hopChip = h('div', { class: 'cv-chip' });
    var dem = h('p', { class: 'phu nho cv-dem', 'aria-live': 'polite' });
    var dsXuat = [];                                        // danh sách đang hiển thị (đã lọc, đã sắp xếp) cho nút Xuất CSV
    var nutXuat = h('button', { type: 'button', class: 'nut nut-nho', id: 'cv-xuat-csv', text: 'Xuất CSV', onclick: function () {
      if (!d || !dsXuat.length || !MW.xuat) return;
      nutXuat.disabled = true;
      Promise.resolve().then(function () { return MW.xuat.xuatViec(dsXuat.slice(), d.nhomMap); })
        .catch(function (e) { ui.toast(MW.loiChu(e, 'Xuất CSV'), { loai: 'loi' }); })
        .then(function () { nutXuat.disabled = false; });
    } });
    var nutChep = MW.saoChep ? MW.saoChep.nut() : null;                      // v1.3.1: sao chép việc để dán Zalo
    var hangDem = h('div', { class: 'cv-hang-dem' }, dem, h('div', { class: 'cv-hang-nut' }, (MW.xuat && mayTinh) ? nutXuat : null, mayTinh ? nutChep : null));
    var hopPane = h('aside', { class: 'cv-pane', hidden: true, 'aria-label': 'Chi tiết việc' });
    var panelLoc = h('div', { class: 'cv-loc the' });
    var nutLoc = h('button', { type: 'button', class: 'nut', onclick: moTo });
    var sel = h('select', { class: 'o-nhap cv-sapxep', 'aria-label': 'Sắp xếp' });
    [['han', 'Sắp xếp: hạn'], ['uutien', 'Sắp xếp: ưu tiên'], ['tao', 'Sắp xếp: mới tạo']].forEach(function (x) {
      sel.appendChild(h('option', { value: x[0], text: x[1], selected: loc.sapXep === x[0] }));
    });
    sel.addEventListener('change', function () { loc.sapXep = sel.value; loc.huong = 1; veDs(); });
    var tim = h('input', { type: 'text', class: 'o-nhap', id: 'cv-tim', placeholder: 'Tìm việc, sự kiện: tên, mã, ghi chú, địa điểm…', autocomplete: 'off', value: loc.tim, 'aria-label': 'Tìm việc và sự kiện' });
    var hen;
    tim.addEventListener('input', function () { clearTimeout(hen); hen = setTimeout(function () { loc.tim = tim.value; veDs(); }, 150); });

    vung.appendChild(ui.tieuDe('Công việc', { nut: mayTinh ? [h('a', { class: 'nut nut-chinh', href: '#/viec/moi', text: '+ Thêm việc' })] : [] }));
    var thanh = h('div', { class: 'cv-tim' }, tim);
    vung.appendChild(thanh);
    if (!mayTinh) vung.appendChild(h('div', { class: 'cv-cong-cu' }, nutLoc, sel, MW.xuat ? nutXuat : null, nutChep));
    var khung = h('div', { class: 'cv-khung' + (mayTinh ? ' cv-may' : '') });
    if (mayTinh) { khung.appendChild(panelLoc); }
    var giua = h('div', { class: 'cv-giua' }, hopChip, hangDem, hopDs, hopNgoai);
    khung.appendChild(giua);
    khung.appendChild(hopPane);
    vung.appendChild(khung);
    if (!mayTinh) vung.appendChild(h('a', { class: 'fab', href: '#/viec/moi', 'aria-label': 'Thêm việc mới' }, '+'));
    hopDs.appendChild(h('p', { class: 'phu can-giua', text: 'Đang tải…' }));

    function moTo() {
      var tam = { nhom: loc.nhom.slice(), trangThai: loc.trangThai.slice(), uuTien: loc.uuTien.slice(), tu: loc.tu, den: loc.den };
      var kh = khoiBoLoc(tam, d, null);
      ui.hop({ tieuDe: 'Lọc công việc', noiDung: kh, macDinh: 'ap',
        nut: [{ ma: 'xoa', ten: 'Xóa lọc' }, { ma: 'ap', ten: 'Áp dụng', loai: 'chinh' }],
        kiem: function (ma) { return ma === 'xoa' ? true : kh.kiem(); } }).then(function (ma) {
        if (ma === 'xoa') { xoaLoc(); veDs(); }
        else if (ma === 'ap') { Object.assign(loc, tam); veDs(); }
      });
    }

    function chip(nhan, goBo) {
      return h('button', { type: 'button', class: 'chip', 'aria-label': 'Bỏ lọc ' + nhan, onclick: goBo }, nhan + ' ', h('span', { 'aria-hidden': 'true', text: '✕' }));
    }
    function veChip() {
      MW.xoaCon(hopChip);
      var n = demLoc(loc);
      nutLoc.textContent = n ? 'Lọc ' + n : 'Lọc';
      if (!n || mayTinh) return;
      var them = function (nhan, fn) { hopChip.appendChild(chip(nhan, function () { fn(); veDs(); if (mayTinh) veLocMay(); })); };
      loc.nhom.forEach(function (m) { them(m === '_none' ? 'Chưa phân nhóm' : (d.nhomMap[m] ? d.nhomMap[m].ten : 'Nhóm đã xóa'), function () { loc.nhom.splice(loc.nhom.indexOf(m), 1); }); });
      loc.trangThai.forEach(function (m) { them(MW.danhMuc.ten('trangThai', m), function () { loc.trangThai.splice(loc.trangThai.indexOf(m), 1); }); });
      loc.uuTien.forEach(function (m) { them(MW.danhMuc.ten('uuTien', m), function () { loc.uuTien.splice(loc.uuTien.indexOf(m), 1); }); });
      if (loc.tu || loc.den) them('Hạn ' + (loc.tu ? MW.ngayHienThi(loc.tu) : '…') + ' – ' + (loc.den ? MW.ngayHienThi(loc.den) : '…'), function () { loc.tu = ''; loc.den = ''; });
      hopChip.appendChild(h('button', { type: 'button', class: 'nut nut-nho', text: 'Xóa lọc', onclick: function () { xoaLoc(); veDs(); if (mayTinh) veLocMay(); } }));
    }

    function veLocMay() {
      MW.xoaCon(panelLoc);
      panelLoc.appendChild(h('h2', { text: 'Bộ lọc' }));
      panelLoc.appendChild(khoiBoLoc(loc, d, function () { veDs(); veChipThoi(); }));
      panelLoc.appendChild(h('button', { type: 'button', class: 'nut', text: 'Xóa lọc', onclick: function () { xoaLoc(); veDs(); veLocMay(); } }));
    }
    function veChipThoi() { /* máy tính: bộ lọc đã hiện ở khung trái nên không cần chip */ }

    function lamMoi() { return tai().then(function (dl) { d = dl; veDs(); }); }

    function moPane(t) {
      if (ctrlPane && ui.coFormChuaLuu()) {
        ui.hoi({ tieuDe: 'Bỏ các thay đổi chưa lưu?', noiDung: 'Bạn đang sửa dở một việc. Chuyển sang việc khác sẽ mất phần đã nhập.', nutXacNhan: 'Bỏ và chuyển', nutHuy: 'Ở lại', nguyHiem: true })
          .then(function (co) { if (co) { ui.danhDauChuaLuu('viec-pane', false); doMo(t); } });
        return;
      }
      doMo(t);
    }
    function doMo(t) {
      hopPane.hidden = false; khung.classList.add('co-pane');
      ctrlPane = t.id;
      MW.xoaCon(hopPane);
      veForm(hopPane, t.id, { nhung: true,
        khiXong: function () { ctrlPane = null; hopPane.hidden = true; khung.classList.remove('co-pane'); MW.xoaCon(hopPane); lamMoi(); },
        khiDong: function () { ctrlPane = null; hopPane.hidden = true; khung.classList.remove('co-pane'); MW.xoaCon(hopPane); veDs(); } });
      veDs();
    }

    // Kết quả tìm kiếm ở nơi khác (sự kiện…) đăng ký qua MW.timThem; bỏ kết quả cũ nếu đã gõ tiếp
    function veNgoai() {
      var q = MW.chuanHoaTim(loc.tim), kt = ++kenNgoai;
      MW.xoaCon(hopNgoai);
      if (!q) return;
      MW.timThem.forEach(function (n) {
        Promise.resolve().then(function () { return n.tim(q); }).then(function (kq) {
          if (kt !== kenNgoai || !kq.length) return;
          var ul = h('ul', { class: 'danh-sach-menu' });
          kq.forEach(function (m) {
            ul.appendChild(h('li', null, h('a', { class: 'dong-menu', href: m.href },
              h('span', { class: 'dong-menu-nd' }, h('strong', { text: m.tieuDe }), h('span', { class: 'phu nho', text: m.phu || '' })),
              h('span', { class: 'phu', 'aria-hidden': 'true' }, '›'))));
          });
          hopNgoai.appendChild(h('section', { class: 'the khoi-ngoai' }, h('h2', { text: n.ten + ' khớp (' + kq.length + ')' }), ul));
        }).catch(function (e) { console.error('[MY WORK] tìm ' + n.id, e); });
      });
    }

    function veDs() {
      if (!d) return;
      veNgoai();
      veChip();
      var tatCa = d.viec;
      MW.xoaCon(hopDs);
      dsXuat = [];
      nutXuat.disabled = true;
      if (!tatCa.length) {
        dem.textContent = '';
        hopDs.appendChild(ui.trangThaiTrong('Chưa có việc nào', 'Bấm dấu + để thêm việc đầu tiên. Chỉ cần gõ tên việc.'));
        return;
      }
      var kq = sapXepViec(locViec(tatCa, loc, d.nhomMap), loc);
      dem.textContent = 'Hiển thị ' + kq.length + ' / ' + tatCa.length + ' việc';
      dsXuat = kq; nutXuat.disabled = !kq.length;
      if (!kq.length) {
        hopDs.appendChild(ui.trangThaiTrong('Không có việc nào khớp', 'Thử bớt từ khóa hoặc bỏ bớt điều kiện lọc.',
          h('button', { type: 'button', class: 'nut', text: 'Xóa lọc và tìm kiếm', onclick: function () { xoaLoc(); loc.tim = ''; tim.value = ''; veDs(); if (mayTinh) veLocMay(); } })));
        return;
      }
      var opt = { hn: d.hn, nhomMap: d.nhomMap, khiXong: lamMoi, moPane: mayTinh ? moPane : null };
      if (mayTinh) { hopDs.appendChild(bang(kq, opt)); return; }
      var ul = h('ul', { class: 'ds-viec' });
      kq.forEach(function (t) { ul.appendChild(dongViec(t, opt)); });
      hopDs.appendChild(ul);
    }

    function bang(kq, opt) {
      var tb = h('table', { class: 'bang-viec' });
      var tr = h('tr', null, h('th', { class: 'cot-tron' }, h('span', { class: 'an-chu', text: 'Hoàn thành' })));
      CAC_COT.forEach(function (c) {
        var sx = ['han', 'uutien', 'ma', 'ten', 'trangthai', 'tiendo'].indexOf(c[0]) >= 0;
        var th = h('th', { class: 'cot-' + c[0], 'aria-sort': loc.sapXep === c[0] ? (loc.huong === 1 ? 'ascending' : 'descending') : null });
        if (sx) th.appendChild(h('button', { type: 'button', class: 'tieu-cot', onclick: function () {
          if (loc.sapXep === c[0]) loc.huong = -loc.huong; else { loc.sapXep = c[0]; loc.huong = 1; } veDs(); },
          text: c[1] + (loc.sapXep === c[0] ? (loc.huong === 1 ? ' ▲' : ' ▼') : '') }));
        else th.textContent = c[1];
        tr.appendChild(th);
      });
      tr.appendChild(h('th', { class: 'cot-thaotac', text: 'Thao tác' }));
      tb.appendChild(h('thead', null, tr));
      var body = h('tbody');
      kq.forEach(function (t) {
        var xong = t.trangThai === 'hoan_thanh';
        var nut = h('button', { type: 'button', class: 'nut-tron' + (xong ? ' da-chon' : ''), 'aria-pressed': xong ? 'true' : 'false',
          'aria-label': (xong ? 'Mở lại ' : 'Đánh dấu hoàn thành ') + t.ma, onclick: function (e) { e.stopPropagation(); chuyenHoanThanh(t, opt.khiXong); } }, xong ? '✓' : '');
        var lk = h('a', { href: '#/viec/' + encodeURIComponent(t.id), class: 'dv-ten-chu', text: t.ten });
        lk.addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); e.stopPropagation(); opt.moPane(t); });
        var r = h('tr', { class: (xong || t.trangThai === 'huy_bo' ? 'da-xong ' : '') + (ctrlPane === t.id ? 'dang-mo' : ''), onclick: function () { opt.moPane(t); } },
          h('td', { class: 'cot-tron' }, nut), h('td', { class: 'cot-ma', text: t.ma }), h('td', { class: 'cot-ten' }, lk),
          h('td', { class: 'cot-nhom', text: tenNhom(t, d.nhomMap) }), h('td', { class: 'cot-han', text: t.han ? MW.ngayHienThi(t.han) : '' }),
          h('td', { class: 'cot-uutien' }, MW.danhMuc.huyHieu('uuTien', t.uuTien)),
          h('td', { class: 'cot-trangthai' }, huyHieu(t, d.hn).length ? huyHieu(t, d.hn).slice(0, 1) : MW.danhMuc.huyHieu('trangThai', t.trangThai),
            laQuaHan(t, d.hn) ? h('span', { class: 'phu nho', text: ' ' + MW.danhMuc.ten('trangThai', t.trangThai) }) : null),
          h('td', { class: 'cot-tiendo', text: t.tienDo + '%' + (t.viecCon && t.viecCon.length ? ' · ' + MW.viecCon.chu(t.viecCon) : '') }),
          h('td', { class: 'cot-thaotac' }, MW.thaoTac ? MW.thaoTac.nutBang(t, opt.khiXong) : null));
        body.appendChild(r);
      });
      tb.appendChild(body);
      return h('div', { class: 'bang-cuon' }, tb);
    }

    var doiMq = function () { if (MQ.matches !== mayTinh) ui.lamMoi(); };
    if (MQ.addEventListener) MQ.addEventListener('change', doiMq);
    var khiTabKhac = function () { lamMoi(); };
    MW.bus.on('lamMoiDuLieu', khiTabKhac);

    return lamMoi().then(function () {
      if (mayTinh) veLocMay();
      return function () { kenNgoai++; if (MQ.removeEventListener) MQ.removeEventListener('change', doiMq); MW.bus.off('lamMoiDuLieu', khiTabKhac); clearTimeout(hen); ui.danhDauChuaLuu('viec-pane', false); };
    }).catch(function (e) {
      MW.xoaCon(hopDs);
      hopDs.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được danh sách việc' }), h('p', { text: MW.loiChu(e, 'Đọc công việc') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  /* =====================================================================
     BIỂU MẪU VIỆC (thêm / sửa / chi tiết + lịch sử)
     ===================================================================== */
  function veForm(vung, id, opt) {
    opt = opt || {};
    var moi = !id || id === 'moi';
    if (moi) id = null;
    var khoa = opt.nhung ? 'viec-pane' : 'viec-form';
    var quayLai = function () { if (opt.khiDong) opt.khiDong(); else ui.diDen('cong-viec'); };

    return Promise.all([id ? MW.db.lay('tasks', id) : null, MW.db.layTatCa('taskGroups'),
      moi ? MW.db.lay('settings', 'boDem') : null, id ? lichSu(id) : []]).then(function (kq) {
      var raw = kq[0], nhom = kq[1].sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0); });
      if (id && !raw) {
        vung.appendChild(ui.tieuDe('Không tìm thấy việc', { quayLai: opt.nhung ? null : 'cong-viec' }));
        vung.appendChild(ui.trangThaiTrong('Việc này không còn', 'Có thể đã bị xóa hẳn ở cửa sổ khác.', h('button', { type: 'button', class: 'nut', text: 'Về danh sách', onclick: quayLai })));
        return;
      }
      var t = chuanHoa(raw || {});
      if (id && t.daXoa === 1) {
        vung.appendChild(ui.tieuDe(t.ma, { quayLai: opt.nhung ? null : 'cong-viec' }));
        vung.appendChild(ui.trangThaiTrong('Việc "' + t.ten + '" đang ở Thùng rác', 'Khôi phục để xem và sửa.', h('button', { type: 'button', class: 'nut nut-chinh', text: 'Khôi phục', onclick: function () {
          khoiPhuc(id).then(function () { ui.toast('Đã khôi phục ' + t.ma); if (opt.khiXong) opt.khiXong(); else ui.lamMoi(); }).catch(function (e) { ui.toast(MW.loiChu(e, 'Khôi phục'), { loai: 'loi' }); });
        } })));
        return;
      }
      var dang = moi ? { value: (kq[2] && kq[2].value && kq[2].value.task || 0) + 1 } : null;
      var tieuDe = moi ? 'Việc mới' : t.ma + ' · chi tiết';

      /* --- các ô --- */
      var oTen = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-ten', autocomplete: 'off', value: t.ten, 'aria-required': 'true' });
      var oNhom = h('select', { class: 'o-nhap', id: khoa + '-nhom' });
      var dsNhomHienTai = nhom.slice();
      function napNhom(chon) {
        MW.xoaCon(oNhom);
        oNhom.appendChild(h('option', { value: '', text: 'Chưa phân nhóm', selected: !chon }));
        dsNhomHienTai.forEach(function (g) { oNhom.appendChild(h('option', { value: g.id, text: g.ten, selected: g.id === chon })); });
        oNhom.appendChild(h('option', { value: '_moi', text: '＋ Tạo nhóm mới…' }));
      }
      var nhomTruoc = t.nhomId && nhom.some(function (g) { return g.id === t.nhomId; }) ? t.nhomId : '';
      napNhom(nhomTruoc);
      oNhom.addEventListener('change', function () {
        if (oNhom.value !== '_moi') { nhomTruoc = oNhom.value; return; }
        var tn = h('input', { type: 'text', class: 'o-nhap', maxlength: '60', autocomplete: 'off', 'aria-label': 'Tên nhóm mới' });
        ui.hop({ tieuDe: 'Tạo nhóm mới', noiDung: ui.truong('Tên nhóm', tn, { batBuoc: true }), macDinh: 'tao',
          nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'tao', ten: 'Tạo nhóm', loai: 'chinh' }],
          kiem: function (ma) {
            if (ma !== 'tao') return true;
            var v = tn.value.trim();
            ui.datLoi(tn, !v ? 'Hãy nhập tên nhóm.' : v.length > 60 ? 'Tên nhóm tối đa 60 ký tự.' : '');
            return !!v && v.length <= 60;
          } }).then(function (ma) {
          if (ma !== 'tao') { oNhom.value = nhomTruoc; return; }
          return taoNhom(tn.value.trim()).then(function (g) { dsNhomHienTai.push(g); napNhom(g.id); nhomTruoc = g.id; ui.toast('Đã tạo nhóm "' + g.ten + '"'); markDirty(); },
            function (e) { oNhom.value = nhomTruoc; if (e && e.message === 'TRUNG') ui.toast('Đã có nhóm tên này.', { loai: 'loi' }); else throw e; });
        }).catch(function (e) { ui.toast(MW.loiChu(e, 'Tạo nhóm'), { loai: 'loi' }); });
      });
      var ngHan = oNgay(khoa + '-han', t.han), ngBd = oNgay(khoa + '-bd', t.ngayBatDau);
      var oUt = h('select', { class: 'o-nhap', id: khoa + '-ut' });
      MW.danhMuc.uuTien().forEach(function (x) { oUt.appendChild(h('option', { value: x.ma, text: x.ten, selected: x.ma === t.uuTien })); });
      var oMoTa = h('textarea', { class: 'o-nhap', id: khoa + '-mota', rows: '3' }); oMoTa.value = t.moTa;
      var oTk = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-tk', autocomplete: 'off', value: (t.tuKhoa || []).join(', ') });
      var oTt = h('select', { class: 'o-nhap', id: khoa + '-tt' });
      MW.danhMuc.trangThai().forEach(function (x) { oTt.appendChild(h('option', { value: x.ma, text: x.ten, selected: x.ma === t.trangThai })); });
      var oTd = h('input', { type: 'number', class: 'o-nhap o-so', id: khoa + '-td', inputmode: 'numeric', min: '0', max: '100', step: '1', value: String(t.tienDo) });
      oTt.addEventListener('change', function () { if (oTt.value === 'hoan_thanh') oTd.value = '100'; });
      var vc = MW.viecCon ? MW.viecCon.khoiTrongForm({ viec: t, tien: khoa, oTienDo: oTd, oTrangThai: oTt, khiDoi: function () { markDirty(); } }) : null;   // v1.3
      var oGc = h('textarea', { class: 'o-nhap', id: khoa + '-gc', rows: '2' }); oGc.value = t.ghiChu;
      var oKq = h('textarea', { class: 'o-nhap', id: khoa + '-kq', rows: '2' }); oKq.value = t.ketQua;
      var cbNhac = {};
      var nhacChon = (t.nhacTruoc || []).slice();
      var nhacKhac = nhacChon.filter(function (n) { return [0, 1, 3, 7].indexOf(n) < 0; });
      var fsNhac = h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Nhắc trước hạn' }));
      [[0, 'Đúng lúc (ngày đến hạn)'], [1, 'Trước 1 ngày'], [3, 'Trước 3 ngày'], [7, 'Trước 7 ngày']].forEach(function (x) {
        cbNhac[x[0]] = h('input', { type: 'checkbox', checked: nhacChon.indexOf(x[0]) >= 0 });
        fsNhac.appendChild(h('label', { class: 'dong-bat' }, cbNhac[x[0]], h('span', { text: x[1] })));
      });
      var oNk = h('input', { type: 'text', class: 'o-nhap', id: khoa + '-nk', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Ví dụ: 14, 30', value: nhacKhac.join(', ') });
      fsNhac.appendChild(ui.truong('Số ngày khác (cách nhau dấu phẩy)', oNk, { ghiChu: 'Nhắc hiện trong ứng dụng khi đang mở. Việc không có hạn thì không nhắc.' }));

      // v1.1: mục "Lặp lại" (việc mới) hoặc nhãn "Thuộc quy tắc lặp" (việc đã có)
      var dk = MW.dinhKy ? MW.dinhKy.khoiTrongForm({ moi: moi, viec: t, tien: khoa + '-dk', layNeo: function () { return ngHan.lay() || ''; } }) : null;
      if (dk && dk.capNhat) ngHan.input.addEventListener('input', dk.capNhat);
      // v1.2: mục Tệp đính kèm (việc đã có: ghi ngay; việc mới: giữ tạm, ghi cùng lượt Lưu)
      var att = MW.dinhKem ? MW.dinhKem.khoiTrongForm({ taskId: id, tien: khoa, khiDoi: function () { markDirty(); } }) : null;

      var nutLuu = h('button', { type: 'button', class: 'nut nut-chinh', text: 'Lưu', onclick: luuViec });
      var tdForm = ui.tieuDe(tieuDe + (moi && dang ? ' (dự kiến ' + maCV(dang.value) + ')' : ''),
        { quayLai: opt.nhung ? null : 'cong-viec', nut: opt.nhung ? [h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Đóng', text: '✕', onclick: function () { huyPane(); } }), nutLuu] : [nutLuu] });
      vung.appendChild(tdForm);

      if (!moi && MW.thaoTac) vung.appendChild(MW.thaoTac.thanh(t, function () { if (opt.khiXong) opt.khiXong(); else ui.lamMoi(); }));   // v1.3.3
      var form = h('form', { class: 'the form-viec', novalidate: 'novalidate' });
      form.addEventListener('submit', function (e) { e.preventDefault(); luuViec(); });
      form.appendChild(ui.truong('Tên việc', oTen, { batBuoc: true }));
      form.appendChild(h('div', { class: 'hang-hai' }, ui.truong('Nhóm', oNhom), ui.truong('Ưu tiên', oUt)));
      form.appendChild(truongNgay('Hạn (dd/mm/yyyy)', ngHan));
      if (vc) form.appendChild(vc.node);
      var ct = h('details', { class: 'chi-tiet-form', open: !moi }, h('summary', { text: 'Chi tiết' }));
      ct.appendChild(ui.truong('Mô tả', oMoTa));
      ct.appendChild(ui.truong('Từ khóa (cách nhau dấu phẩy)', oTk));
      ct.appendChild(truongNgay('Ngày bắt đầu (dd/mm/yyyy)', ngBd));
      ct.appendChild(h('div', { class: 'hang-hai' }, ui.truong('Trạng thái', oTt), ui.truong('Tiến độ (%)', oTd)));
      ct.appendChild(ui.truong('Ghi chú', oGc));
      ct.appendChild(ui.truong('Kết quả', oKq));
      ct.appendChild(fsNhac);
      if (dk) ct.appendChild(dk.node || dk);
      if (att) ct.appendChild(att.node);
      form.appendChild(ct);
      var thongTin = [];
      if (!moi) {
        thongTin.push('Tạo lúc ' + MW.thoiDiemHienThi(t.ngayTao) + ' · cập nhật ' + MW.thoiDiemHienThi(t.ngayCapNhat));
        if (t.hanGoc && t.hanGoc !== t.han) thongTin.push('Hạn ban đầu ' + MW.ngayHienThi(t.hanGoc) + ', đã dời ' + (t.soLanDoi || 0) + ' lần');
        if (t.ngayHoanThanh) thongTin.push(MW.danhMuc.ten('trangThai', 'hoan_thanh') + ' ngày ' + MW.ngayHienThi(t.ngayHoanThanh));
        form.appendChild(h('p', { class: 'phu nho', text: thongTin.join(' · ') }));
      }
      vung.appendChild(form);

      if (!moi) {
        var ds = h('ul', { class: 'ds-ls' });
        var tdLs = h('summary', { text: 'Lịch sử cập nhật (' + kq[3].length + ')' });
        function veLs(dsLs) {
          MW.xoaCon(ds);
          dsLs.forEach(function (l) { ds.appendChild(h('li', null, h('span', { class: 'phu nho', text: MW.thoiDiemHienThi(l.luc) }), ' ', h('span', { text: moTaLs(l) }))); });
          tdLs.textContent = 'Lịch sử cập nhật (' + dsLs.length + ')';
        }
        veLs(kq[3]);
        vung.appendChild(h('details', { class: 'the chi-tiet-form' }, tdLs, ds));
        // v1.2: thêm, xóa tệp đính kèm ghi lịch sử ngay -> làm mới danh sách lịch sử đang hiện
        var khiTepDoi = function (m) {
          if (!ds.isConnected) { MW.bus.off('dinhKemDoi', khiTepDoi); return; }
          if (m && m.taskId === id) lichSu(id).then(veLs);
        };
        MW.bus.on('dinhKemDoi', khiTepDoi);
        var xong = t.trangThai === 'hoan_thanh';
        vung.appendChild(h('div', { class: 'hang-nut' },
          h('button', { type: 'button', class: 'nut', text: xong ? 'Mở lại việc' : 'Đánh dấu hoàn thành', onclick: function () {
            if (ui.coFormChuaLuu()) { ui.thongBao('Hãy lưu trước', 'Bạn đang sửa dở. Hãy bấm Lưu (hoặc bỏ thay đổi) trước khi đổi trạng thái.'); return; }
            chuyenHoanThanh(t, function () { if (opt.khiXong) opt.khiXong(); else ui.lamMoi(); });
          } }),
          h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Chuyển vào thùng rác', onclick: function () {
            ui.hoi({ tieuDe: 'Chuyển "' + t.ten + '" vào thùng rác?', noiDung: 'Việc sẽ biến mất khỏi danh sách và Tổng quan. Bạn có thể khôi phục ở mục Thêm → Thùng rác, kèm đủ lịch sử.', nutXacNhan: 'Chuyển vào thùng rác', nguyHiem: true })
              .then(function (co) {
                if (!co) return;
                return xoaMem(id).then(function () { ui.danhDauChuaLuu(khoa, false); ui.toast('Đã chuyển ' + t.ma + ' vào thùng rác'); if (opt.khiXong) opt.khiXong(); else ui.diDen('cong-viec'); });
              }).catch(function (e) { ui.toast(MW.loiChu(e, 'Xóa việc'), { loai: 'loi' }); });
          } })));
      }

      function markDirty() { ui.danhDauChuaLuu(khoa, true); }
      form.addEventListener('input', markDirty); form.addEventListener('change', markDirty);
      function huyPane() {
        if (!ui.coFormChuaLuu()) { if (opt.khiDong) opt.khiDong(); return; }
        ui.hoi({ tieuDe: 'Bỏ các thay đổi chưa lưu?', noiDung: 'Đóng sẽ mất phần đã nhập.', nutXacNhan: 'Bỏ và đóng', nutHuy: 'Ở lại', nguyHiem: true })
          .then(function (co) { if (co) { ui.danhDauChuaLuu(khoa, false); if (opt.khiDong) opt.khiDong(); } });
      }

      /* --- kiểm tra và lưu --- */
      function thuThap() {
        var loi = null;
        var bao = function (o, m) { ui.datLoi(o, m); if (m && !loi) loi = o; };
        var ten = oTen.value.trim();
        bao(oTen, !ten ? 'Hãy nhập tên việc.' : ten.length > 200 ? 'Tên việc tối đa 200 ký tự (đang ' + ten.length + ').' : '');
        var han = ngHan.lay(), bd = ngBd.lay();
        bao(ngHan.input, han === null ? 'Ngày không đúng. Hãy nhập dạng dd/mm/yyyy, ví dụ 31/12/2026.' : '');
        bao(ngBd.input, bd === null ? 'Ngày không đúng. Hãy nhập dạng dd/mm/yyyy.' : '');
        if (han && bd && bd > han) bao(ngBd.input, 'Ngày bắt đầu không được sau hạn.');
        var vcDs = vc ? vc.lay() : [];
        var vcLoi = vc ? MW.viecCon.kiemTra(vcDs) : '';
        if (vcLoi) { ui.toast(vcLoi, { loai: 'loi' }); if (!loi) loi = oTen; }
        if (vcDs.length && oTt.value !== 'hoan_thanh') oTd.value = String(MW.viecCon.tienDo(vcDs));   // tiến độ tự tính
        var tdv = oTd.value.trim();
        bao(oTd, /^\d+$/.test(tdv) && +tdv <= 100 ? '' : 'Tiến độ là số nguyên từ 0 đến 100.');
        var tk = oTk.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        bao(oTk, tk.length > 20 ? 'Tối đa 20 từ khóa.' : '');
        var nhac = [];
        [0, 1, 3, 7].forEach(function (n) { if (cbNhac[n].checked) nhac.push(n); });
        var khac = oNk.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        var sai = khac.some(function (x) { return !/^\d+$/.test(x) || +x > 365; });
        bao(oNk, sai ? 'Nhập các số ngày từ 0 đến 365, cách nhau dấu phẩy.' : '');
        if (!sai) khac.forEach(function (x) { if (nhac.indexOf(+x) < 0) nhac.push(+x); });
        nhac.sort(function (a, b) { return a - b; });
        // v1.1: việc lặp phải có hạn của lượt đầu và quy tắc hợp lệ
        var lapKq = dk && dk.lay && han !== null ? dk.lay(han || '') : null;
        if (lapKq && lapKq.loi) {
          if (lapKq.o === 'han') { bao(ngHan.input, 'Việc lặp cần có hạn của lượt đầu.'); }
          else if (!loi) { loi = lapKq.o; }
        }
        if (loi) { if (loi !== oTen && loi !== ngHan.input && loi !== oUt) ct.open = true; loi.focus(); return null; }
        var tuKhoa = []; tk.forEach(function (x) { if (tuKhoa.indexOf(x) < 0) tuKhoa.push(x); });
        return { ten: ten, nhomId: oNhom.value && oNhom.value !== '_moi' ? oNhom.value : null, han: han, ngayBatDau: bd, uuTien: oUt.value,
          moTa: oMoTa.value.trim(), tuKhoa: tuKhoa, trangThai: oTt.value, tienDo: +tdv, ghiChu: oGc.value.trim(), ketQua: oKq.value.trim(), nhacTruoc: nhac, viecCon: vcDs,
          _lap: lapKq && lapKq.rule ? lapKq.rule : null };
      }

      var dangLuu = false;
      function luuViec() {
        if (dangLuu) return;
        var du = thuThap();
        if (!du) return;
        // Tiến độ 100% mà trạng thái chưa Hoàn thành: hỏi, không tự chuyển
        var hoiXong = du.tienDo === 100 && du.trangThai !== 'hoan_thanh' && du.trangThai !== 'huy_bo' && (moi || t.tienDo !== 100)
          ? ui.hoi({ tieuDe: 'Đánh dấu hoàn thành?', noiDung: 'Tiến độ đã là 100%. Bạn có muốn chuyển trạng thái sang "' + MW.danhMuc.ten('trangThai', 'hoan_thanh') + '" luôn không?', nutXacNhan: 'Đánh dấu hoàn thành', nutHuy: 'Không, giữ nguyên trạng thái' })
          : Promise.resolve(false);
        hoiXong.then(function (co) {
          if (co) du.trangThai = 'hoan_thanh';
          dangLuu = true; nutLuu.disabled = true;
          // L03: chỉ gửi các trường người dùng thật sự đổi so với lúc mở form, để không ghi đè thay đổi vừa lưu ở cửa sổ khác
          var lap = du._lap; delete du._lap;
          var thay = du;
          if (!moi) { thay = {}; Object.keys(du).forEach(function (k) { if (JSON.stringify(du[k]) !== JSON.stringify(t[k])) thay[k] = du[k]; }); }
          var p;
          var themKem = att && att.daCo() ? function (s2, t2) { return att.ghiVao(s2, t2.id); } : null;     // v1.2: tệp tạm ghi cùng giao dịch tạo việc
          if (moi && lap) {
            // Việc lặp: lượt đầu + quy tắc ghi trong MỘT giao dịch
            var qt = MW.dinhKy.dungQuyTac(du, lap);
            p = taoViec(Object.assign({}, du, { ruleId: qt.id, luotDinhKy: du.han }), function (s2, t2) { return yc(s2.recurringRules.add(qt)).then(function () { return themKem ? themKem(s2, t2) : null; }); });
          } else p = moi ? taoViec(du, themKem) : suaViec(id, thay, '');
          return p.then(function (kq2) {
            ui.danhDauChuaLuu(khoa, false);
            if (moi) ui.toast('Đã thêm ' + kq2.ma + (lap ? ' và quy tắc lặp' : ''));
            else ui.toast(kq2.doi ? 'Đã lưu ' + t.ma : 'Không có gì thay đổi');
            if (opt.khiXong) opt.khiXong(); else ui.diDen('cong-viec');
          });
        }).catch(function (e) {
          ui.toast(e && e.nguoiDung ? 'Chưa lưu việc: ' + e.nguoiDung : MW.loiChu(e, 'Lưu việc'), { loai: 'loi' });
        }).then(function () { dangLuu = false; nutLuu.disabled = false; });
      }
      oTen.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); luuViec(); } });
      if (moi && !opt.nhung) setTimeout(function () { oTen.focus(); }, 50);
    }).catch(function (e) {
      MW.xoaCon(vung);
      vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa mở được việc này' }), h('p', { text: MW.loiChu(e, 'Mở việc') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  /* =====================================================================
     THÙNG RÁC (dùng chung: các nguồn khác như sự kiện, ngày đáng nhớ đăng ký thêm ở luồng sau)
     nguon: { id, ten, tai() -> Promise<[{id, ten, ma?, ngayXoa, moTa?}]>, khoiPhuc(id), xoaHan(id), canhBaoXoaHan?(id)->Promise<chuỗi> }
     ===================================================================== */
  var nguonRac = [{
    id: 'viec', ten: 'Công việc',
    tai: function () { return tai().then(function (d) { return d.rac.map(function (t) { return { id: t.id, ten: t.ten, ma: t.ma, ngayXoa: t.ngayXoa || 0, moTa: chuHan(t) }; }); }); },
    khoiPhuc: khoiPhuc, xoaHan: xoaHan,
    canhBaoXoaHan: function (id) { return Promise.all([demSuKienLienKet(id), MW.dinhKem ? MW.dinhKem.demTheoViec(id) : 0]).then(function (kq) { return (kq[1] ? 'Việc này có ' + kq[1] + ' tệp đính kèm, sẽ bị xóa theo. ' : '') + (kq[0] ? 'Có ' + kq[0] + ' sự kiện đang liên kết với việc này; sự kiện được giữ lại nhưng mất liên kết.' : ''); }); }
  }];

  function veThungRac(vung) {
    vung.appendChild(ui.tieuDe('Thùng rác', { quayLai: 'them' }));
    var goc = h('div');
    vung.appendChild(goc);
    function ve() {
      return Promise.all(nguonRac.map(function (n) { return n.tai().then(function (ds) { return { n: n, ds: ds }; }); })).then(function (kq) {
        MW.xoaCon(goc);
        var tong = 0;
        kq.forEach(function (k) {
          if (!k.ds.length) return;
          tong += k.ds.length;
          var ul = h('ul', { class: 'ds-rac' });
          k.ds.sort(function (a, b) { return b.ngayXoa - a.ngayXoa; }).forEach(function (m) {
            ul.appendChild(h('li', { class: 'dong-rac' },
              h('div', { class: 'ten-nhom' }, h('strong', { text: (m.ma ? m.ma + ' · ' : '') + m.ten }), h('span', { class: 'phu nho', text: (m.moTa ? m.moTa + ' · ' : '') + 'xóa lúc ' + MW.thoiDiemHienThi(m.ngayXoa) })),
              h('button', { type: 'button', class: 'nut', text: 'Khôi phục', 'aria-label': 'Khôi phục ' + m.ten, onclick: function () {
                k.n.khoiPhuc(m.id).then(function () { ui.toast('Đã khôi phục'); return ve(); }).catch(function (e) { ui.toast(MW.loiChu(e, 'Khôi phục'), { loai: 'loi' }); });
              } }),
              h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Xóa hẳn', 'aria-label': 'Xóa hẳn ' + m.ten, onclick: function () { xacNhanXoaHan(k.n, m, ve); } })));
          });
          goc.appendChild(h('section', { class: 'the khoi-rac' }, h('h2', { text: k.n.ten + ' (' + k.ds.length + ')' }), ul));
        });
        if (!tong) goc.appendChild(ui.trangThaiTrong('Thùng rác trống', 'Việc, sự kiện, ngày đáng nhớ bị xóa sẽ nằm ở đây để khôi phục. MY WORK không tự dọn thùng rác.'));
        else goc.insertBefore(h('p', { class: 'phu nho', text: 'MY WORK không tự dọn thùng rác. "Xóa hẳn" không thể hoàn tác.' }), goc.firstChild);
      });
    }
    return ve().catch(function (e) { MW.xoaCon(goc); goc.appendChild(h('p', { class: 'loi-dong', role: 'alert', text: MW.loiChu(e, 'Đọc thùng rác') })); });
  }
  function xacNhanXoaHan(n, m, lamMoi) {
    (n.canhBaoXoaHan ? n.canhBaoXoaHan(m.id) : Promise.resolve('')).then(function (cb) {
      return ui.hoi({ tieuDe: 'Xóa hẳn "' + m.ten + '"?', noiDung: 'Xóa vĩnh viễn, kể cả lịch sử cập nhật. Không thể hoàn tác.' + (cb ? ' ' + cb : ''), nutXacNhan: 'Xóa hẳn', nguyHiem: true });
    }).then(function (co) {
      if (!co) return;
      return n.xoaHan(m.id).then(function () { ui.toast('Đã xóa hẳn'); return lamMoi(); });
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Xóa hẳn'), { loai: 'loi' }); });
  }

  /* ---------- Xuất ra cho các tệp khác ---------- */
  MW.thungRac = { nguon: nguonRac };
  MW.timThem = [];                       // nguồn tìm kiếm thêm ở màn Công việc: { id, ten, tim(q chuẩn hóa) -> Promise<[{tieuDe, phu, href}]> }
  MW.oNgay = oNgay; MW.truongNgay = truongNgay;
  MW.viec = {
    dangMo: dangMo, laDong: laDong, laQuaHan: laQuaHan, laTamHoanQuaHan: laTamHoanQuaHan, phanKhoi: phanKhoi, soSanhHan: soSanhHan,
    chuanHoa: chuanHoa, tai: tai, taoViec: taoViec, suaViec: suaViec, datHoanThanh: datHoanThanh, moLai: moLai, doiHan: doiHan,
    xoaMem: xoaMem, khoiPhuc: khoiPhuc, xoaHan: xoaHan, lichSu: lichSu, themNhanh: themNhanh, taoNhom: taoNhom,
    dongViec: dongViec, chonNgay: chonNgay, tenNhom: tenNhom, huyHieu: huyHieu, maCV: maCV, moTaLs: moTaLs
  };

  ui.dangKy({ id: 'cong-viec', ten: 'Công việc', bieuTuong: '☑', vung: 'chinh', thuTu: 20, ve: veCongViec });
  ui.dangKy({ id: 'viec', ten: 'Việc', bieuTuong: '☑', vung: 'an', thuTu: 98, thuocVe: 'cong-viec',
    ve: function (vung, ctx) { return veForm(vung, ctx.tham[0] || 'moi', {}).then(function () { return function () { ui.danhDauChuaLuu('viec-form', false); }; }); } });
  ui.dangKy({ id: 'thung-rac', ten: 'Thùng rác', bieuTuong: '🗑', vung: 'them', thuTu: 20, moTa: 'Khôi phục hoặc xóa hẳn việc, sự kiện, ngày đáng nhớ đã xóa', ve: veThungRac });
})();
