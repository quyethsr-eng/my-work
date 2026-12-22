/* =====================================================================
   MY WORK – 03-ui.js
   Điều hướng (iPhone: thanh dưới tối đa 5 mục; máy tính: menu trái),
   hộp thoại, thông báo ngắn (toast), dải thông tin, chủ đề sáng/tối,
   bảo vệ biểu mẫu chưa lưu.
   Màn hình chỉ hiện trên menu khi đã được đăng ký (không có nút cho chức năng chưa làm).
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h;
  var manDK = {};            // id -> màn hình
  var manHienTai = null;
  var dongDon = null;        // hàm dọn của màn hình hiện tại
  var chuaLuu = {};          // các biểu mẫu đang sửa dở
  var choPhep = false;
  var hashTruoc = '';

  /* ---------- Đăng ký màn hình ---------- */
  // man: { id, ten, bieuTuong, vung:'chinh'|'them', thuTu, moTa, ve(vung, ctx) -> (hàm dọn) }
  function dangKy(man) {
    manDK[man.id] = man;
    if (MW.ui._daDung) veDieuHuong();
  }
  function ds(vung) {
    return Object.keys(manDK).map(function (k) { return manDK[k]; })
      .filter(function (m) { return m.vung === vung; })
      .sort(function (a, b) { return (a.thuTu || 99) - (b.thuTu || 99); });
  }
  function coManHinh(id) { return !!manDK[id]; }

  function phanTichHash() {
    var s = (location.hash || '').replace(/^#\/?/, '');
    var p = s.split('/').filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (_) { return x; } });
    return { id: p[0] || '', tham: p.slice(1) };
  }
  function manMacDinh() {
    var c = ds('chinh');
    return c.length ? c[0].id : 'them';
  }

  /* ---------- Biểu tượng nét (SVG, không thư viện) ---------- */
  var BT_SVG = {
    'tong-quan': '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    'cong-viec': '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    'lich': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    'ngay-dang-nho': '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    'them': '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    'thong-bao': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    'thung-rac': '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    'sao-luu': '<path d="M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4"/>',
    'cai-dat': '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    'huong-dan': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>'
  };
  // Trả về nội dung cho ô biểu tượng: SVG nếu có, không thì ký tự cũ
  function veBt(id, bt) {
    var p = BT_SVG[id];
    if (!p) return bt || '•';
    var s = h('span', { class: 'bt-svg' });
    s.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + p + '</svg>';
    return s;
  }

  /* ---------- Thanh điều hướng ---------- */
  function veDieuHuong() {
    var nav = document.getElementById('dieuHuong');
    if (!nav) return;
    MW.xoaCon(nav);
    var r = phanTichHash();
    var dangO = manDK[r.id] || manDK[manMacDinh()];
    var vungHienTai = dangO ? (dangO.thuocVe ? dangO.thuocVe : (dangO.vung === 'them' || dangO.id === 'them' ? 'them' : dangO.id)) : '';
    var chinh = ds('chinh').slice(0, 4);
    var tren = h('ul', { class: 'nav-ds' });
    chinh.forEach(function (m) {
      tren.appendChild(h('li', null, mucNav(m.id, m.bieuTuong, m.ten, vungHienTai === m.id, null, m.tenNgan)));
    });
    // Mục "Thêm": trên iPhone mở màn hình danh sách; trên máy tính là nhóm menu mở sẵn
    var themLi = h('li', { class: 'nav-them' },
      mucNav('them', '⋯', 'Thêm', vungHienTai === 'them', 'nav-them-lien-ket'),
      h('span', { class: 'nav-them-nhan', 'aria-hidden': 'true' }, 'Thêm'));
    var con = h('ul', { class: 'nav-them-con' });
    ds('them').forEach(function (m) {
      con.appendChild(h('li', null, mucNav(m.id, m.bieuTuong, m.ten, dangO && dangO.id === m.id)));
    });
    themLi.appendChild(con);
    tren.appendChild(themLi);
    nav.appendChild(tren);
  }
  // tenNgan: tên rút gọn cho thanh dưới của iPhone (máy tính dùng tên đầy đủ)
  function mucNav(id, bt, ten, dangChon, lop, tenNgan) {
    var a = h('a', { href: '#/' + id, class: 'nav-muc' + (lop ? ' ' + lop : '') + (dangChon ? ' dang-chon' : '') },
      h('span', { class: 'nav-bt', 'aria-hidden': 'true' }, veBt(id, bt)),
      tenNgan ? h('span', { class: 'nav-ten' }, h('span', { class: 'nav-ten-day', text: ten }), h('span', { class: 'nav-ten-ngan', text: tenNgan }))
        : h('span', { class: 'nav-ten' }, ten));
    if (dangChon) a.setAttribute('aria-current', 'page');
    return a;
  }

  /* ---------- Điều hướng ---------- */
  function diDen(id, tham) {
    var h2 = '#/' + id + (tham && tham.length ? '/' + tham.map(encodeURIComponent).join('/') : '');
    if (location.hash === h2) veManHinh(); else location.hash = h2;
  }

  function veManHinh() {
    var vung = document.getElementById('noiDung');
    if (!vung) return;
    if (typeof dongDon === 'function') { try { dongDon(); } catch (e) { console.error(e); } }
    dongDon = null;
    var r = phanTichHash();
    var man = manDK[r.id];
    if (!man) { man = manDK[manMacDinh()]; }
    manHienTai = man;
    MW.xoaCon(vung);
    document.title = (man ? man.ten + ' – ' : '') + MW.CFG.TEN;
    veDieuHuong();
    try {
      var kq = man.ve(vung, { tham: r.id === man.id ? r.tham : [] });
      if (kq && typeof kq.then === 'function') {
        kq.then(function (d) { if (typeof d === 'function') dongDon = d; })
          .catch(function (e) { loiManHinh(vung, e); });
      } else if (typeof kq === 'function') dongDon = kq;
    } catch (e) { loiManHinh(vung, e); }
    window.scrollTo(0, 0);
  }
  function loiManHinh(vung, e) {
    MW.xoaCon(vung);
    vung.appendChild(h('div', { class: 'the trang-thai trang-thai-loi', role: 'alert' },
      h('h2', { text: 'Không hiện được màn hình này' }),
      h('p', { text: MW.loiChu(e, 'Hiện màn hình') }),
      h('p', { class: 'phu', text: 'Dữ liệu của bạn không bị thay đổi.' })));
  }
  function lamMoi() { veManHinh(); }

  function khiDoiHash() {
    if (choPhep) { choPhep = false; hashTruoc = location.hash; veManHinh(); return; }
    if (coFormChuaLuu()) {
      var dich = location.hash;
      // Quay lại chỗ cũ (replaceState không phát sự kiện hashchange) rồi hỏi
      try { history.replaceState(null, '', hashTruoc || (location.pathname + location.search)); } catch (_) { /* bỏ qua */ }
      hoi({ tieuDe: 'Bỏ các thay đổi chưa lưu?', noiDung: 'Bạn đang nhập dở. Rời khỏi màn hình này sẽ mất phần đã nhập.',
        nutXacNhan: 'Bỏ và rời đi', nutHuy: 'Ở lại', nguyHiem: true }).then(function (co) {
        if (co) { chuaLuu = {}; choPhep = true; location.hash = dich; }
      });
      return;
    }
    hashTruoc = location.hash;
    veManHinh();
  }

  /* ---------- Biểu mẫu chưa lưu ---------- */
  function danhDauChuaLuu(khoa, co) { if (co) chuaLuu[khoa] = 1; else delete chuaLuu[khoa]; }
  function coFormChuaLuu() { return Object.keys(chuaLuu).length > 0; }

  /* ---------- Toast ---------- */
  function toast(noiDung, tuyChon) {
    var loai = (tuyChon && tuyChon.loai) || 'ok';
    var goc = document.getElementById('toasts');
    if (!goc) return;
    var t = h('div', { class: 'toast toast-' + loai, role: loai === 'loi' ? 'alert' : 'status' }, h('span', { class: 'toast-nd', text: noiDung }));
    var dong = function () { if (t.parentNode) t.parentNode.removeChild(t); };
    if (loai === 'loi') t.appendChild(h('button', { type: 'button', class: 'toast-dong', 'aria-label': 'Đóng thông báo', onclick: dong, text: '✕' }));
    else setTimeout(dong, (tuyChon && tuyChon.ms) || 3500);       // lỗi thì giữ đến khi đóng
    goc.appendChild(t);
    return dong;
  }

  /* ---------- Hộp thoại ----------
     hop({ tieuDe, noiDung:(chuỗi|Node), nut:[{ma, ten, loai:'chinh'|'nguy'|''}], macDinh:ma,
       kiem(ma)->false thì không đóng, khiMo(cacNut, hop) })
     trả Promise<ma nút bấm | null nếu bấm Esc> */
  function hop(o) {
    return new Promise(function (ok) {
      var lop = document.getElementById('lop');
      var truoc = document.activeElement;
      var nutEl = {};
      var xong = function (ma) {
        document.removeEventListener('keydown', phim, true);
        if (hop_.parentNode) hop_.parentNode.removeChild(hop_);
        if (!lop.children.length) document.body.classList.remove('co-hop');
        if (truoc && truoc.focus) { try { truoc.focus(); } catch (_) { /* bỏ qua */ } }
        ok(ma);
      };
      var thanNd = typeof o.noiDung === 'string' ? h('p', { text: o.noiDung }) : o.noiDung;
      var dsNut = (o.nut || [{ ma: 'ok', ten: 'Đã hiểu', loai: 'chinh' }]).map(function (n) {
        var b = h('button', { type: 'button', class: 'nut ' + (n.loai === 'chinh' ? 'nut-chinh' : n.loai === 'nguy' ? 'nut-nguy' : ''), text: n.ten,
          onclick: function () { if (o.kiem && o.kiem(n.ma) === false) return; xong(n.ma); } });
        nutEl[n.ma] = b;
        return b;
      });
      var tieuDeId = 'hop-td-' + Math.floor(Math.random() * 1e9);
      var hop_ = h('div', { class: 'hop-nen' },
        h('div', { class: 'hop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tieuDeId },
          h('h2', { id: tieuDeId, text: o.tieuDe || '' }),
          h('div', { class: 'hop-than' }, thanNd),
          h('div', { class: 'hop-nut' }, dsNut)));
      function phim(e) {
        if (lop.lastChild !== hop_) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (o.chiBangNut) return; xong(null); return; }
        if (e.key !== 'Tab') return;
        var fs = hop_.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]');
        if (!fs.length) return;
        var dau = fs[0], cuoi = fs[fs.length - 1];
        if (e.shiftKey && document.activeElement === dau) { e.preventDefault(); cuoi.focus(); }
        else if (!e.shiftKey && document.activeElement === cuoi) { e.preventDefault(); dau.focus(); }
      }
      document.addEventListener('keydown', phim, true);
      lop.appendChild(hop_);
      document.body.classList.add('co-hop');
      if (typeof o.khiMo === 'function') o.khiMo(nutEl, hop_);
      var uuTien = (o.macDinh && nutEl[o.macDinh]) || hop_.querySelector('input,select,textarea') || dsNut[dsNut.length - 1];
      setTimeout(function () { if (uuTien && uuTien.focus) uuTien.focus(); }, 0);
    });
  }
  // Hỏi xác nhận. Trả Promise<boolean>. nguyHiem: nút xác nhận màu đỏ.
  function hoi(o) {
    return hop({ tieuDe: o.tieuDe, noiDung: o.noiDung, macDinh: o.nguyHiem ? 'huy' : 'dongY',
      nut: [{ ma: 'huy', ten: o.nutHuy || 'Hủy' }, { ma: 'dongY', ten: o.nutXacNhan || 'Đồng ý', loai: o.nguyHiem ? 'nguy' : 'chinh' }] })
      .then(function (ma) { return ma === 'dongY'; });
  }
  function thongBao(tieuDe, noiDung) { return hop({ tieuDe: tieuDe, noiDung: noiDung }).then(function () { return true; }); }

  /* ---------- Dải thông tin dưới thanh trên ---------- */
  var dai = {
    dat: function (id, node) {
      var goc = document.getElementById('dai');
      dai.go(id);
      node.setAttribute('data-dai', id);
      goc.appendChild(node);
    },
    go: function (id) {
      var goc = document.getElementById('dai');
      var c = goc.querySelector('[data-dai="' + id + '"]');
      if (c) c.parentNode.removeChild(c);
    }
  };

  /* ---------- Chủ đề sáng / tối ---------- */
  var chuDe = {
    hienTai: function () { return document.documentElement.getAttribute('data-chu-de') || 'sang'; },
    dat: function (ten) {
      if (ten !== 'sang' && ten !== 'toi') ten = 'sang';
      document.documentElement.setAttribute('data-chu-de', ten);
      try { localStorage.setItem(MW.CFG.KHOA_CHU_DE, ten); } catch (_) { /* bỏ qua */ }
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', ten === 'toi' ? '#0f172a' : '#ffffff');
    }
  };

  /* ---------- Phần tử dùng chung ---------- */
  // Tiêu đề màn hình + nút hành động bên phải; quayLai: id màn hình cha (hiện nút ‹ trên iPhone)
  function tieuDe(ten, tuyChon) {
    tuyChon = tuyChon || {};
    var e = h('div', { class: 'man-tieu-de' });
    if (tuyChon.quayLai) e.appendChild(h('a', { href: '#/' + tuyChon.quayLai, class: 'nut nut-vuong quay-lai', 'aria-label': 'Quay lại' }, '‹'));
    e.appendChild(h('h1', { text: ten }));
    if (tuyChon.nut) e.appendChild(h('div', { class: 'man-tieu-de-nut' }, tuyChon.nut));
    return e;
  }
  // Nhãn + ô nhập + dòng lỗi
  function truong(nhan, oNhap, tuyChon) {
    tuyChon = tuyChon || {};
    var id = oNhap.id || ('o-' + Math.floor(Math.random() * 1e9));
    oNhap.id = id;
    var loi = h('div', { class: 'loi-dong', id: id + '-loi', role: 'alert' });
    oNhap.setAttribute('aria-describedby', id + '-loi');
    return h('div', { class: 'truong' },
      h('label', { for: id }, nhan, tuyChon.batBuoc ? h('span', { class: 'bat-buoc', 'aria-hidden': 'true' }, ' *') : null),
      oNhap, tuyChon.ghiChu ? h('div', { class: 'phu nho', text: tuyChon.ghiChu }) : null, loi);
  }
  function datLoi(oNhap, thongDiep) {
    var l = document.getElementById(oNhap.id + '-loi');
    if (l) l.textContent = thongDiep || '';
    if (thongDiep) oNhap.setAttribute('aria-invalid', 'true'); else oNhap.removeAttribute('aria-invalid');
  }
  function trangThaiTrong(tieu, noiDung, nut) {
    return h('div', { class: 'the trang-thai' }, h('h2', { text: tieu }), noiDung ? h('p', { class: 'phu', text: noiDung }) : null, nut || null);
  }

  /* ---------- Khởi tạo khung ---------- */
  function khoiTao() {
    window.addEventListener('hashchange', khiDoiHash);
    hashTruoc = location.hash;
    MW.ui._daDung = true;
    // Màn hình "Thêm": danh sách các mục phụ (chỉ hiện trên iPhone; máy tính dùng menu trái)
    dangKy({ id: 'them', ten: 'Thêm', bieuTuong: '⋯', vung: 'an', thuTu: 99,
      ve: function (vung) {
        vung.appendChild(tieuDe('Thêm'));
        var dsM = ds('them');
        var ul = h('ul', { class: 'the danh-sach-menu' });
        dsM.forEach(function (m) {
          ul.appendChild(h('li', null, h('a', { href: '#/' + m.id, class: 'dong-menu' },
            h('span', { class: 'nav-bt', 'aria-hidden': 'true' }, veBt(m.id, m.bieuTuong)),
            h('span', { class: 'dong-menu-nd' }, h('strong', { text: m.ten }), m.moTa ? h('span', { class: 'phu nho', text: m.moTa }) : null),
            h('span', { class: 'phu', 'aria-hidden': 'true' }, '›'))));
        });
        vung.appendChild(ul);
        vung.appendChild(h('p', { class: 'phu nho can-giua', text: MW.CFG.TEN + ' · phiên bản ' + MW.CFG.PHIEN_BAN_HIEN_THI }));
        if (MW.pwa && MW.pwa.coBanMoi()) {
          vung.appendChild(h('button', { type: 'button', class: 'nut nut-chinh', onclick: function () { MW.pwa.capNhat(); }, text: 'Cập nhật lên bản mới' }));
        }
      } });
    veDieuHuong();
    veManHinh();
  }

  MW.ui = {
    _daDung: false,
    dangKy: dangKy, danhSach: ds, coManHinh: coManHinh, diDen: diDen, lamMoi: lamMoi,
    manHienTai: function () { return manHienTai; },
    toast: toast, hop: hop, hoi: hoi, thongBao: thongBao, dai: dai, chuDe: chuDe,
    danhDauChuaLuu: danhDauChuaLuu, coFormChuaLuu: coFormChuaLuu,
    tieuDe: tieuDe, truong: truong, datLoi: datLoi, trangThaiTrong: trangThaiTrong,
    khoiTao: khoiTao
  };
})();
