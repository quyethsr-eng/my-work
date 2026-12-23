/* =====================================================================
   MY WORK – 15-backup.js
   Sao lưu – phục hồi bằng tệp JSON (YC-20261222-01 mục 4.6).
   - Xuất: gom 10 kho -> mywork_saoluu_yyyymmdd_hhmm.json (iPhone: bảng chia sẻ; Windows: tải xuống).
   - Nhập: kiểm tra tệp (NT15) -> xem trước -> Gộp (mặc định) hoặc Thay thế -> ghi trong MỘT giao dịch.
   - Mọi lỗi: báo bằng lời thường, không ghi gì. Chỉ khi giao dịch hoàn tất mới báo thành công.
   - Khóa riêng của thiết bị (saoLuuGanNhat, daXemHuongDanCai) không nằm trong tệp và không bị ghi đè.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, CFG = MW.CFG;

  var LOAI_TEP = 'mywork-saoluu';
  var KHOA_KHO = { reminders: 'khoa', settings: 'key' };           // kho còn lại dùng "id"
  var TEN_KHO = { tasks: 'Công việc', taskGroups: 'Nhóm việc', taskHistory: 'Lịch sử việc', recurringRules: 'Quy tắc lặp', events: 'Sự kiện',
    memorableDays: 'Ngày đáng nhớ', reminders: 'Mốc nhắc đã phát', notifications: 'Thông báo', settings: 'Cài đặt', attachments: 'Tệp đính kèm' };
  var KHO_CO_TEN = { tasks: 1, events: 1, memorableDays: 1 };
  var BO_QUA_CAI_DAT_NHAP = ['phienBanDuLieu'];                    // giữ theo bản ứng dụng đang chạy

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function khoaCua(kho) { return KHOA_KHO[kho] || 'id'; }

  /* ---------- Tổng kiểm (FNV-1a 32 bit + độ dài) ----------
     Tính THEO PHẦN, bằng đúng chuỗi JSON.stringify(duLieu) nhưng không dựng chuỗi khổng lồ:
     mỗi kho là một phần, mỗi tệp đính kèm (có noiDung64) là một phần riêng. */
  var FNV_DAU = 0x811c9dc5;
  function fnvTiep(x, s) {
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x;
  }
  function chuoiTongKiem(x, dai) {
    var hex = x.toString(16); while (hex.length < 8) hex = '0' + hex;
    return 'fnv1a-' + hex + '-' + dai;
  }
  function tongKiemCua(du) {
    var x = FNV_DAU, dai = 0;
    function an(s) { x = fnvTiep(x, s); dai += s.length; }
    an('{');
    Object.keys(du).forEach(function (k, i) {
      if (i) an(',');
      an(JSON.stringify(k) + ':');
      var v = du[k];
      if (k === 'attachments' && Array.isArray(v)) {
        an('[');
        v.forEach(function (r, j) { if (j) an(','); an(JSON.stringify(r)); });
        an(']');
      } else an(JSON.stringify(v));
    });
    an('}');
    return chuoiTongKiem(x, dai);
  }
  // JSON ổn định (khóa theo thứ tự chữ cái) để so sánh hai bản ghi
  function on(v) {
    if (Array.isArray(v)) return '[' + v.map(on).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + on(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }

  /* ---------- Gom dữ liệu hiện có ----------
     Tệp đính kèm: chỉ SIÊU DỮ LIỆU (không đọc nội dung); nội dung đọc từng tệp khi tạo tệp sao lưu. */
  function gom() {
    return MW.db.giaoDich(CFG.KHO, 'readonly', function (s) {
      var du = {};
      return Promise.all(CFG.KHO.map(function (n) {
        return MW.db.yc(s[n].getAll()).then(function (ds) {
          if (n === 'settings') ds = ds.filter(function (r) { return MW.caiDat.KHOA_THIET_BI.indexOf(r.key) < 0; });
          if (n === 'attachments') ds = ds.map(function (r) {
            return { id: r.id, taskId: r.taskId, ten: r.ten, kieu: r.kieu, kichThuoc: r.kichThuoc, daThuNho: !!r.daThuNho, kichThuocGoc: r.kichThuocGoc || r.kichThuoc, ngayTao: r.ngayTao };
          });
          du[n] = ds;
        });
      })).then(function () { return du; });
    });
  }
  function tongByteDK(ds) { return (ds || []).reduce(function (a, m) { return a + (m.kichThuoc || 0); }, 0); }
  // Ước tính (chưa tạo tệp): dữ liệu + tệp đính kèm × 4/3
  function uocTinh() {
    return gom().then(function (du) {
      var khac = {};
      CFG.KHO.forEach(function (n) { if (n !== 'attachments') khac[n] = du[n]; });
      var byteDuLieu = JSON.stringify(khac).length;
      var byteTep = tongByteDK(du.attachments);
      return { soTep: du.attachments.length, byteTep: byteTep, byteDuLieu: byteDuLieu, byteFile: byteDuLieu + Math.ceil(byteTep * 4 / 3) };
    });
  }
  function demBanGhi(du) {
    var so = {};
    CFG.KHO.forEach(function (n) { so[n] = (du[n] || []).length; });
    return so;
  }
  function tongBanGhi(so, boQuaCaiDat) {
    var t = 0;
    Object.keys(so).forEach(function (k) { if (!(boQuaCaiDat && k === 'settings')) t += so[k]; });
    return t;
  }

  /* ---------- Xuất ---------- */
  function tenTep(d) {
    return 'mywork_saoluu_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + '.json';
  }
  function chuoiLuc(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
  function hienLuc(s) {
    if (!s) return '';
    var t = String(s);
    return t.slice(11, 16) + ' ' + MW.ngayHienThi(t.slice(0, 10));
  }

  function docBase64(blob) {
    return new Promise(function (ok, loi) {
      var r = new FileReader();
      r.onload = function () { var t = String(r.result); ok(t.slice(t.indexOf(',') + 1)); };
      r.onerror = function () { loi(r.error || new Error('Không đọc được tệp đính kèm')); };
      r.readAsDataURL(blob);
    });
  }
  // opt.kemDinhKem === false: "không kèm tệp đính kèm". Tệp ra là Blob ghép từ nhiều phần (không dựng chuỗi lớn).
  function taoTep(opt) {
    var kem = !(opt && opt.kemDinhKem === false);
    var t0 = Date.now();
    return gom().then(function (du) {
      var dsDK = kem ? du.attachments : [];
      du.attachments = dsDK;
      var phan = [], x = FNV_DAU, dai = 0;
      function an(s, giu) { x = fnvTiep(x, s); dai += s.length; phan.push(giu || s); }
      an('{');
      CFG.KHO.forEach(function (n, i) {
        if (n === 'attachments') return;
        if (i) an(',');
        an(JSON.stringify(n) + ':');
        an(JSON.stringify(du[n]));
      });
      an(',"attachments":[');
      var chuoi = Promise.resolve();
      dsDK.forEach(function (m, j) {
        chuoi = chuoi.then(function () {
          return MW.dinhKem.docBlob(m.id).then(function (b) {
            if (b.blob.size !== m.kichThuoc) throw new Error('Tệp đính kèm "' + m.ten + '" không đúng kích thước');
            return docBase64(b.blob);
          }).then(function (b64) {
            var js = JSON.stringify(Object.assign({}, m, { noiDung64: '' }));
            var s = js.slice(0, -2) + b64 + '"}';      // noiDung64 là khóa cuối; base64 không cần thoát ký tự
            if (j) an(',');
            an(s, new Blob([s]));
          });
        });
      });
      return chuoi.then(function () {
        an(']'); an('}');
        var now = new Date();
        var soBanGhi = demBanGhi(du);
        var dau = JSON.stringify({ app: CFG.TEN, loaiTep: LOAI_TEP, phienBanDuLieu: CFG.PHIEN_BAN_DU_LIEU, phienBanUngDung: CFG.PHIEN_BAN_HIEN_THI,
          xuatLuc: chuoiLuc(now), kemDinhKem: kem, soBanGhi: soBanGhi, tongKiem: chuoiTongKiem(x, dai) });
        var blob = new Blob([dau.slice(0, -1) + ',"duLieu":'].concat(phan, ['}']), { type: 'application/json' });
        return { ten: tenTep(now), blob: blob, soBanGhi: soBanGhi, luc: chuoiLuc(now), kemDK: kem, soTep: dsDK.length, byteTep: tongByteDK(dsDK), mili: Date.now() - t0 };
      });
    });
  }

  function laChamIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function taiXuong(ten, blob) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: ten, hidden: true });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 60000);
    return true;
  }
  // true = đã giao tệp cho người dùng (chia sẻ/tải xuống); false = người dùng hủy
  function giaoTep(f) {
    var file = null;
    try { file = new File([f.blob], f.ten, { type: f.loai || 'application/json' }); } catch (_) { file = null; }
    var duocChiaSe = file && laChamIOS() && navigator.share && navigator.canShare && navigator.canShare({ files: [file] });
    if (!duocChiaSe) return Promise.resolve(taiXuong(f.ten, f.blob));
    return navigator.share({ files: [file], title: f.ten }).then(function () { return true; }, function (e) {
      if (e && e.name === 'AbortError') return false;
      if (e && e.name === 'NotAllowedError') {
        // Hết "lượt chạm" sau khi gom dữ liệu: hỏi lại để có một lần chạm mới
        var p = null;
        return ui.hop({ tieuDe: (f.nhanTep || 'Tệp sao lưu') + ' đã sẵn sàng', noiDung: 'Bấm "Lưu tệp" để chọn nơi lưu (ví dụ Lưu vào Tệp).',
          nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'luu', ten: 'Lưu tệp', loai: 'chinh' }],
          kiem: function (ma) { if (ma === 'luu') p = navigator.share({ files: [file], title: f.ten }); return true; } })
          .then(function (ma) {
            if (ma !== 'luu') return false;
            return p.then(function () { return true; }, function (e2) { return e2 && e2.name === 'AbortError' ? false : taiXuong(f.ten, f.blob); });
          });
      }
      return taiXuong(f.ten, f.blob);
    });
  }

  // Xuất và ghi "sao lưu gần nhất" CHỈ khi đã giao tệp
  function xuat(opt) {
    return taoTep(opt).then(function (f) {
      return giaoTep(f).then(function (ok) {
        if (!ok) return { ok: false, f: f };
        return MW.caiDat.set('saoLuuGanNhat', f.luc).then(function () { return { ok: true, f: f }; });
      });
    });
  }
  // Có hỏi khi ước tính ≥ mức cảnh báo (NT38). Trả { ok:false, huy:true } nếu người dùng hủy.
  function xuatCoHoi() {
    return uocTinh().then(function (u) {
      if (!u.soTep || u.byteFile < CFG.DINH_KEM.CANH_BAO_TONG) return xuat({ kemDinhKem: true });
      var dl = MW.dinhKem.dungLuong;
      return ui.hop({ tieuDe: 'Tệp sao lưu khá lớn',
        noiDung: 'Tệp sao lưu khoảng ' + dl(u.byteFile) + ' (dữ liệu ' + dl(u.byteDuLieu) + ', ' + u.soTep + ' tệp đính kèm ' + dl(u.byteTep) + '). Tệp lớn có thể chậm hoặc lỗi trên iPhone cũ. Nếu lỗi, hãy chọn "Không kèm tệp đính kèm" hoặc xóa bớt tệp.',
        nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'khong', ten: 'Không kèm tệp đính kèm' }, { ma: 'day', ten: 'Sao lưu đầy đủ', loai: 'chinh' }], macDinh: 'day' })
        .then(function (ma) {
          if (ma === 'day') return xuat({ kemDinhKem: true });
          if (ma === 'khong') return xuat({ kemDinhKem: false });
          return { ok: false, huy: true };
        });
    });
  }

  /* ---------- Kiểm tra tệp (NT15) ---------- */
  // Trả { loi } hoặc { tep }. Không ghi gì.
  function kiemTraTep(text) {
    var L = function (s) { return { loi: s }; };
    if (text == null || !String(text).trim()) return L('Tệp trống, không có gì để nhập.');
    var tep;
    try { tep = JSON.parse(text); } catch (_) { return L('Tệp này không đọc được: không phải tệp sao lưu MY WORK, hoặc tệp bị cắt dở khi lưu hay chép.'); }
    if (!tep || typeof tep !== 'object' || Array.isArray(tep)) return L('Tệp này không phải tệp sao lưu MY WORK.');
    if (tep.app !== CFG.TEN || tep.loaiTep !== LOAI_TEP) return L('Đây không phải tệp sao lưu của MY WORK (có thể của phần mềm khác). Không nhập gì cả.');
    var pb = tep.phienBanDuLieu;
    if (typeof pb !== 'number' || pb < 1 || Math.floor(pb) !== pb) return L('Tệp thiếu số phiên bản dữ liệu hợp lệ.');
    if (pb > CFG.PHIEN_BAN_DU_LIEU) return L('Tệp này tạo bởi bản MY WORK mới hơn (dữ liệu phiên bản ' + pb + '). Hãy cập nhật ứng dụng rồi nhập lại.');
    var du = tep.duLieu;
    if (!du || typeof du !== 'object' || Array.isArray(du)) return L('Tệp thiếu phần dữ liệu.');
    var thieu = CFG.KHO.filter(function (n) { return !Array.isArray(du[n]); });
    if (thieu.length) return L('Tệp thiếu dữ liệu của: ' + thieu.map(function (n) { return TEN_KHO[n]; }).join(', ') + '.');
    if (!tep.soBanGhi || typeof tep.soBanGhi !== 'object' || typeof tep.tongKiem !== 'string') return L('Tệp thiếu thông tin kiểm tra (số bản ghi, tổng kiểm).');
    // Nâng lên phiên bản hiện tại trong bộ nhớ (hiện chỉ có phiên bản 1)
    var so = demBanGhi(du);
    for (var i = 0; i < CFG.KHO.length; i++) {
      var n = CFG.KHO[i];
      if (tep.soBanGhi[n] !== so[n]) return L('Số bản ghi trong tệp không khớp (mục ' + TEN_KHO[n] + '): tệp có thể bị cắt dở hoặc bị sửa.');
    }
    if (tongKiemCua(du) !== tep.tongKiem) return L('Tổng kiểm không khớp: nội dung tệp đã bị thay đổi hoặc hỏng.');
    // Kiểm từng bản ghi
    for (var j = 0; j < CFG.KHO.length; j++) {
      var kho = CFG.KHO[j], kh = khoaCua(kho), thay = {}, mas = {};
      for (var k = 0; k < du[kho].length; k++) {
        var r = du[kho][k];
        if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r[kh] !== 'string' || !r[kh]) return L('Có bản ghi thiếu mã nhận diện ở mục ' + TEN_KHO[kho] + '.');
        if (thay[r[kh]]) return L('Có hai bản ghi trùng mã nhận diện ở mục ' + TEN_KHO[kho] + '.');
        thay[r[kh]] = 1;
        if (KHO_CO_TEN[kho] && typeof r.ten !== 'string') return L('Có bản ghi thiếu tên ở mục ' + TEN_KHO[kho] + '.');
        if (kho === 'tasks') {
          if (typeof r.ma !== 'string' || !r.ma) return L('Có công việc thiếu mã CV.');
          if (mas[r.ma]) return L('Có hai công việc trùng mã ' + r.ma + ' trong tệp.');
          mas[r.ma] = 1;
          var loiVc = MW.viecCon ? MW.viecCon.kiemTra(r.viecCon) : '';          // v1.3
          if (loiVc) return L('Công việc ' + r.ma + ': ' + loiVc);
        }
        if (kho === 'taskHistory' && typeof r.taskId !== 'string') return L('Có dòng lịch sử thiếu việc liên quan.');
      }
    }
    var kDK = kiemTraDinhKem(du);
    if (kDK) return L(kDK);
    return { tep: tep };
  }

  /* ---------- Kiểm tệp đính kèm trong tệp sao lưu (NT37, NT38) ---------- */
  var RE_B64 = /^[A-Za-z0-9+\/]*={0,2}$/;
  function kiemTraDinhKem(du) {
    var G = CFG.DINH_KEM, DK = MW.dinhKem, idViec = {};
    du.tasks.forEach(function (t) { idViec[t.id] = 1; });
    for (var i = 0; i < du.attachments.length; i++) {
      var r = du.attachments[i], ten = typeof r.ten === 'string' ? r.ten : '';
      if (!ten) return 'Có tệp đính kèm thiếu tên.';
      if (typeof r.taskId !== 'string' || !idViec[r.taskId]) return 'Tệp đính kèm "' + ten + '" không thuộc việc nào trong tệp sao lưu.';
      if (!DK.LOAI[DK.duoiCua(ten)]) return 'Tệp sao lưu có tệp đính kèm loại không được nhận ("' + ten + '"). Không nhập gì cả.';
      if (typeof r.kichThuoc !== 'number' || Math.floor(r.kichThuoc) !== r.kichThuoc || r.kichThuoc <= 0) return 'Tệp đính kèm "' + ten + '" thiếu kích thước hợp lệ.';
      if (r.kichThuoc > G.TOI_DA_TEP) return 'Tệp đính kèm "' + ten + '" lớn hơn ' + DK.mb(G.TOI_DA_TEP) + ' nên không hợp lệ.';
      var b = r.noiDung64;
      if (typeof b !== 'string' || b.length % 4 !== 0 || !RE_B64.test(b)) return 'Nội dung tệp đính kèm "' + ten + '" trong tệp sao lưu bị hỏng.';
      var dai = b.length / 4 * 3 - (b.slice(-2) === '==' ? 2 : b.slice(-1) === '=' ? 1 : 0);
      if (dai !== r.kichThuoc) return 'Tệp đính kèm "' + ten + '" không đúng kích thước: tệp sao lưu có thể bị cắt dở hoặc bị sửa.';
    }
    return '';
  }

  /* ---------- Kế hoạch nhập ---------- */
  function soMa(ma) { var m = /^CV(\d+)$/.exec(ma || ''); return m ? +m[1] : 0; }
  function maCV(n) { var s = String(n); while (s.length < 4) s = '0' + s; return 'CV' + s; }
  function tenBanGhi(r) { return r.ten || r.tieuDe || r.ma || r.khoa || r.key || r.id || ''; }

  /* chinhSach: 'moiHon' | 'may' | 'tep'  (chỉ dùng khi gộp, cho bản ghi cùng id nhưng khác nội dung) */
  function lapKeHoach(tepDu, may, che, chinhSach, kemDK) {
    var kq = { che: che, kho: {}, ghi: {}, doiMa: 0, boDem: null, mat: 0, vao: 0, kemDK: !!kemDK, dk: { mat: 0, matByte: 0, vao: 0, vaoByte: 0, tongSau: 0 } };
    var boId = {};     // id việc bị bỏ qua vì trùng lượt định kỳ (bỏ cả lịch sử của chúng)
    CFG.KHO.forEach(function (n) {
      var kh = khoaCua(n);
      var fileDs = tepDu[n].filter(function (r) { return !(n === 'settings' && (MW.caiDat.KHOA_THIET_BI.indexOf(r.key) >= 0 || BO_QUA_CAI_DAT_NHAP.indexOf(r.key) >= 0)); });
      var mayDs = may[n].filter(function (r) { return !(n === 'settings' && BO_QUA_CAI_DAT_NHAP.indexOf(r.key) >= 0); });
      var mayMap = {}, fileMap = {};
      mayDs.forEach(function (r) { mayMap[r[kh]] = r; });
      fileDs.forEach(function (r) { fileMap[r[kh]] = r; });
      var t = { moi: 0, giong: 0, xung: [], chiMay: 0, tep: fileDs.length, may: mayDs.length, boQuaLuot: 0 };
      var ghi = [];
      if (n === 'attachments') {        // v1.2: so theo id; cùng id thì coi là giống (tệp đính kèm không sửa nội dung)
        fileDs.forEach(function (f) {
          var m = mayMap[f.id];
          if (m) { if (m.kichThuoc === f.kichThuoc) t.giong++; else t.xung.push({ ten: f.ten, ghiTep: false }); return; }
          if (che !== 'thay' && boId[f.taskId]) { t.boQuaLuot++; return; }
          t.moi++; ghi.push(f);
        });
        mayDs.forEach(function (m) { if (!fileMap[m.id]) t.chiMay++; });
        kq.kho[n] = t; kq.ghi[n] = ghi;
        return;
      }
      // v1.1: lượt việc định kỳ (cùng quy tắc, cùng ngày lượt) đã có trong máy với mã nội bộ khác thì bỏ qua bản trùng
      var luotMay = {};
      if (n === 'tasks') mayDs.forEach(function (x) { if (x.ruleId && x.luotDinhKy) luotMay[x.ruleId + '|' + x.luotDinhKy] = 1; });
      fileDs.forEach(function (f) {
        var m = mayMap[f[kh]];
        if (!m && n === 'tasks' && che !== 'thay' && f.ruleId && f.luotDinhKy && luotMay[f.ruleId + '|' + f.luotDinhKy]) { t.boQuaLuot++; boId[f.id] = 1; return; }
        if (n === 'taskHistory' && che !== 'thay' && boId[f.taskId]) return;
        if (!m) { t.moi++; ghi.push(f); return; }
        if (on(f) === on(m)) { t.giong++; return; }
        if (n === 'settings') {            // cài đặt: giữ giá trị trong máy (trừ bộ đếm mã, xử lý riêng)
          t.xung.push({ ten: f.key, ghiTep: false });
          return;
        }
        var lay;
        if (n === 'notifications') lay = null;
        else if (chinhSach === 'tep') lay = f;
        else if (chinhSach === 'may') lay = m;
        else lay = (f.ngayCapNhat || 0) > (m.ngayCapNhat || 0) ? f : m;
        if (n === 'notifications') {         // đã đọc ở một bên thì coi là đã đọc
          if (f.daDoc === 1 && m.daDoc !== 1) { var g = Object.assign({}, m, { daDoc: 1 }); ghi.push(g); }
          t.xung.push({ ten: tenBanGhi(m), ghiTep: false });
          return;
        }
        if (n === 'recurringRules') {      // con trỏ lượt: lấy ngày xa hơn để không tạo lại lượt đã tạo ở máy kia
          var xa = (f.lanTaoCuoi || '') > (m.lanTaoCuoi || '') ? f.lanTaoCuoi : m.lanTaoCuoi;
          if ((lay.lanTaoCuoi || '') !== (xa || '')) lay = Object.assign({}, lay, { lanTaoCuoi: xa });
          t.xung.push({ ten: tenBanGhi(m), ghiTep: lay !== m && on(lay) !== on(m) });
          if (on(lay) !== on(m)) ghi.push(lay);
          return;
        }
        t.xung.push({ ten: tenBanGhi(m), ghiTep: lay === f });
        if (lay === f) ghi.push(f);
      });
      mayDs.forEach(function (m) { if (!fileMap[m[kh]]) t.chiMay++; });
      kq.kho[n] = t; kq.ghi[n] = ghi;
    });

    // Bộ đếm mã: lấy số lớn hơn mỗi loại; chống trùng mã CV
    var bdMay = (may.settings.filter(function (r) { return r.key === 'boDem'; })[0] || {}).value || {};
    var bdTep = (tepDu.settings.filter(function (r) { return r.key === 'boDem'; })[0] || {}).value || {};
    var bd = {};
    Object.keys(bdMay).forEach(function (k) { bd[k] = bdMay[k]; });
    Object.keys(bdTep).forEach(function (k) { bd[k] = Math.max(bd[k] || 0, bdTep[k] || 0); });

    if (che === 'thay') {
      CFG.KHO.forEach(function (n) { kq.ghi[n] = tepDu[n].filter(function (r) { return !(n === 'settings' && (MW.caiDat.KHOA_THIET_BI.indexOf(r.key) >= 0 || BO_QUA_CAI_DAT_NHAP.indexOf(r.key) >= 0)); }); });
      if (!kemDK) kq.ghi.attachments = [];  // tệp "không kèm": tệp đính kèm của việc còn tồn tại được giữ (xem ghiKeHoach)
      kq.boDem = null;                     // lấy nguyên bộ đếm trong tệp
      var soMay = demBanGhi(may), soVao = demBanGhi(kq.ghi);
      soMay.attachments = 0; soVao.attachments = 0;
      kq.mat = tongBanGhi(soMay, true);
      kq.vao = tongBanGhi(soVao, true);
      var idTep = {}, idViecTep = {};
      tepDu.attachments.forEach(function (r) { idTep[r.id] = 1; });
      tepDu.tasks.forEach(function (t) { idViecTep[t.id] = 1; });
      may.attachments.forEach(function (m) {
        var mat = kemDK ? !idTep[m.id] : !idViecTep[m.taskId];
        if (mat) { kq.dk.mat++; kq.dk.matByte += m.kichThuoc || 0; }
      });
      kq.dk.vao = kemDK ? tepDu.attachments.length : 0;
      kq.dk.vaoByte = kemDK ? tongByteDK(tepDu.attachments) : 0;
      kq.dk.tongSau = kemDK ? kq.dk.vaoByte : tongByteDK(may.attachments) - kq.dk.matByte;
      return kq;
    }

    // Gộp: mã CV
    var cuoi = {};      // id -> bản ghi việc sau gộp
    may.tasks.forEach(function (t) { cuoi[t.id] = t; });
    var dung = {}; Object.keys(cuoi).forEach(function (id) { dung[cuoi[id].ma] = id; });
    var maxSo = bd.task || 0;
    Object.keys(cuoi).forEach(function (id) { maxSo = Math.max(maxSo, soMa(cuoi[id].ma)); });
    kq.ghi.tasks = kq.ghi.tasks.map(function (t) {
      // bản ghi này sẽ thay bản cùng id trong máy: nhả mã cũ của chính nó
      if (cuoi[t.id] && dung[cuoi[t.id].ma] === t.id) delete dung[cuoi[t.id].ma];
      if (dung[t.ma] && dung[t.ma] !== t.id) {
        maxSo = Math.max(maxSo, soMa(t.ma)) + 1;
        t = Object.assign({}, t, { ma: maCV(maxSo) });
        kq.doiMa++;
      }
      dung[t.ma] = t.id; cuoi[t.id] = t;
      return t;
    });
    if (kq.doiMa || tepDu.settings.some(function (r) { return r.key === 'boDem'; })) {
      bd.task = Math.max(bd.task || 0, maxSo);
    }
    kq.boDem = bd;
    kq.dk.vao = kq.ghi.attachments.length;
    kq.dk.vaoByte = tongByteDK(kq.ghi.attachments);
    kq.dk.tongSau = tongByteDK(may.attachments) + kq.dk.vaoByte;
    kq.vao = tongBanGhi(Object.keys(kq.ghi).reduce(function (o, k) { o[k] = kq.ghi[k].length; return o; }, {}), true);
    return kq;
  }

  /* ---------- Ghi (MỘT giao dịch) ---------- */
  function giaiMaDK(r) {
    var DK = MW.dinhKem, lo = DK.LOAI[DK.duoiCua(r.ten)];
    if (!lo) throw new Error('Loại tệp đính kèm không được nhận');
    var bin = atob(r.noiDung64);
    if (bin.length !== r.kichThuoc) throw new Error('Tệp đính kèm không đúng kích thước');
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { id: r.id, taskId: r.taskId, ten: DK.lamSachTen(r.ten), kieu: lo[0], kichThuoc: u8.length, noiDung: new Blob([u8], { type: lo[0] }),
      daThuNho: !!r.daThuNho, kichThuocGoc: r.kichThuocGoc || u8.length, ngayTao: r.ngayTao };
  }
  function ghiKeHoach(kh, tepDu) {
    var dkMoi;
    try { dkMoi = (kh.ghi.attachments || []).map(giaiMaDK); }          // giải mã TRƯỚC khi mở giao dịch: hỏng thì chưa đụng gì
    catch (e) { return Promise.reject(e); }
    return MW.db.giaoDich(CFG.KHO, 'readwrite', function (s) {
      var yc = MW.db.yc, cho = [];
      var giuThietBi = Promise.resolve([]);
      if (kh.che === 'thay') {
        giuThietBi = Promise.all(MW.caiDat.KHOA_THIET_BI.map(function (k) { return yc(s.settings.get(k)); })).then(function (ds) { return ds.filter(Boolean); });
        // tệp "kèm": thay hết tệp đính kèm; tệp "không kèm": giữ, chỉ dọn tệp mồ côi bên dưới
        CFG.KHO.forEach(function (n) { if (n !== 'attachments' || kh.kemDK) cho.push(yc(s[n].clear())); });
      }
      return giuThietBi.then(function (giu) {
        CFG.KHO.forEach(function (n) {
          if (n === 'attachments') dkMoi.forEach(function (r) { cho.push(yc(s.attachments.put(r))); });
          else kh.ghi[n].forEach(function (r) { cho.push(yc(s[n].put(r))); });
        });
        giu.forEach(function (r) { cho.push(yc(s.settings.put(r))); });
        if (kh.che === 'gop' && kh.boDem) cho.push(yc(s.settings.put({ key: 'boDem', value: kh.boDem })));
        cho.push(yc(s.settings.put({ key: 'phienBanDuLieu', value: CFG.PHIEN_BAN_DU_LIEU })));
        return Promise.all(cho).then(function () {
          if (!dkMoi.length) return null;
          return yc(s.attachments.getAll()).then(function (ds) {
            var co = {}; ds.forEach(function (r) { co[r.id] = r; });
            dkMoi.forEach(function (r) {
              var x = co[r.id];
              if (!x || !x.noiDung || x.noiDung.size !== r.kichThuoc) throw new Error('Ghi tệp đính kèm "' + r.ten + '" không khớp');
            });
          });
        }).then(function () {
          if (kh.che !== 'thay') return null;
          return yc(s.tasks.getAllKeys()).then(function (ids) {
            var co = {}; ids.forEach(function (k) { co[k] = 1; });
            return yc(s.attachments.getAll()).then(function (ds) {
              return Promise.all(ds.filter(function (r) { return !co[r.taskId]; }).map(function (r) { return yc(s.attachments.delete(r.id)); }));
            });
          });
        });
      });
    });
  }

  /* ---------- Giao diện ---------- */
  function veSaoLuu(vung) {
    vung.appendChild(ui.tieuDe('Sao lưu – phục hồi', { quayLai: 'them' }));
    var goc = h('div', { class: 'luoi-the sl' });
    vung.appendChild(goc);

    // ----- Khối 1: sao lưu -----
    var khoiXuat = h('section', { class: 'the' }, h('h2', { text: 'Sao lưu' }));
    var dongGan = h('p', { class: 'dam', id: 'sl-gan' });
    var hopDem = h('div', { class: 'phu', text: 'Đang đếm…' });
    var kqXuat = h('p', { class: 'phu nho', id: 'sl-kq-xuat', role: 'status' });
    var dl = function (n) { return MW.dinhKem.dungLuong(n); };
    var dongUoc = h('p', { class: 'phu', id: 'sl-uoc-tinh' });
    var canhBaoLon = h('p', { class: 'canh-bao', id: 'sl-canh-bao-lon', hidden: true, text: 'Tệp lớn có thể chậm hoặc lỗi trên iPhone cũ. Nếu lỗi, hãy chọn "Sao lưu, không kèm tệp đính kèm" hoặc xóa bớt tệp.' });
    function chayXuat(kieu) {
      nutXuat.disabled = true; nutXuatKhong.disabled = true; kqXuat.textContent = 'Đang tạo tệp…';
      (kieu === 'khong' ? xuat({ kemDinhKem: false }) : xuatCoHoi()).then(function (r) {
        if (r.huy) { kqXuat.textContent = 'Đã hủy, chưa tạo tệp.'; return; }
        if (r.ok) {
          var f = r.f;
          kqXuat.textContent = 'Đã tạo tệp ' + f.ten + ' (' + dl(f.blob.size) + ', ' + (f.kemDK ? (f.soTep ? f.soTep + ' tệp đính kèm' : 'không có tệp đính kèm') : 'không kèm tệp đính kèm') + ', ' + (f.mili / 1000).toFixed(1).replace('.', ',') + ' giây). Hãy cất tệp ở nơi an toàn (ví dụ Lưu vào Tệp, Google Drive).';
          dongGan.textContent = 'Sao lưu gần nhất: ' + hienLuc(f.luc); ui.toast('Đã xuất tệp sao lưu');
        } else kqXuat.textContent = 'Chưa lưu tệp (đã hủy).';
        MW.bus.emit('daSaoLuu');
      }).catch(function (e) {
        kqXuat.textContent = 'Chưa tạo được tệp sao lưu (có thể do thiếu bộ nhớ). Chưa ghi nhận "Sao lưu gần nhất". Hãy thử "Sao lưu, không kèm tệp đính kèm" hoặc xóa bớt tệp đính kèm.';
        ui.toast(MW.loiChu(e, 'Xuất sao lưu'), { loai: 'loi' });
      }).then(function () { nutXuat.disabled = false; nutXuatKhong.disabled = false; });
    }
    var nutXuat = h('button', { type: 'button', class: 'nut nut-chinh', id: 'sl-xuat', text: 'Xuất sao lưu JSON', onclick: function () { chayXuat('day'); } });
    var nutXuatKhong = h('button', { type: 'button', class: 'nut', id: 'sl-xuat-khong', hidden: true, text: 'Sao lưu, không kèm tệp đính kèm', onclick: function () { chayXuat('khong'); } });
    khoiXuat.appendChild(dongGan);
    khoiXuat.appendChild(hopDem);
    khoiXuat.appendChild(dongUoc);
    khoiXuat.appendChild(canhBaoLon);
    khoiXuat.appendChild(h('div', { class: 'sl-nut' }, nutXuat, nutXuatKhong));
    khoiXuat.appendChild(kqXuat);
    khoiXuat.appendChild(h('p', { class: 'phu nho', text: 'Tệp gồm toàn bộ việc, sự kiện, ngày đáng nhớ, thông báo, cài đặt và TỆP ĐÍNH KÈM của việc (trừ vài thiết lập riêng của máy). Dùng để chuyển sang máy khác hoặc phòng khi mất dữ liệu. Gỡ ứng dụng hay xóa dữ liệu duyệt web sẽ làm mất dữ liệu trên máy; không có bảo đảm tuyệt đối, hãy sao lưu định kỳ.' }));
    goc.appendChild(khoiXuat);

    function napThongTin() {
      var gan = MW.caiDat.get('saoLuuGanNhat');
      dongGan.textContent = gan ? 'Sao lưu gần nhất: ' + hienLuc(gan) : 'Chưa sao lưu lần nào trên máy này.';
      uocTinh().then(function (u) {
        nutXuatKhong.hidden = !u.soTep;
        dongUoc.textContent = u.soTep ? 'Dữ liệu ' + dl(u.byteDuLieu) + ' · Tệp đính kèm ' + u.soTep + ' tệp, ' + dl(u.byteTep) + ' (tệp sao lưu đầy đủ ≈ ' + dl(u.byteFile) + ')'
          : 'Dữ liệu ' + dl(u.byteDuLieu) + ' · Chưa có tệp đính kèm.';
        canhBaoLon.hidden = !(u.soTep && u.byteFile >= CFG.DINH_KEM.CANH_BAO_TONG);
      }).catch(function () { dongUoc.textContent = ''; });
      return MW.db.thongKe().then(function (tk) {
        MW.xoaCon(hopDem);
        var ul = h('ul', { class: 'ds-dem' });
        ['tasks', 'taskGroups', 'events', 'memorableDays', 'notifications'].forEach(function (k) {
          ul.appendChild(h('li', null, h('span', { text: TEN_KHO[k] }), h('strong', { text: MW.soHienThi(tk[k]) })));
        });
        hopDem.appendChild(ul);
      }).catch(function (e) { hopDem.textContent = MW.loiChu(e, 'Đếm bản ghi'); });
    }
    napThongTin();

    // ----- Khối 2: nhập -----
    var khoiNhap = h('section', { class: 'the' }, h('h2', { text: 'Phục hồi từ tệp sao lưu' }));
    var oTep = h('input', { type: 'file', id: 'sl-tep', accept: '.json,application/json', class: 'sl-tep' });
    var nhanTep = h('label', { class: 'nut', for: 'sl-tep', text: 'Chọn tệp sao lưu…' });
    var vungNhap = h('div', { class: 'sl-nhap', id: 'sl-nhap', 'aria-live': 'polite' });
    khoiNhap.appendChild(h('p', { class: 'phu nho', text: 'Chọn tệp .json do MY WORK xuất. Ứng dụng sẽ kiểm tra tệp và cho xem trước trước khi ghi; nếu tệp lỗi thì dữ liệu hiện có không bị thay đổi.' }));
    khoiNhap.appendChild(h('div', { class: 'sl-chon' }, oTep, nhanTep));
    khoiNhap.appendChild(vungNhap);
    goc.appendChild(khoiNhap);

    function baoLoi(s) {
      MW.xoaCon(vungNhap);
      vungNhap.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' }, h('h2', { text: 'Chưa nhập được tệp này' }), h('p', { text: s }),
        h('p', { class: 'phu', text: 'Dữ liệu trên máy không bị thay đổi.' })));
    }

    oTep.addEventListener('change', function () {
      var f = oTep.files && oTep.files[0];
      if (!f) return;
      MW.xoaCon(vungNhap);
      var hoiTruoc = f.size >= CFG.DINH_KEM.CANH_BAO_TONG
        ? ui.hoi({ tieuDe: 'Tệp sao lưu lớn', noiDung: 'Tệp khoảng ' + dl(f.size) + '. Đọc tệp lớn có thể chậm hoặc lỗi trên iPhone cũ. Nếu lỗi, dữ liệu hiện có vẫn nguyên vẹn. Tiếp tục đọc?', nutXacNhan: 'Đọc tệp' })
        : Promise.resolve(true);
      hoiTruoc.then(function (co) {
        if (!co) { oTep.value = ''; return null; }
        vungNhap.appendChild(h('p', { class: 'phu', text: 'Đang đọc tệp…' }));
        return docTep(f);
      }).then(function (text) {
        if (text === null) return;
        var kt = kiemTraTep(text);
        if (kt.loi) { baoLoi(kt.loi); return; }
        return gom().then(function (may) { xemTruoc(kt.tep, may, f.name); });
      }).catch(function (e) { baoLoi(MW.loiChu(e, 'Đọc tệp')); })
        .then(function () { oTep.value = ''; });
    });

    function docTep(f) {
      if (f.size === 0) return Promise.resolve('');
      if (f.text) return f.text();
      return new Promise(function (ok, loi) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = function () { loi(r.error); }; r.readAsText(f); });
    }

    function xemTruoc(tep, may, tenTepNhap) {
      var du = tep.duLieu;
      var tongMay = tongBanGhi(demBanGhi(may), true);
      var daLuuBanHienTai = tongMay === 0;
      var che = 'gop', chinhSach = 'moiHon', kh = null, kemDK = tep.kemDinhKem === true;
      MW.xoaCon(vungNhap);

      var khungKq = h('div', { class: 'sl-kq' });
      var nutNhap = h('button', { type: 'button', class: 'nut nut-chinh', id: 'sl-nhap-nut', text: 'Nhập dữ liệu', disabled: true });
      var nutLuuMay = h('button', { type: 'button', class: 'nut', id: 'sl-luu-may', text: 'Lưu bản hiện tại', onclick: function () {
        nutLuuMay.disabled = true;
        xuatCoHoi().then(function (r) {
          if (r.ok) { daLuuBanHienTai = true; ui.toast('Đã lưu bản hiện tại'); napThongTin(); }
          capNhatNut();
        }).catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu bản hiện tại'), { loai: 'loi' }); }).then(function () { nutLuuMay.disabled = daLuuBanHienTai; });
      } });
      var ghiChuLuu = h('p', { class: 'phu nho', id: 'sl-ghi-chu-luu' });
      function capNhatNut() {
        nutNhap.disabled = !daLuuBanHienTai;
        nutLuuMay.hidden = tongMay === 0;
        ghiChuLuu.textContent = tongMay === 0 ? 'Máy này chưa có dữ liệu nên không cần lưu bản hiện tại.'
          : daLuuBanHienTai ? 'Đã lưu bản hiện tại. Có thể nhập.' : 'Bắt buộc lưu bản hiện tại trước khi nhập, để còn quay lại được.';
      }

      function veKq() {
        kh = lapKeHoach(du, may, che, chinhSach, kemDK);
        MW.xoaCon(khungKq);
        if (che === 'gop') {
          var bang = h('table', { class: 'sl-bang' },
            h('thead', null, h('tr', null, ['Mục', 'Mới', 'Giống', 'Khác', 'Chỉ ở máy'].map(function (t) { return h('th', { scope: 'col', text: t }); }))));
          var tb = h('tbody');
          var tongMoi = 0, tongXung = 0;
          CFG.KHO.forEach(function (n) {
            var t = kh.kho[n];
            if (!t.tep && !t.may) return;
            if (n !== 'settings') tongMoi += t.moi; tongXung += t.xung.length;
            tb.appendChild(h('tr', null, h('th', { scope: 'row', text: TEN_KHO[n] }), h('td', { text: String(t.moi) }), h('td', { text: String(t.giong) }),
              h('td', { text: String(t.xung.length) }), h('td', { text: String(t.chiMay) })));
          });
          bang.appendChild(tb);
          khungKq.appendChild(h('div', { class: 'sl-cuon' }, bang));
          khungKq.appendChild(h('p', { class: 'phu nho', text: 'Mới = có trong tệp, chưa có trong máy · Giống = giống hệt, bỏ qua · Khác = cùng mã nhưng nội dung khác · Chỉ ở máy = không có trong tệp (được giữ). Gộp: giữ mọi thứ đang có, thêm bản ghi mới từ tệp. Bản ghi giống hệt thì bỏ qua. Cài đặt trong máy được giữ nguyên.' }));
          if (kh.kho.tasks && kh.kho.tasks.boQuaLuot) khungKq.appendChild(h('p', { class: 'canh-bao', id: 'sl-bo-qua-luot', text: 'Bỏ qua ' + kh.kho.tasks.boQuaLuot + ' việc định kỳ trong tệp vì máy này đã có lượt cùng quy tắc, cùng ngày.' }));
          if (kh.doiMa) khungKq.appendChild(h('p', { class: 'canh-bao', text: kh.doiMa + ' việc trong tệp trùng mã CV với việc khác trong máy nên sẽ được cấp mã CV mới.' }));
          var dsXung = [];
          CFG.KHO.forEach(function (n) { if (n !== 'settings' && n !== 'notifications' && n !== 'attachments') kh.kho[n].xung.forEach(function (x) { dsXung.push(TEN_KHO[n] + ': ' + x.ten + (x.ghiTep ? ' (lấy bản trong tệp)' : ' (giữ bản trong máy)')); }); });
          if (dsXung.length) {
            var sel = h('select', { id: 'sl-chinh-sach', class: 'o-nhap', 'aria-label': 'Khi cùng một mục khác nội dung' },
              h('option', { value: 'moiHon', text: 'Giữ bản được sửa gần đây hơn' }),
              h('option', { value: 'may', text: 'Luôn giữ bản trong máy' }),
              h('option', { value: 'tep', text: 'Luôn lấy bản trong tệp' }));
            sel.value = chinhSach;
            sel.addEventListener('change', function () { chinhSach = sel.value; veKq(); });
            khungKq.appendChild(ui.truong('Có ' + dsXung.length + ' mục cùng mã nhưng khác nội dung. Chọn cách xử lý', sel));
            var ul = h('ul', { class: 'phu nho sl-xung' });
            dsXung.slice(0, 8).forEach(function (s) { ul.appendChild(h('li', { text: s })); });
            if (dsXung.length > 8) ul.appendChild(h('li', { text: '… và ' + (dsXung.length - 8) + ' mục khác' }));
            khungKq.appendChild(ul);
          }
          khungKq.appendChild(h('p', { class: 'dam', id: 'sl-tom-tat', text: tongMoi === 0 && kh.vao === 0 ? 'Không có gì mới để nhập.' : 'Sẽ ghi ' + MW.soHienThi(kh.vao) + ' bản ghi (' + MW.soHienThi(tongMoi) + ' mới).' }));
        } else {
          khungKq.appendChild(h('div', { class: 'canh-bao', id: 'sl-tom-tat', text: 'Thay thế: ' + MW.soHienThi(kh.mat) + ' bản ghi đang có trong máy sẽ bị xóa và thay bằng ' + MW.soHienThi(kh.vao) + ' bản ghi trong tệp. Thiết lập riêng của máy (sao lưu gần nhất, hướng dẫn cài) được giữ lại.' }));
        }
        khungKq.appendChild(h('p', { class: kh.dk.mat ? 'canh-bao' : 'phu nho', id: 'sl-dk-tom-tat', text: chuoiDK(kh) }));
        if (kh.dk.tongSau > CFG.DINH_KEM.TOI_DA_TONG) khungKq.appendChild(h('p', { class: 'canh-bao', id: 'sl-dk-vuot', text: 'Sau khi nhập, tệp đính kèm toàn máy là ' + dl(kh.dk.tongSau) + ', vượt mức ' + MW.dinhKem.mb(CFG.DINH_KEM.TOI_DA_TONG) + '. Vẫn nhập được nhưng chưa thêm được tệp mới cho đến khi xóa bớt.' }));
        nutNhap.textContent = che === 'gop' ? 'Nhập (gộp)' : 'Nhập (thay thế)';
        nutNhap.className = 'nut ' + (che === 'gop' ? 'nut-chinh' : 'nut-nguy');
      }

      function chuoiDK(k) {
        var d = k.dk;
        if (k.che === 'gop') return !kemDK ? 'Tệp sao lưu này không kèm tệp đính kèm: tệp đính kèm trong máy được giữ nguyên.'
          : 'Tệp đính kèm: thêm ' + d.vao + ' tệp (' + dl(d.vaoByte) + '); tệp đã có trong máy giữ nguyên. Không có tệp nào bị xóa.';
        if (!kemDK) return 'Tệp sao lưu này không kèm tệp đính kèm. Tệp đính kèm của việc còn trong tệp được giữ; ' + d.mat + ' tệp (' + dl(d.matByte) + ') của việc không còn sẽ bị xóa.';
        return 'Tệp đính kèm: khôi phục ' + d.vao + ' tệp (' + dl(d.vaoByte) + '); ' + d.mat + ' tệp (' + dl(d.matByte) + ') trong máy không có trong tệp sẽ bị xóa.';
      }
      function chonChe(ma, nhan, mota) {
        var r = h('input', { type: 'radio', name: 'sl-che', value: ma, checked: che === ma, onchange: function () { che = ma; veKq(); } });
        return h('label', { class: 'dong-bat sl-che' }, r, h('span', null, h('strong', { text: nhan }), h('span', { class: 'phu nho sl-che-mo', text: mota })));
      }
      vungNhap.appendChild(h('div', { class: 'sl-ten-tep' }, h('strong', { text: 'Tệp: ' + tenTepNhap }),
        h('p', { class: 'phu nho', text: 'Xuất lúc ' + hienLuc(tep.xuatLuc) + ' · phiên bản ứng dụng ' + tep.phienBanUngDung + ' · ' + MW.soHienThi(tongBanGhi(tep.soBanGhi, true)) + ' bản ghi (chưa tính cài đặt) · ' + (kemDK ? (du.attachments.length ? du.attachments.length + ' tệp đính kèm (' + dl(tongByteDK(du.attachments)) + ')' : 'không có tệp đính kèm') : 'không kèm tệp đính kèm') + '.' })));
      vungNhap.appendChild(h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Cách nhập' }),
        chonChe('gop', 'Gộp (khuyên dùng)', 'Giữ dữ liệu đang có, thêm phần mới từ tệp'),
        chonChe('thay', 'Thay thế', 'Xóa dữ liệu hiện có rồi ghi lại đúng như trong tệp')));
      vungNhap.appendChild(khungKq);
      vungNhap.appendChild(h('div', { class: 'sl-nut' }, nutLuuMay, nutNhap));
      vungNhap.appendChild(ghiChuLuu);

      nutNhap.addEventListener('click', function () {
        if (!daLuuBanHienTai) return;
        nutNhap.disabled = true;
        var xacNhan = che === 'thay'
          ? ui.hoi({ tieuDe: 'Thay thế toàn bộ dữ liệu?', noiDung: 'Sẽ xóa ' + MW.soHienThi(kh.mat) + ' bản ghi đang có trong máy và thay bằng ' + MW.soHienThi(kh.vao) + ' bản ghi trong tệp. ' + chuoiDK(kh) + ' Bạn đã lưu bản hiện tại để quay lại nếu cần.', nutXacNhan: 'Thay thế', nguyHiem: true })
          : Promise.resolve(true);
        xacNhan.then(function (co) {
          if (!co) return null;
          // Tính lại kế hoạch ngay trước khi ghi (dữ liệu có thể vừa đổi), rồi ghi trong MỘT giao dịch
          return gom().then(function (mayMoi) {
            var kh2 = lapKeHoach(du, mayMoi, che, chinhSach, kemDK);
            return ghiKeHoach(kh2, du).then(function () { return kh2; });
          }).then(function (kh2) {
            return MW.caiDat.tai().then(function () {
              var cd = MW.caiDat.get('chuDe'); if (cd) ui.chuDe.dat(cd);
              ui.toast('Đã nhập xong: ghi ' + MW.soHienThi(kh2.vao) + ' bản ghi.', { ms: 6000 });
              MW.bus.emit('lamMoiDuLieu');
              if (MW.nhac) { MW.nhac.capNhatChuong(); MW.nhac.kiemTra(); }
              ui.lamMoi();
              return true;
            });
          });
        }).catch(function (e) {
          baoLoi(MW.loiChu(e, 'Nhập dữ liệu') + ' Không có gì được ghi (giao dịch đã hoàn tác).');
        }).then(function () { capNhatNut(); });
      });

      veKq(); capNhatNut();
    }
  }

  ui.dangKy({ id: 'sao-luu', ten: 'Sao lưu – phục hồi', bieuTuong: '⇅', vung: 'them', thuTu: 30, moTa: 'Xuất, nhập tệp sao lưu JSON; chuyển sang máy khác', ve: veSaoLuu });

  MW.saoLuu = { giaoTep: giaoTep, taoTep: taoTep, xuat: xuat, xuatCoHoi: xuatCoHoi, uocTinh: uocTinh, kiemTraTep: kiemTraTep, lapKeHoach: lapKeHoach, tongKiemCua: tongKiemCua, gom: gom };
})();
