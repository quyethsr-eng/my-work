/* =====================================================================
   MY WORK – 24-copy.js  (v1.3, luồng 2)
   Sao chép danh sách việc (Hôm nay / Tuần này / Quá hạn) thành văn bản để dán vào Zalo.
   - Chỉ chép vào BỘ NHỚ TẠM của máy: không gọi mạng, không ghi dữ liệu, không lưu lịch sử.
   - Hàm thuần: chon, dung (kiểm độc lập với giao diện).
   - Giao diện: moHop() mở hộp chọn loại + khung xem trước (sửa được) + nút Sao chép.
   - Việc được chọn theo ĐÚNG điều kiện các khối cùng tên ở Tổng quan (đang mở: Chưa bắt đầu / Đang thực hiện).
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  var TOI_DA = 30;                       // số việc tối đa trong văn bản
  var LOAI = [
    { ma: 'hom_nay', ten: 'Hôm nay' },
    { ma: 'tuan_nay', ten: 'Tuần này' },
    { ma: 'qua_han', ten: 'Quá hạn' }
  ];

  /* ---------- Hàm thuần ---------- */
  function chuNhat(hn) {                  // ngày Chủ nhật của tuần chứa hn (tuần Thứ Hai → Chủ nhật; hn là Chủ nhật thì chính nó)
    var a = hn.split('-'), thu = new Date(+a[0], +a[1] - 1, +a[2]).getDay();
    return MW.congNgay(hn, (7 - thu) % 7);
  }
  function tenViec(t) { return String(t.ten || '').replace(/\s+/g, ' ').trim(); }
  function gioHop(t) { return MW.laGio && MW.laGio(t.gioHan) ? t.gioHan : ''; }

  // Chọn việc theo loại. Trả mảng đã sắp (hạn tăng dần, rồi ưu tiên, rồi mã).
  function chon(loai, ds, hn) {
    var cn = chuNhat(hn), V = MW.viec;
    var kq = (ds || []).filter(function (t) {
      if (!t || t.daXoa === 1 || !V.dangMo(t) || !t.han) return false;
      if (loai === 'hom_nay') return t.han === hn;
      if (loai === 'tuan_nay') return t.han >= hn && t.han <= cn;
      if (loai === 'qua_han') return V.laQuaHan(t, hn);
      return false;
    });
    kq.sort(V.soSanhHan);
    return kq;
  }

  // Dựng văn bản. ds: toàn bộ việc (hoặc đã chọn rồi, không sao vì chon lọc lại).
  function dung(loai, ds, hn) {
    var cn = chuNhat(hn), chonDuoc = chon(loai, ds, hn), tong = chonDuoc.length;
    var tieuDe = loai === 'hom_nay' ? '📋 Việc hôm nay – ' + MW.ngayDayDu(hn)
      : loai === 'tuan_nay' ? '📋 Việc tuần này – ' + MW.ngayDayDu(hn) + ' đến ' + MW.ngayDayDu(cn)
      : '📋 Việc quá hạn – tính đến ' + MW.ngayDayDu(hn);
    if (!tong) {
      return { van: loai === 'hom_nay' ? 'Hôm nay không có việc nào đến hạn.' : loai === 'tuan_nay' ? 'Tuần này không có việc nào đến hạn.' : 'Không có việc nào quá hạn.', so: 0, tong: 0 };
    }
    var hien = chonDuoc.slice(0, TOI_DA), dong = [tieuDe], n = 0, ngayTruoc = '';
    hien.forEach(function (t) {
      if (loai === 'tuan_nay' && t.han !== ngayTruoc) { dong.push(''); dong.push(MW.ngayDayDu(t.han) + ':'); ngayTruoc = t.han; }
      n++;
      var phan = [], gio = gioHop(t), ten = tenViec(t) || '(không tên)';
      var hanNgoac = [];
      if (loai === 'qua_han') { hanNgoac.push('hạn ' + MW.ngayHienThi(t.han).slice(0, 5)); hanNgoac.push('trễ ' + MW.soNgayGiua(t.han, hn) + ' ngày'); }
      else if (gio) hanNgoac.push('hạn ' + gio);
      var dau = n + '. ' + ten + (hanNgoac.length ? ' (' + hanNgoac.join(', ') + ')' : '');
      phan.push(dau);
      if (t.uuTien === 'cao' || t.uuTien === 'khan_cap') phan.push(MW.danhMuc.ten('uuTien', t.uuTien));
      var vc = t.viecCon && t.viecCon.length ? MW.viecCon.chu(t.viecCon) : '';
      if (vc) phan.push(vc + ' việc con');
      dong.push(phan.join(' – '));
    });
    if (tong > hien.length) dong.push('… và ' + (tong - hien.length) + ' việc nữa');
    dong.push('');
    dong.push('Tổng: ' + tong + ' việc');
    return { van: dong.join('\n'), so: tong, tong: tong };
  }

  /* ---------- Ghi vào bộ nhớ tạm ---------- */
  // Trả Promise<boolean>: true nếu chép được. Phải gọi ngay trong cử chỉ chạm.
  function chepVaoBoNhoTam(van, oChu) {
    var cach2 = function () {
      try {
        oChu.focus(); oChu.select();
        try { oChu.setSelectionRange(0, van.length); } catch (_) { /* bỏ qua */ }
        return !!(document.execCommand && document.execCommand('copy'));
      } catch (_) { return false; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(van).then(function () { return true; }, function () { return cach2(); });
    }
    return Promise.resolve(cach2());
  }

  /* ---------- Hộp xem trước ---------- */
  // ctx: { homNay (tùy chọn) }
  function moHop(ctx) {
    ctx = ctx || {};
    var hn = ctx.homNay || MW.homNayISO(), loai = 'hom_nay', ds = [], hienTai = { van: '', so: 0 };
    var oChu = h('textarea', { class: 'o-nhap sc-khung', rows: 10, id: 'sc-khung', 'aria-label': 'Văn bản sẽ sao chép (có thể sửa)', spellcheck: 'false' });
    var thongBaoDong = h('p', { class: 'phu nho sc-ghi-chu', id: 'sc-ghi-chu', role: 'status', 'aria-live': 'polite', text: 'Bạn có thể sửa trước khi chép. Đổi lựa chọn ở trên sẽ dựng lại văn bản.' });
    var nutChep = null, nutDong = null;
    var nhom = h('div', { class: 'sc-chon', role: 'radiogroup', 'aria-label': 'Chọn danh sách việc' });
    LOAI.forEach(function (x) {
      var r = h('input', { type: 'radio', name: 'sc-loai', value: x.ma, class: 'sc-radio' });
      if (x.ma === loai) r.checked = true;
      r.addEventListener('change', function () { if (r.checked) { loai = x.ma; dungLai(); } });
      nhom.appendChild(h('label', { class: 'sc-nhan' }, r, h('span', { text: x.ten })));
    });
    function dungLai() {
      hienTai = dung(loai, ds, hn);
      oChu.value = hienTai.van;
      if (nutChep) nutChep.disabled = !hienTai.so;
      thongBaoDong.textContent = hienTai.so ? 'Bạn có thể sửa trước khi chép. Đổi lựa chọn ở trên sẽ dựng lại văn bản.' : 'Không có gì để sao chép.';
    }
    var than = h('div', { class: 'sc-than' }, nhom, oChu, thongBaoDong);
    var dangChep = false;

    ui.hop({
      tieuDe: 'Sao chép việc để dán Zalo', noiDung: than, macDinh: 'chep',
      nut: [{ ma: 'dong', ten: 'Đóng' }, { ma: 'chep', ten: 'Sao chép', loai: 'chinh' }],
      khiMo: function (nutEl) {
        nutChep = nutEl.chep; nutDong = nutEl.dong;
        nutChep.id = 'sc-chep';
        nutChep.disabled = true;
        MW.viec.tai().then(function (d) { ds = d.viec || []; dungLai(); }).catch(function (e) {
          oChu.value = ''; thongBaoDong.textContent = MW.loiChu(e, 'Đọc danh sách việc');
        });
      },
      kiem: function (ma) {
        if (ma !== 'chep') return true;
        if (dangChep || !hienTai.so) return false;
        var van = oChu.value;
        if (!van.trim()) { thongBaoDong.textContent = 'Khung đang trống, không có gì để sao chép.'; return false; }
        dangChep = true;
        chepVaoBoNhoTam(van, oChu).then(function (ok) {
          dangChep = false;
          if (ok) { ui.toast('Đã sao chép ' + hienTai.so + ' việc. Hãy dán vào Zalo.'); if (nutDong) nutDong.click(); }
          else {
            thongBaoDong.textContent = 'Trình duyệt không cho sao chép tự động. Chạm giữ vào khung chữ, chọn "Chọn tất cả" rồi "Sao chép".';
            try { oChu.focus(); oChu.select(); } catch (_) { /* bỏ qua */ }
          }
        });
        return false;                    // giữ hộp mở cho tới khi chép xong
      }
    });
  }

  // Nút "Sao chép" dùng chung ở Công việc và Tổng quan
  function nut(lop) {
    return h('button', { type: 'button', class: 'nut nut-nho ' + (lop || ''), id: 'sc-mo', text: 'Sao chép', 'aria-haspopup': 'dialog', onclick: function () { moHop(); } });
  }

  MW.saoChep = { chon: chon, dung: dung, moHop: moHop, nut: nut, TOI_DA: TOI_DA };
})();
