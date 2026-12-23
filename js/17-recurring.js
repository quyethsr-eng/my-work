/* =====================================================================
   MY WORK – 17-recurring.js  (v1.1)
   Việc định kỳ: quy tắc lặp, tính lượt (hàm thuần), tạo lượt đến hạn,
   hỏi bù khi bỏ lỡ, màn "Việc định kỳ", khối "Lặp lại" dùng trong form việc.
   - Chỉ tạo lượt khi ĐẾN NGÀY của lượt (không tạo trước).
   - Tạo lượt trong MỘT giao dịch; chống trùng bằng (ruleId, luotDinhKy) kể cả việc trong Thùng rác.
   - Không đổi phiên bản CSDL: dùng kho recurringRules và các trường ruleId, luotDinhKy, hanGoc.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, yc = MW.db.yc;

  var TRAN_NGAY = 3700;      // tính lượt tối đa ~10 năm một lần (chống vòng lặp quá dài)
  var TRAN_LUOT = 4000;
  var TOI_DA_BU = 31;        // tạo bù tối đa 31 lượt gần nhất mỗi quy tắc
  var TEN_THU = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
  var NGAN_THU = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  var TEN_VITRI = { '1': 'đầu tiên', '2': 'thứ hai', '3': 'thứ ba', '4': 'thứ tư', '-1': 'cuối cùng' };
  var KIEU = [['ngay', 'Hằng ngày'], ['tuan', 'Hằng tuần'], ['thang', 'Hằng tháng'], ['nam', 'Hằng năm'], ['tuy_chinh', 'Tùy chỉnh (thứ N của tháng)']];

  /* ---------- Ngày (hàm thuần) ---------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function tach(iso) { var a = String(iso).split('-'); return { y: +a[0], m: +a[1], d: +a[2] }; }
  function ghep(y, m, d) { return y + '-' + p2(m) + '-' + p2(d); }
  function soNgayTrongThang(y, m) { return new Date(y, m, 0).getDate(); }        // m: 1–12
  function thuSo(iso) { var t = tach(iso); return new Date(t.y, t.m - 1, t.d).getDay() || 7; }   // 1 = Thứ Hai … 7 = Chủ nhật

  function macDinhMau() {
    return { ten: '', moTa: '', nhomId: null, tuKhoa: [], uuTien: 'trung_binh', nhacTruoc: [0], ghiChu: '' };
  }
  function chuanHoaRule(r) {
    var m = {
      id: '', tenMau: '', mauViec: macDinhMau(), kieu: 'tuan', khoang: 1, thu: [], ngayTrongThang: 1, viTri: 1, thuMot: 1,
      ngayBatDau: '', ngayKetThuc: '', tamDung: 0, daKetThuc: 0, lanTaoCuoi: '', ngayTao: 0, ngayCapNhat: 0
    };
    for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k) && r[k] !== undefined && r[k] !== null) m[k] = r[k];
    m.mauViec = Object.assign(macDinhMau(), m.mauViec || {});
    if (!m.tenMau) m.tenMau = m.mauViec.ten;
    m.thu = (Array.isArray(m.thu) ? m.thu : []).map(Number).filter(function (x) { return x >= 1 && x <= 7; });
    m.khoang = Math.floor(+m.khoang); if (!isFinite(m.khoang)) m.khoang = 0;
    m.tamDung = m.tamDung ? 1 : 0; m.daKetThuc = m.daKetThuc ? 1 : 0;
    return m;
  }

  /* Các ngày của lượt nằm trong [tu, den] (đã cắt theo ngayBatDau, ngayKetThuc), tăng dần */
  function tinhLuot(rule, tu, den) {
    var r = chuanHoaRule(rule), kq = [];
    if (!r.ngayBatDau || !tu || !den) return kq;
    var dau = tu > r.ngayBatDau ? tu : r.ngayBatDau;
    var cuoi = den;
    if (r.ngayKetThuc && r.ngayKetThuc < cuoi) cuoi = r.ngayKetThuc;
    if (dau > cuoi) return kq;
    if (MW.soNgayGiua(dau, cuoi) > TRAN_NGAY) dau = MW.congNgay(cuoi, -TRAN_NGAY);
    var k = Math.max(1, r.khoang), neo = r.ngayBatDau, a = tach(neo), b = tach(dau), c = tach(cuoi), d;
    var them = function (iso) { if (iso >= dau && iso <= cuoi && iso >= neo && kq.indexOf(iso) < 0) kq.push(iso); };

    if (r.kieu === 'ngay') {
      var kc = MW.soNgayGiua(neo, dau), buoc = kc <= 0 ? 0 : Math.ceil(kc / k);
      for (d = MW.congNgay(neo, buoc * k); d <= cuoi && kq.length < TRAN_LUOT; d = MW.congNgay(d, k)) them(d);
    } else if (r.kieu === 'tuan') {
      var thu = r.thu.length ? r.thu : [thuSo(neo)];
      var thuHai = MW.congNgay(neo, -(thuSo(neo) - 1));
      for (d = dau; d <= cuoi && kq.length < TRAN_LUOT; d = MW.congNgay(d, 1)) {
        var w = Math.floor(MW.soNgayGiua(thuHai, d) / 7);
        if (w >= 0 && w % k === 0 && thu.indexOf(thuSo(d)) >= 0) them(d);
      }
    } else if (r.kieu === 'thang' || r.kieu === 'tuy_chinh') {
      var m0 = a.y * 12 + a.m - 1, mDau = Math.max(m0, b.y * 12 + b.m - 1), mCuoi = c.y * 12 + c.m - 1;
      for (var mi = mDau; mi <= mCuoi && kq.length < TRAN_LUOT; mi++) {
        if ((mi - m0) % k !== 0) continue;
        var y = Math.floor(mi / 12), mo = mi % 12 + 1, sn = soNgayTrongThang(y, mo), ngay;
        if (r.kieu === 'thang') ngay = Math.min(Math.max(1, +r.ngayTrongThang || 1), sn);
        else {
          var thuM = +r.thuMot || 1, vt = +r.viTri || 1;
          if (vt > 0) { ngay = 1 + ((thuM - thuSo(ghep(y, mo, 1)) + 7) % 7) + 7 * (vt - 1); if (ngay > sn) continue; }
          else ngay = sn - ((thuSo(ghep(y, mo, sn)) - thuM + 7) % 7);
        }
        them(ghep(y, mo, ngay));
      }
    } else if (r.kieu === 'nam') {
      for (var yy = Math.max(a.y, b.y); yy <= c.y && kq.length < TRAN_LUOT; yy++) {
        if ((yy - a.y) % k !== 0) continue;
        them(ghep(yy, a.m, Math.min(a.d, soNgayTrongThang(yy, a.m))));      // 29/02 năm không nhuận -> 28/02
      }
    }
    kq.sort();
    return kq;
  }

  function moTa(rule) {
    var r = chuanHoaRule(rule), k = Math.max(1, r.khoang), s;
    var moi = function (don) { return k === 1 ? 'Mỗi ' + don : 'Mỗi ' + k + ' ' + don; };
    if (r.kieu === 'ngay') s = k === 1 ? 'Hằng ngày' : 'Mỗi ' + k + ' ngày';
    else if (r.kieu === 'tuan') {
      var thu = r.thu.slice().sort(function (x, y) { return x - y; });
      s = moi('tuần') + ' vào ' + (thu.length === 7 ? 'mọi ngày' : thu.map(function (x) { return TEN_THU[x]; }).join(', '));
    } else if (r.kieu === 'thang') s = moi('tháng') + ', ngày ' + r.ngayTrongThang;
    else if (r.kieu === 'nam') { var a = tach(r.ngayBatDau || '2000-01-01'); s = moi('năm') + ' vào ngày ' + p2(a.d) + '/' + p2(a.m); }
    else s = TEN_THU[r.thuMot] + ' ' + (TEN_VITRI[String(r.viTri)] || '') + ' của ' + (k === 1 ? 'mỗi tháng' : 'mỗi ' + k + ' tháng');
    if (r.ngayKetThuc) s += ' (đến ' + MW.ngayHienThi(r.ngayKetThuc) + ')';
    return s;
  }

  // Lượt kế = lượt đầu tiên sau ngày mốc (mặc định: sau lượt đã xử lý cuối cùng, và không trước hôm nay)
  function luotKe(rule, hn) {
    var r = chuanHoaRule(rule);
    if (r.daKetThuc) return '';
    var moc = r.lanTaoCuoi || MW.congNgay(r.ngayBatDau || hn, -1);
    if (hn && MW.congNgay(hn, -1) > moc) moc = MW.congNgay(hn, -1);
    var ds = tinhLuot(r, MW.congNgay(moc, 1), MW.congNgay(moc, 800));
    return ds[0] || '';
  }
  function trangThaiRule(r, hn) {
    if (r.daKetThuc || (r.ngayKetThuc && r.ngayKetThuc < hn)) return 'ket_thuc';
    return r.tamDung ? 'tam_dung' : 'chay';
  }

  function kiemTraRule(rule) {
    var r = chuanHoaRule(rule);
    if (!MW.laNgayISO(r.ngayBatDau)) return { loi: 'Việc lặp cần có hạn của lượt đầu.', o: 'han' };
    if (!(r.khoang >= 1 && r.khoang <= 99)) return { loi: 'Số lần lặp phải là số nguyên từ 1 đến 99.', o: 'khoang' };
    if (r.kieu === 'tuan' && !r.thu.length) return { loi: 'Hãy chọn ít nhất một ngày trong tuần.', o: 'thu' };
    if (r.kieu === 'thang' && !(r.ngayTrongThang >= 1 && r.ngayTrongThang <= 31)) return { loi: 'Ngày trong tháng phải từ 1 đến 31.', o: 'ngayThang' };
    if (r.ngayKetThuc && !MW.laNgayISO(r.ngayKetThuc)) return { loi: 'Ngày kết thúc không đúng.', o: 'ketThuc' };
    if (r.ngayKetThuc && r.ngayKetThuc < r.ngayBatDau) return { loi: 'Ngày kết thúc không được trước ngày của lượt đầu.', o: 'ketThuc' };
    return null;
  }

  /* =====================================================================
     TẠO LƯỢT ĐẾN HẠN
     ===================================================================== */
  var dangChay = null, deSau = {}, dangHoi = false;

  function taoLuot(ruleId, dsNgay, xuLyDen) {
    return MW.db.giaoDich(['tasks', 'taskHistory', 'settings', 'recurringRules', 'taskGroups'], 'readwrite', function (s) {
      return yc(s.recurringRules.get(ruleId)).then(function (raw) {
        if (!raw) return { n: 0 };
        var r = chuanHoaRule(raw);
        if (r.tamDung || r.daKetThuc) return { n: 0 };
        var mocCu = r.lanTaoCuoi || '';
        var ngay = dsNgay.filter(function (d) { return d > mocCu; });          // tab khác đã xử lý thì thôi
        return Promise.all([yc(s.tasks.index('ruleId').getAll(ruleId)),
          r.mauViec.nhomId ? yc(s.taskGroups.get(r.mauViec.nhomId)) : Promise.resolve(null)]).then(function (kq) {
          var co = {};
          kq[0].forEach(function (t) { if (t.luotDinhKy) co[t.luotDinhKy] = 1; });   // gồm cả việc trong Thùng rác
          ngay = ngay.filter(function (d) { return !co[d]; });
          var nhomId = kq[1] ? r.mauViec.nhomId : null;
          var n = 0, p = Promise.resolve();
          ngay.forEach(function (d, i) {
            p = p.then(function () {
              return MW.db.tangBoDem(s.settings, 'task').then(function (so) {
                var luc = Date.now() + i, m = r.mauViec;
                var t = MW.viec.chuanHoa({
                  id: MW.taoId(), ma: MW.viec.maCV(so), ten: m.ten, moTa: m.moTa || '', nhomId: nhomId, tuKhoa: (m.tuKhoa || []).slice(),
                  uuTien: m.uuTien || 'trung_binh', ghiChu: m.ghiChu || '', nhacTruoc: (m.nhacTruoc || [0]).slice(),
                  han: d, hanGoc: d, ruleId: r.id, luotDinhKy: d, ngayTao: luc, ngayCapNhat: luc
                });
                return yc(s.tasks.add(t)).then(function () {
                  return yc(s.taskHistory.add({ id: MW.taoId(), taskId: t.id, luc: luc, loai: 'tao', truong: '', cu: null, moi: null,
                    ghiChu: 'Tạo tự động từ quy tắc lặp "' + r.tenMau + '"' }));
                }).then(function () { n++; });
              });
            });
          });
          return p.then(function () {
            if (xuLyDen > mocCu) { raw.lanTaoCuoi = xuLyDen; raw.ngayCapNhat = Date.now(); return yc(s.recurringRules.put(raw)); }
          }).then(function () { return { n: n }; });
        });
      });
    });
  }

  function sauKhiTao(n) {
    if (n > 0) {
      ui.toast('Đã tạo ' + n + ' việc định kỳ', { ms: 5000 });
      MW.bus.emit('lamMoiDuLieu');
    }
  }

  function coTheHoi() {
    if (dangHoi || ui.coFormChuaLuu()) return false;
    var lop = document.getElementById('lop');
    if (lop && lop.children.length) return false;
    var a = document.activeElement;
    return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  function chay() {
    if (dangChay) return dangChay;
    dangChay = Promise.resolve().then(chayTrong).then(function (n) { dangChay = null; return n; }, function (e) {
      dangChay = null;
      console.error('[MY WORK] việc định kỳ', e);
      return 0;
    });
    return dangChay;
  }

  function chayTrong() {
    var hn = MW.homNayISO();
    return MW.db.layTatCa('recurringRules').then(function (ds) {
      var chiHomNay = [], coBoLo = [];
      ds.map(chuanHoaRule).forEach(function (r) {
        if (r.tamDung || r.daKetThuc || !r.ngayBatDau) return;
        var tu = MW.congNgay(r.lanTaoCuoi || MW.congNgay(r.ngayBatDau, -1), 1);
        if (tu > hn) return;
        var luot = tinhLuot(r, tu, hn);
        if (!luot.length) return;
        var x = { r: r, homNay: luot.indexOf(hn) >= 0, truoc: luot.filter(function (d) { return d < hn; }) };
        if (!x.truoc.length) chiHomNay.push(x);
        else if (deSau[r.id] !== hn) coBoLo.push(x);
      });
      var tong = 0, p = Promise.resolve();
      chiHomNay.forEach(function (x) {
        p = p.then(function () { return taoLuot(x.r.id, [hn], hn); }).then(function (kq) { tong += kq.n; });
      });
      return p.then(function () {
        sauKhiTao(tong);
        if (coBoLo.length && coTheHoi()) { dangHoi = true; hoiBu(coBoLo, hn).then(function () { dangHoi = false; }, function (e) { dangHoi = false; console.error(e); }); }
        return tong;
      });
    });
  }

  function chuoiKhoang(x) {
    var a = x.truoc[0], b = x.truoc[x.truoc.length - 1];
    return a === b ? MW.ngayHienThi(a) : MW.ngayHienThi(a) + ' → ' + MW.ngayHienThi(b);
  }
  function nhanBu(x) { return 'Tạo bù ' + Math.min(x.truoc.length, TOI_DA_BU) + ' việc'; }

  // Trả Promise<{ruleId: 'bu'|'bo'|'sau'}>
  function hopBu(ds) {
    var luu = {};
    ds.forEach(function (x) { luu[x.r.id] = 'sau'; });
    if (ds.length === 1) {
      var x = ds[0];
      var nd = h('div', null,
        h('p', null, h('strong', { text: '"' + x.r.tenMau + '"' }), ': lỡ ' + x.truoc.length + ' lượt (' + chuoiKhoang(x) + ').'),
        x.truoc.length > TOI_DA_BU ? h('p', { class: 'phu nho', text: 'Tạo bù chỉ lấy ' + TOI_DA_BU + ' lượt gần nhất.' }) : null,
        x.homNay ? h('p', { class: 'phu nho', text: 'Lượt của hôm nay sẽ được tạo cùng lúc, không hỏi riêng.' }) : null);
      return ui.hop({ tieuDe: 'Việc định kỳ bị lỡ', noiDung: nd, macDinh: 'bu', nut: [
        { ma: 'bu', ten: nhanBu(x), loai: 'chinh' }, { ma: 'bo', ten: 'Bỏ qua, chỉ tạo từ hôm nay' }, { ma: 'sau', ten: 'Để sau' }] })
        .then(function (ma) { luu[x.r.id] = ma === 'bu' || ma === 'bo' ? ma : 'sau'; return luu; });
    }
    var dong = h('div', null, h('p', { text: 'Có ' + ds.length + ' việc định kỳ bị lỡ khi bạn không mở ứng dụng. Chọn cách xử lý cho từng việc.' }));
    ds.forEach(function (x, i) {
      var id = 'dk-bu-' + i;
      var sel = h('select', { class: 'o-nhap', id: id },
        h('option', { value: 'bu', text: nhanBu(x) }), h('option', { value: 'bo', text: 'Bỏ qua, chỉ tạo từ hôm nay' }), h('option', { value: 'sau', text: 'Để sau', selected: true }));
      sel.addEventListener('change', function () { luu[x.r.id] = sel.value; });
      dong.appendChild(h('div', { class: 'truong' },
        h('label', { for: id, text: x.r.tenMau + ': lỡ ' + x.truoc.length + ' lượt (' + chuoiKhoang(x) + ')' }), sel));
    });
    return ui.hop({ tieuDe: 'Việc định kỳ bị lỡ', noiDung: dong, macDinh: 'ap',
      nut: [{ ma: 'ap', ten: 'Áp dụng', loai: 'chinh' }, { ma: 'huy', ten: 'Để sau tất cả' }] })
      .then(function (ma) { if (ma !== 'ap') { Object.keys(luu).forEach(function (k) { luu[k] = 'sau'; }); } return luu; });
  }

  function hoiBu(ds, hn) {
    return hopBu(ds).then(function (qd) {
      var tong = 0, p = Promise.resolve();
      ds.forEach(function (x) {
        var q = qd[x.r.id] || 'sau';
        if (q === 'sau') { deSau[x.r.id] = hn; return; }
        var ngay = (q === 'bu' ? x.truoc.slice(-TOI_DA_BU) : []).concat(x.homNay ? [hn] : []);
        p = p.then(function () { return taoLuot(x.r.id, ngay, hn); }).then(function (kq) { tong += kq.n; });
      });
      return p.then(function () {
        sauKhiTao(tong);
        if (tong && MW.nhac) MW.nhac.kiemTra();
      });
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Tạo việc định kỳ'), { loai: 'loi' }); });
  }

  /* =====================================================================
     KHỐI "LẶP LẠI" (dùng trong form việc mới và màn sửa quy tắc)
     opt: { tien: 'tiền tố id', rule: quy tắc có sẵn hoặc null, choPhepKhong: bool,
            layNeo(): iso | '' | null, mocTruoc(): iso (tùy chọn, lượt kế tính sau mốc này) }
     ===================================================================== */
  function khoiLap(opt) {
    var r0 = opt.rule ? chuanHoaRule(opt.rule) : null, tien = opt.tien;
    var neo0 = opt.layNeo() || (r0 && r0.ngayBatDau) || '';
    var sel = h('select', { class: 'o-nhap', id: tien + '-kieu' });
    if (opt.choPhepKhong) sel.appendChild(h('option', { value: '', text: 'Không lặp' }));
    KIEU.forEach(function (k) { sel.appendChild(h('option', { value: k[0], text: k[1], selected: !!r0 && r0.kieu === k[0] })); });
    var oKhoang = h('input', { type: 'number', class: 'o-nhap o-so', id: tien + '-khoang', min: '1', max: '99', step: '1', inputmode: 'numeric', value: String(r0 ? r0.khoang : 1) });
    var thuChon = r0 ? r0.thu.slice() : (neo0 ? [thuSo(neo0)] : [1]);
    var cbThu = {}, fsThu = h('fieldset', { class: 'nhom-chon dk-thu' }, h('legend', { text: 'Vào các ngày' }));
    for (var i = 1; i <= 7; i++) (function (n) {
      cbThu[n] = h('input', { type: 'checkbox', checked: thuChon.indexOf(n) >= 0 });
      fsThu.appendChild(h('label', { class: 'dong-bat dk-thu-o' }, cbThu[n], h('span', { text: NGAN_THU[n], title: TEN_THU[n], 'aria-label': TEN_THU[n] })));
    })(i);
    var loiThu = h('div', { class: 'loi-dong', role: 'alert' });
    fsThu.appendChild(loiThu);
    var oNgayThang = h('input', { type: 'number', class: 'o-nhap o-so', id: tien + '-ngay-thang', min: '1', max: '31', step: '1', inputmode: 'numeric',
      value: String(r0 ? r0.ngayTrongThang : (neo0 ? tach(neo0).d : 1)) });
    var khoiNgayThang = ui.truong('Ngày trong tháng (31 hoặc ngày không có thì lấy ngày cuối tháng)', oNgayThang);
    var selVt = h('select', { class: 'o-nhap', id: tien + '-vitri', 'aria-label': 'Vị trí trong tháng' });
    ['1', '2', '3', '4', '-1'].forEach(function (v) { selVt.appendChild(h('option', { value: v, text: TEN_VITRI[v].charAt(0).toUpperCase() + TEN_VITRI[v].slice(1), selected: String(r0 ? r0.viTri : 1) === v })); });
    var selThuMot = h('select', { class: 'o-nhap', id: tien + '-thumot', 'aria-label': 'Thứ trong tuần' });
    for (var j = 1; j <= 7; j++) selThuMot.appendChild(h('option', { value: String(j), text: TEN_THU[j], selected: (r0 ? r0.thuMot : (neo0 ? thuSo(neo0) : 1)) === j }));
    var khoiTuyChinh = h('div', { class: 'hang-hai' }, ui.truong('Thứ', selThuMot), ui.truong('Vị trí', selVt));
    var kt = MW.oNgay(tien + '-kt', r0 ? r0.ngayKetThuc : '');
    var khoiKetThuc = MW.truongNgay('Kết thúc vào ngày (để trống = không kết thúc)', kt);
    var xemTruoc = h('p', { class: 'dk-xem-truoc dam', 'aria-live': 'polite' });
    var khoiChiTiet = h('div', { class: 'dk-chi-tiet' });
    var khoiKhoang = ui.truong('Lặp mỗi', oKhoang);
    var nhanKhoang = khoiKhoang.querySelector('label');
    khoiChiTiet.appendChild(khoiKhoang);
    khoiChiTiet.appendChild(fsThu); khoiChiTiet.appendChild(khoiNgayThang); khoiChiTiet.appendChild(khoiTuyChinh);
    khoiChiTiet.appendChild(khoiKetThuc);
    var goc = h('div', { class: 'dk-khoi' }, ui.truong('Lặp lại', sel), khoiChiTiet, xemTruoc);

    function layThu() { var a = []; for (var n = 1; n <= 7; n++) if (cbThu[n].checked) a.push(n); return a; }
    var DON_VI = { ngay: 'ngày', tuan: 'tuần', thang: 'tháng', nam: 'năm', tuy_chinh: 'tháng' };
    function dungRule(neo) {
      var kieu = sel.value, k = oKhoang.value.trim();
      var kk = /^\d+$/.test(k) ? +k : 0;
      var ngTh = oNgayThang.value.trim();
      var ke = kt.lay();
      return { kieu: kieu, khoang: kk, thu: layThu(), ngayTrongThang: /^\d+$/.test(ngTh) ? +ngTh : 0, viTri: +selVt.value, thuMot: +selThuMot.value,
        ngayBatDau: neo || '', ngayKetThuc: ke === null ? '' : ke };
    }
    function hienDung() {
      var kieu = sel.value;
      khoiChiTiet.hidden = !kieu; xemTruoc.hidden = !kieu;
      nhanKhoang.textContent = 'Lặp mỗi (số ' + (DON_VI[kieu] || '') + ' giữa hai lượt)';
      fsThu.hidden = kieu !== 'tuan';
      khoiNgayThang.hidden = kieu !== 'thang';
      khoiTuyChinh.hidden = kieu !== 'tuy_chinh';
    }
    // Mặc định theo Hạn: khi Hạn đổi mà người dùng chưa tự chỉnh thì cập nhật thứ / ngày trong tháng
    var cham = { thu: false, ngay: false, thuMot: false }, neoDung = neo0;
    var danhDau = function (k) { return function () { cham[k] = true; }; };
    for (var n2 = 1; n2 <= 7; n2++) cbThu[n2].addEventListener('change', danhDau('thu'));
    oNgayThang.addEventListener('input', danhDau('ngay')); selThuMot.addEventListener('change', danhDau('thuMot'));
    function theoHan() {
      var neo = opt.layNeo();
      if (r0 || !neo || neo === neoDung) return;
      neoDung = neo;
      if (!cham.ngay) oNgayThang.value = String(tach(neo).d);
      if (!cham.thu) for (var q = 1; q <= 7; q++) cbThu[q].checked = q === thuSo(neo);
      if (!cham.thuMot) selThuMot.value = String(thuSo(neo));
    }
    function capNhat() {
      theoHan();
      hienDung();
      if (!sel.value) { xemTruoc.textContent = ''; return; }
      var neo = opt.layNeo();
      if (!neo) { xemTruoc.textContent = 'Hãy nhập Hạn của lượt đầu để xem lượt kế.'; return; }
      var r = dungRule(neo);
      if (kiemTraRule(r)) { xemTruoc.textContent = 'Chọn đủ thông tin để xem lượt kế.'; return; }
      var moc = opt.mocTruoc ? opt.mocTruoc() : neo;
      var ds = tinhLuot(r, MW.congNgay(moc, 1), MW.congNgay(moc, 800));
      xemTruoc.textContent = moTa(r) + '. ' + (ds.length ? 'Lượt kế: ' + MW.ngayHienThi(ds[0]) : 'Không còn lượt kế.');
    }
    goc.addEventListener('input', capNhat); goc.addEventListener('change', capNhat);
    capNhat();

    // Trả null nếu "Không lặp"; { loi, o } nếu sai; { rule } nếu đúng
    function lay(neo) {
      if (!sel.value) return null;
      ['khoang', 'ngay-thang'].forEach(function (x) { var el = document.getElementById(tien + '-' + x); if (el) ui.datLoi(el, ''); });
      ui.datLoi(kt.input, ''); loiThu.textContent = '';
      var ke = kt.lay();
      if (ke === null) { ui.datLoi(kt.input, 'Ngày không đúng (dd/mm/yyyy).'); return { loi: 'Ngày kết thúc không đúng.', o: kt.input }; }
      var r = dungRule(neo), e = kiemTraRule(r);
      if (e) {
        var el = e.o === 'khoang' ? oKhoang : e.o === 'ngayThang' ? oNgayThang : e.o === 'ketThuc' ? kt.input : e.o === 'thu' ? cbThu[1] : 'han';
        if (e.o === 'khoang') ui.datLoi(oKhoang, e.loi);
        else if (e.o === 'ngayThang') ui.datLoi(oNgayThang, e.loi);
        else if (e.o === 'ketThuc') ui.datLoi(kt.input, e.loi);
        else if (e.o === 'thu') loiThu.textContent = e.loi;
        return { loi: e.loi, o: el };
      }
      return { rule: r };
    }
    return { node: goc, lay: lay, capNhat: capNhat, kieu: function () { return sel.value; } };
  }

  /* ---------- Khối trong form việc ---------- */
  // Việc mới: trả khối chọn lặp. Việc đã có: khối "Thuộc quy tắc lặp" (đọc quy tắc rồi hiện)
  function khoiTrongForm(o) {
    if (o.moi) {
      return khoiLap({ tien: o.tien || 'dk', rule: null, choPhepKhong: true, layNeo: o.layNeo });
    }
    if (!o.viec || !o.viec.ruleId) return null;
    var node = h('div', { class: 'dk-thuoc the-nhe' }, h('span', { class: 'phu nho', text: 'Đang đọc quy tắc lặp…' }));
    MW.db.lay('recurringRules', o.viec.ruleId).then(function (raw) {
      MW.xoaCon(node);
      if (!raw) { node.appendChild(h('p', { class: 'phu', text: '↻ Việc này được tạo từ một quy tắc lặp đã bị xóa.' })); return; }
      var r = chuanHoaRule(raw);
      node.appendChild(h('p', null, h('span', { class: 'huy-hieu hh-ok', text: '↻ Việc định kỳ' }), ' ', 'Thuộc quy tắc: ' + moTa(r) + (o.viec.luotDinhKy ? ' · lượt ngày ' + MW.ngayHienThi(o.viec.luotDinhKy) : '')));
      node.appendChild(h('a', { class: 'nut nut-nho', href: '#/dinh-ky/' + encodeURIComponent(r.id), text: 'Xem quy tắc' }));
    }).catch(function (e) { MW.xoaCon(node); node.appendChild(h('p', { class: 'phu', text: MW.loiChu(e, 'Đọc quy tắc lặp') })); });
    return node;
  }

  // Dùng khi lưu việc mới: dựng bản ghi quy tắc từ dữ liệu form và phần lặp đã kiểm
  function dungQuyTac(du, rule) {
    var luc = Date.now();
    return Object.assign({}, rule, {
      id: MW.taoId(), tenMau: du.ten,
      mauViec: { ten: du.ten, moTa: du.moTa || '', nhomId: du.nhomId || null, tuKhoa: (du.tuKhoa || []).slice(), uuTien: du.uuTien || 'trung_binh',
        nhacTruoc: (du.nhacTruoc || [0]).slice(), ghiChu: du.ghiChu || '' },
      tamDung: 0, daKetThuc: 0, lanTaoCuoi: rule.ngayBatDau, ngayTao: luc, ngayCapNhat: luc
    });
  }

  /* =====================================================================
     QUẢN LÝ QUY TẮC (ghi)
     ===================================================================== */
  function doiRule(id, fn) {
    return MW.db.giaoDich('recurringRules', 'readwrite', function (s) {
      return yc(s.recurringRules.get(id)).then(function (raw) {
        if (!raw) throw new Error('Không tìm thấy quy tắc');
        var r = fn(chuanHoaRule(raw), raw);
        if (!r) return null;
        r.ngayCapNhat = Date.now();
        return yc(s.recurringRules.put(r)).then(function () { return r; });
      });
    });
  }
  function datTamDung(id, dung) {
    return doiRule(id, function (r) {
      r.tamDung = dung ? 1 : 0;
      // Tiếp tục: các lượt rơi vào thời gian dừng bị bỏ qua (không hỏi bù)
      var homQua = MW.congNgay(MW.homNayISO(), -1);
      if (!dung && (!r.lanTaoCuoi || r.lanTaoCuoi < homQua)) r.lanTaoCuoi = homQua;
      return r;
    });
  }
  function ketThuc(id) { return doiRule(id, function (r) { r.daKetThuc = 1; return r; }); }
  function xoaQuyTac(id) { return MW.db.xoa('recurringRules', id); }

  /* =====================================================================
     MÀN HÌNH "VIỆC ĐỊNH KỲ"
     ===================================================================== */
  var NHAN_TT = { chay: ['hh-ok', '▶ ĐANG CHẠY'], tam_dung: ['hh-canh-bao', '⏸ TẠM DỪNG'], ket_thuc: ['hh-xam', '■ ĐÃ KẾT THÚC'] };

  function veDinhKy(vung, ctx) {
    if (ctx.tham[0]) return veSua(vung, ctx.tham[0]);
    var nutThem = h('a', { class: 'nut nut-chinh', href: '#/viec/moi', text: '+ Tạo việc lặp' });
    vung.appendChild(ui.tieuDe('Việc định kỳ', { quayLai: 'them', nut: [nutThem] }));
    vung.appendChild(h('p', { class: 'phu nho', text: 'Việc mới chỉ được tạo khi đến ngày của lượt (mở ứng dụng vào hoặc sau ngày đó). Muốn tạo việc lặp: vào Công việc → Thêm việc → Chi tiết → Lặp lại.' }));
    var goc = h('div', { class: 'dk-ds' });
    vung.appendChild(goc);

    function ve() {
      return Promise.all([MW.db.layTatCa('recurringRules'), MW.db.layTatCa('tasks')]).then(function (kq) {
        MW.xoaCon(goc);
        var hn = MW.homNayISO(), dem = {};
        kq[1].forEach(function (t) { if (t.ruleId) dem[t.ruleId] = (dem[t.ruleId] || 0) + 1; });
        var ds = kq[0].map(chuanHoaRule);
        if (!ds.length) {
          goc.appendChild(ui.trangThaiTrong('Chưa có việc định kỳ', 'Tạo bằng mục Lặp lại trong form việc.', h('a', { class: 'nut nut-chinh', href: '#/viec/moi', text: 'Tạo việc lặp' })));
          return;
        }
        var thuTuTT = { chay: 0, tam_dung: 1, ket_thuc: 2 };
        ds.sort(function (a, b) { return thuTuTT[trangThaiRule(a, hn)] - thuTuTT[trangThaiRule(b, hn)] || String(a.tenMau).localeCompare(String(b.tenMau), 'vi'); });
        var ul = h('ul', { class: 'dk-danh-sach' });
        ds.forEach(function (r) {
          var tt = trangThaiRule(r, hn), ke = tt === 'ket_thuc' ? '' : luotKe(r, hn);
          var nut = h('div', { class: 'hang-nut' });
          if (tt === 'chay') nut.appendChild(h('button', { type: 'button', class: 'nut', text: 'Tạm dừng', onclick: function () { thucHien(datTamDung(r.id, true), 'Đã tạm dừng "' + r.tenMau + '"'); } }));
          if (tt === 'tam_dung') nut.appendChild(h('button', { type: 'button', class: 'nut nut-chinh', text: 'Tiếp tục', onclick: function () { thucHien(datTamDung(r.id, false), 'Đã tiếp tục "' + r.tenMau + '"'); } }));
          if (tt !== 'ket_thuc') nut.appendChild(h('a', { class: 'nut', href: '#/dinh-ky/' + encodeURIComponent(r.id), text: 'Sửa' }));
          nut.appendChild(h('button', { type: 'button', class: 'nut', text: '⋯', 'aria-label': 'Thêm lựa chọn cho ' + r.tenMau, onclick: function () { khac(r, tt); } }));
          ul.appendChild(h('li', { class: 'the dk-the' },
            h('div', { class: 'dk-tren' }, h('strong', { class: 'dk-ten', text: r.tenMau }), h('span', { class: 'huy-hieu ' + NHAN_TT[tt][0], text: NHAN_TT[tt][1] })),
            h('p', { class: 'phu', text: moTa(r) }),
            h('p', { class: 'phu nho', text: (ke ? 'Lượt kế: ' + MW.ngayHienThi(ke) : tt === 'ket_thuc' ? 'Đã ngừng tạo việc mới' : 'Không còn lượt kế') + ' · đã tạo ' + (dem[r.id] || 0) + ' việc' }),
            nut));
        });
        goc.appendChild(ul);
      }).catch(function (e) {
        MW.xoaCon(goc);
        goc.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa đọc được việc định kỳ' }), h('p', { text: MW.loiChu(e, 'Đọc việc định kỳ') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
      });
    }
    function thucHien(p, thongBao) {
      p.then(function () { ui.toast(thongBao); MW.bus.emit('lamMoiDuLieu'); return chay(); }).then(ve)
        .catch(function (e) { ui.toast(MW.loiChu(e, 'Cập nhật quy tắc'), { loai: 'loi' }); });
    }
    function khac(r, tt) {
      var nut = [];
      if (tt !== 'ket_thuc') nut.push({ ma: 'ketthuc', ten: 'Kết thúc quy tắc' });
      nut.push({ ma: 'xoa', ten: 'Xóa quy tắc', loai: 'nguy' }, { ma: 'dong', ten: 'Đóng' });
      ui.hop({ tieuDe: '"' + r.tenMau + '"', noiDung: 'Kết thúc: ngừng tạo việc mới, vẫn xem được quy tắc. Xóa quy tắc: xóa hẳn quy tắc, các việc đã tạo vẫn còn nguyên.', nut: nut, macDinh: 'dong' }).then(function (ma) {
        if (ma === 'ketthuc') {
          return ui.hoi({ tieuDe: 'Kết thúc "' + r.tenMau + '"?', noiDung: 'Sẽ không tạo thêm việc nào từ quy tắc này. Việc đã tạo giữ nguyên.', nutXacNhan: 'Kết thúc' })
            .then(function (co) { if (co) thucHien(ketThuc(r.id), 'Đã kết thúc "' + r.tenMau + '"'); });
        }
        if (ma === 'xoa') {
          return ui.hoi({ tieuDe: 'Xóa quy tắc "' + r.tenMau + '"?', noiDung: 'Quy tắc bị xóa hẳn, không hoàn tác được. Các việc đã tạo từ quy tắc này KHÔNG bị xóa.', nutXacNhan: 'Xóa quy tắc', nguyHiem: true })
            .then(function (co) { if (co) thucHien(xoaQuyTac(r.id), 'Đã xóa quy tắc'); });
        }
      });
    }
    var lam = function () { ve(); };
    MW.bus.on('lamMoiDuLieu', lam);
    return ve().then(function () { return function () { MW.bus.off('lamMoiDuLieu', lam); }; });
  }

  // Màn sửa quy tắc: chỉ áp dụng cho lượt sau; việc đã tạo giữ nguyên
  function veSua(vung, id) {
    return Promise.all([MW.db.lay('recurringRules', id), MW.db.layTatCa('taskGroups')]).then(function (kq) {
      if (!kq[0]) {
        vung.appendChild(ui.tieuDe('Không tìm thấy quy tắc', { quayLai: 'dinh-ky' }));
        vung.appendChild(ui.trangThaiTrong('Quy tắc này không còn', 'Có thể đã bị xóa ở cửa sổ khác.', h('a', { class: 'nut', href: '#/dinh-ky', text: 'Về danh sách' })));
        return;
      }
      var r = chuanHoaRule(kq[0]), hn = MW.homNayISO(), nhom = kq[1].sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0); });
      var khoa = 'dk-form';
      if (trangThaiRule(r, hn) === 'ket_thuc') {
        vung.appendChild(ui.tieuDe(r.tenMau, { quayLai: 'dinh-ky' }));
        vung.appendChild(h('div', { class: 'the' }, h('p', { text: moTa(r) }), h('p', { class: 'phu', text: 'Quy tắc đã kết thúc nên không sửa được. Muốn lặp tiếp, hãy tạo việc lặp mới.' })));
        return;
      }
      var oTen = h('input', { type: 'text', class: 'o-nhap', id: 'dk-ten', autocomplete: 'off', value: r.mauViec.ten });
      var oNhom = h('select', { class: 'o-nhap', id: 'dk-nhom' }, h('option', { value: '', text: 'Chưa phân nhóm' }));
      nhom.forEach(function (g) { oNhom.appendChild(h('option', { value: g.id, text: g.ten, selected: g.id === r.mauViec.nhomId })); });
      var oUt = h('select', { class: 'o-nhap', id: 'dk-ut' });
      MW.danhMuc.uuTien().forEach(function (x) { oUt.appendChild(h('option', { value: x.ma, text: x.ten, selected: x.ma === r.mauViec.uuTien })); });
      var oMoTa = h('textarea', { class: 'o-nhap', id: 'dk-mota', rows: '2' }); oMoTa.value = r.mauViec.moTa || '';
      var oGc = h('textarea', { class: 'o-nhap', id: 'dk-gc', rows: '2' }); oGc.value = r.mauViec.ghiChu || '';
      var lap = khoiLap({ tien: 'dk-s', rule: r, choPhepKhong: false, layNeo: function () { return r.ngayBatDau; },
        mocTruoc: function () { var m = r.lanTaoCuoi || r.ngayBatDau; var q = MW.congNgay(hn, -1); return q > m ? q : m; } });
      var nutLuu = h('button', { type: 'button', class: 'nut nut-chinh', text: 'Lưu', onclick: luu });
      vung.appendChild(ui.tieuDe('Sửa việc định kỳ', { quayLai: 'dinh-ky', nut: [nutLuu] }));
      var form = h('form', { class: 'the form-viec', novalidate: 'novalidate' },
        h('p', { class: 'canh-bao', text: 'Thay đổi chỉ áp dụng cho các lượt tạo SAU này. Việc đã tạo giữ nguyên.' }),
        ui.truong('Tên việc (cũng là tên quy tắc)', oTen, { batBuoc: true }),
        h('div', { class: 'hang-hai' }, ui.truong('Nhóm', oNhom), ui.truong('Ưu tiên', oUt)),
        ui.truong('Mô tả', oMoTa), ui.truong('Ghi chú', oGc),
        h('p', { class: 'phu nho', text: 'Lượt đầu tiên: ' + MW.ngayHienThi(r.ngayBatDau) + ' (không đổi)' }),
        lap.node);
      form.addEventListener('submit', function (e) { e.preventDefault(); luu(); });
      form.addEventListener('input', function () { ui.danhDauChuaLuu(khoa, true); });
      form.addEventListener('change', function () { ui.danhDauChuaLuu(khoa, true); });
      vung.appendChild(form);
      var dangLuu = false;
      function luu() {
        if (dangLuu) return;
        var ten = oTen.value.trim();
        ui.datLoi(oTen, !ten ? 'Hãy nhập tên việc.' : ten.length > 200 ? 'Tên việc tối đa 200 ký tự.' : '');
        var kq2 = lap.lay(r.ngayBatDau);
        if (!ten || ten.length > 200) { oTen.focus(); return; }
        if (kq2 && kq2.loi) { if (kq2.o && kq2.o.focus) kq2.o.focus(); return; }
        dangLuu = true; nutLuu.disabled = true;
        doiRule(id, function (cu) {
          cu.mauViec = Object.assign({}, cu.mauViec, { ten: ten, nhomId: oNhom.value || null, uuTien: oUt.value, moTa: oMoTa.value.trim(), ghiChu: oGc.value.trim() });
          cu.tenMau = ten;
          ['kieu', 'khoang', 'thu', 'ngayTrongThang', 'viTri', 'thuMot', 'ngayKetThuc'].forEach(function (k) { cu[k] = kq2.rule[k]; });
          return cu;
        }).then(function () {
          ui.danhDauChuaLuu(khoa, false);
          ui.toast('Đã lưu quy tắc. Chỉ áp dụng cho các lượt sau.');
          ui.diDen('dinh-ky');
        }).catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu quy tắc'), { loai: 'loi' }); })
          .then(function () { dangLuu = false; nutLuu.disabled = false; });
      }
      return function () { ui.danhDauChuaLuu(khoa, false); };
    }).catch(function (e) {
      MW.xoaCon(vung);
      vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa mở được quy tắc' }), h('p', { text: MW.loiChu(e, 'Mở quy tắc') }), h('p', { class: 'phu', text: 'Dữ liệu không bị thay đổi.' })));
    });
  }

  MW.dinhKy = {
    tinhLuot: tinhLuot, moTa: moTa, luotKe: luotKe, kiemTraRule: kiemTraRule, chuanHoaRule: chuanHoaRule, trangThai: trangThaiRule,
    chay: chay, taoLuot: taoLuot, khoiTrongForm: khoiTrongForm, dungQuyTac: dungQuyTac,
    datTamDung: datTamDung, ketThuc: ketThuc, xoaQuyTac: xoaQuyTac
  };

  ui.dangKy({ id: 'dinh-ky', ten: 'Việc định kỳ', bieuTuong: '↻', vung: 'them', thuTu: 15, moTa: 'Việc lặp lại: tạm dừng, sửa, kết thúc', ve: veDinhKy });
})();
