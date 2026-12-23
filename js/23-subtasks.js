/* =====================================================================
   MY WORK – 23-subtasks.js  (v1.3)
   Việc con: danh sách kiểm nhúng trong bản ghi việc (trường viecCon, ≤ 20 phần tử).
   - Phần tử: { id, ten (1–120 ký tự), xong (true/false) }. Không kho riêng, không chỉ mục.
   - Hàm thuần: chuanHoa, kiemTra, dem, chu, tienDo.
   - Giao diện: khoiTrongForm (mục "Việc con" trong biểu mẫu việc). Thay đổi chờ bấm Lưu của form.
   - Mọi chữ người dùng nhập được đưa vào bằng textContent / thuộc tính value, không dùng innerHTML.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, CFG = MW.CFG;
  var GH = CFG.VIEC_CON;                     // { TOI_DA, TEN_TOI_DA }

  /* ---------- Hàm thuần ---------- */
  // Chuẩn hóa để chạy: bỏ phần tử hỏng, giữ thứ tự khóa cố định (so sánh bằng JSON.stringify). KHÔNG cắt bớt số lượng.
  function chuanHoa(ds) {
    if (!Array.isArray(ds)) return [];
    var kq = [];
    ds.forEach(function (x) {
      if (!x || typeof x !== 'object' || typeof x.ten !== 'string') return;
      var ten = x.ten.trim();
      if (!ten) return;
      kq.push({ id: typeof x.id === 'string' && x.id ? x.id : MW.taoId(), ten: ten.length > GH.TEN_TOI_DA ? ten.slice(0, GH.TEN_TOI_DA) : ten, xong: x.xong === true });
    });
    return kq;
  }
  // Kiểm NGHIÊM (nhập sao lưu, form): trả chuỗi lỗi hoặc ''. undefined/null coi như chưa có (tệp v1.0–v1.2).
  function kiemTra(ds) {
    if (ds === undefined || ds === null) return '';
    if (!Array.isArray(ds)) return 'Việc con phải là một danh sách.';
    if (ds.length > GH.TOI_DA) return 'Tối đa ' + GH.TOI_DA + ' việc con mỗi việc (có ' + ds.length + ').';
    var thay = {};
    for (var i = 0; i < ds.length; i++) {
      var x = ds[i];
      if (!x || typeof x !== 'object' || Array.isArray(x)) return 'Việc con thứ ' + (i + 1) + ' không đúng dạng.';
      if (typeof x.id !== 'string' || !x.id) return 'Việc con thứ ' + (i + 1) + ' thiếu mã nhận diện.';
      if (thay[x.id]) return 'Có hai việc con trùng mã nhận diện.';
      thay[x.id] = 1;
      if (typeof x.ten !== 'string' || !x.ten.trim()) return 'Việc con thứ ' + (i + 1) + ' thiếu tên.';
      if (x.ten.length > GH.TEN_TOI_DA) return 'Tên việc con thứ ' + (i + 1) + ' dài quá ' + GH.TEN_TOI_DA + ' ký tự.';
      if (typeof x.xong !== 'boolean') return 'Việc con thứ ' + (i + 1) + ' có trạng thái "xong" không hợp lệ.';
    }
    return '';
  }
  function dem(ds) {
    var tong = Array.isArray(ds) ? ds.length : 0, xong = 0;
    for (var i = 0; i < tong; i++) if (ds[i] && ds[i].xong === true) xong++;
    return { xong: xong, tong: tong };
  }
  function chu(ds) { var d = dem(ds); return d.tong ? d.xong + '/' + d.tong : ''; }
  function tienDo(ds) { var d = dem(ds); return d.tong ? Math.round(d.xong / d.tong * 100) : 0; }
  function tenGop(ds) { return Array.isArray(ds) ? ds.map(function (x) { return x && x.ten ? x.ten : ''; }).join(' ') : ''; }

  /* ---------- Mục "Việc con" trong biểu mẫu ----------
     opt: { viec (bản ghi đã chuẩn hóa), tien (tiền tố id), khiDoi(), oTienDo, oTrangThai }
     Trả: { node, lay() -> mảng hiện tại (bản sao), capNhat(), kiem() -> chuỗi lỗi }            */
  function khoiTrongForm(opt) {
    var ds = chuanHoa(opt.viec && opt.viec.viecCon).map(function (x) { return Object.assign({}, x); });
    var goc = h('div', { class: 'vc-khoi' });
    var oMoi = null, dangMo = ds.length > 0;
    var oTd = opt.oTienDo, oTt = opt.oTrangThai;
    var ghiChuTd = null;

    function laXongHet() { return oTt.value === 'hoan_thanh'; }
    // Khóa ô Tiến độ khi có việc con và chưa Hoàn thành
    function capNhatTienDo() {
      if (!oTd.parentNode) return;
      if (!ghiChuTd) {
        ghiChuTd = h('div', { class: 'phu nho vc-ghi-chu-td', id: opt.tien + '-vc-gc' });
        oTd.parentNode.insertBefore(ghiChuTd, oTd.nextSibling);
      }
      if (ds.length && !laXongHet()) {
        oTd.value = String(tienDo(ds)); oTd.readOnly = true; oTd.setAttribute('aria-readonly', 'true');
        ghiChuTd.textContent = 'Tự tính từ việc con (' + chu(ds) + ').';
      } else {
        oTd.readOnly = false; oTd.removeAttribute('aria-readonly');
        ghiChuTd.textContent = ds.length ? 'Việc đã hoàn thành: ' + chu(ds) + ' việc con.' : '';
      }
    }

    function doi() { capNhatTienDo(); if (opt.khiDoi) opt.khiDoi(); ve(true); }

    function them(ten) {
      ten = String(ten || '').trim();
      if (!ten) { ui.toast('Gõ tên việc con trước khi thêm.', { loai: 'loi' }); return false; }
      if (ten.length > GH.TEN_TOI_DA) { ui.toast('Tên việc con tối đa ' + GH.TEN_TOI_DA + ' ký tự (đang ' + ten.length + ').', { loai: 'loi' }); return false; }
      if (ds.length >= GH.TOI_DA) { ui.toast('Tối đa ' + GH.TOI_DA + ' việc con mỗi việc.', { loai: 'loi' }); return false; }
      ds.push({ id: MW.taoId(), ten: ten, xong: false });
      return true;
    }

    function dong(x, i) {
      var tich = h('input', { type: 'checkbox', class: 'vc-tich-o', checked: x.xong, 'aria-label': 'Đã xong: ' + x.ten });
      tich.addEventListener('change', function () { x.xong = tich.checked; doi(); });
      var o = h('input', { type: 'text', class: 'o-nhap vc-ten', value: x.ten, maxlength: String(GH.TEN_TOI_DA), autocomplete: 'off', 'aria-label': 'Tên việc con ' + (i + 1) });
      o.addEventListener('input', function () { var v = o.value.trim(); if (v) x.ten = v; });
      o.addEventListener('blur', function () { if (!o.value.trim()) { o.value = x.ten; ui.toast('Tên việc con không được để trống.', { loai: 'loi' }); } else if (o.value.trim() !== x.ten) { x.ten = o.value.trim(); } });
      o.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); o.blur(); } });
      var len = h('button', { type: 'button', class: 'nut nut-vuong vc-nut', 'aria-label': 'Đưa lên: ' + x.ten, text: '↑', disabled: i === 0, onclick: function () { var t = ds[i - 1]; ds[i - 1] = ds[i]; ds[i] = t; doi(); } });
      var xuong = h('button', { type: 'button', class: 'nut nut-vuong vc-nut', 'aria-label': 'Đưa xuống: ' + x.ten, text: '↓', disabled: i === ds.length - 1, onclick: function () { var t = ds[i + 1]; ds[i + 1] = ds[i]; ds[i] = t; doi(); } });
      var xoa = h('button', { type: 'button', class: 'nut nut-vuong vc-nut', 'aria-label': 'Xóa việc con: ' + x.ten, text: '✕', onclick: function () { ds.splice(i, 1); doi(); } });
      return h('li', { class: 'vc-dong' + (x.xong ? ' vc-xong' : '') }, h('label', { class: 'vc-tich' }, tich), o, h('span', { class: 'vc-nut-hop' }, len, xuong, xoa));
    }

    function ve(giuTieuDiem) {
      MW.xoaCon(goc);
      var d = dem(ds);
      if (!ds.length && !dangMo) {
        goc.appendChild(h('button', { type: 'button', class: 'nut vc-them-dau', id: opt.tien + '-vc-mo', text: '+ Việc con', onclick: function () { dangMo = true; ve(true); } }));
        return;
      }
      goc.appendChild(h('div', { class: 'vc-tieu-de' }, h('strong', { text: 'Việc con' + (ds.length ? ' (' + d.xong + '/' + d.tong + ')' : '') }),
        ds.length ? h('span', { class: 'phu nho', text: laXongHet() ? 'việc đã hoàn thành' : 'tiến độ ' + tienDo(ds) + '%' }) : null));
      if (ds.length) {
        var ul = h('ul', { class: 'vc-ds' });
        ds.forEach(function (x, i) { ul.appendChild(dong(x, i)); });
        goc.appendChild(ul);
      }
      oMoi = h('input', { type: 'text', class: 'o-nhap vc-moi', id: opt.tien + '-vc-moi', maxlength: '200', autocomplete: 'off', enterkeyhint: 'done',
        placeholder: ds.length >= GH.TOI_DA ? 'Đã đủ ' + GH.TOI_DA + ' việc con' : 'Gõ việc con, Enter để thêm', disabled: ds.length >= GH.TOI_DA, 'aria-label': 'Việc con mới' });
      var nutThem = h('button', { type: 'button', class: 'nut vc-nut-them', text: 'Thêm', disabled: ds.length >= GH.TOI_DA, onclick: function () { if (them(oMoi.value)) doi(); setTimeout(function () { if (oMoi && oMoi.isConnected) oMoi.focus(); }, 0); } });
      oMoi.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault(); e.stopPropagation();
        if (!oMoi.value.trim()) { return; }
        if (them(oMoi.value)) doi();                  // doi() vẽ lại và đặt tiêu điểm vào ô mới
      });
      goc.appendChild(h('div', { class: 'vc-hang-moi' }, oMoi, nutThem));
      // Đặt tiêu điểm NGAY trong cử chỉ chạm (iPhone chỉ bật bàn phím khi focus nằm trong cử chỉ); hoãn một nhịp chỉ là dự phòng
      if (giuTieuDiem) { if (oMoi.isConnected) oMoi.focus(); setTimeout(function () { if (oMoi && oMoi.isConnected && document.activeElement !== oMoi) oMoi.focus(); }, 0); }
    }

    oTt.addEventListener('change', function () { capNhatTienDo(); ve(false); });
    ve(false);
    // oTd đã có trong DOM khi form dựng xong; hoãn một nhịp để chèn ghi chú
    setTimeout(function () { capNhatTienDo(); }, 0);

    return {
      node: goc,
      // Gồm cả chữ đã gõ trong ô "việc con mới" mà chưa nhấn Enter (tránh mất khi bấm Lưu ngay)
      lay: function () {
        var kq = ds.map(function (x) { return { id: x.id, ten: x.ten.trim(), xong: x.xong === true }; });
        var cho = oMoi && oMoi.isConnected ? oMoi.value.trim() : '';
        if (cho) kq.push({ id: MW.taoId(), ten: cho, xong: false });
        return kq;
      },
      kiem: function () { return kiemTra(this.lay()); },
      capNhat: capNhatTienDo
    };
  }

  MW.viecCon = { chuanHoa: chuanHoa, kiemTra: kiemTra, dem: dem, chu: chu, tienDo: tienDo, tenGop: tenGop, khoiTrongForm: khoiTrongForm };
})();
