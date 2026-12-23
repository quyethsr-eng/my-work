/* =====================================================================
   MY WORK – 16-settings.js
   Cài đặt (tên, giao diện, nhóm việc, giờ nhắc, bật/tắt nhắc, dữ liệu, phiên bản)
   và trang Hướng dẫn. Cài đặt tự lưu khi thay đổi.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui, yc = function (r) { return MW.db.yc(r); };

  var MAU = [
    { ma: '#1d4ed8', ten: 'Xanh dương' }, { ma: '#15803d', ten: 'Xanh lá' }, { ma: '#b45309', ten: 'Cam' },
    { ma: '#b91c1c', ten: 'Đỏ' }, { ma: '#7e22ce', ten: 'Tím' }, { ma: '#0e7490', ten: 'Lục lam' },
    { ma: '#be185d', ten: 'Hồng' }, { ma: '#475569', ten: 'Xám' }
  ];
  function tenMau(ma) { for (var i = 0; i < MAU.length; i++) if (MAU[i].ma === ma) return MAU[i].ten; return ''; }

  function luu(khoa, giaTri, thongBao) {
    return MW.caiDat.set(khoa, giaTri).then(function () {
      ui.toast(thongBao || 'Đã lưu');
      MW.bus.emit('caiDatDoi', khoa);
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu cài đặt'), { loai: 'loi' }); });
  }
  function the(tieu, mota) {
    return h('section', { class: 'the' }, h('h2', { text: tieu }), mota ? h('p', { class: 'phu nho', text: mota }) : null);
  }
  function oBat(nhan, daBat, khiDoi) {
    var cb = h('input', { type: 'checkbox', checked: daBat, onchange: function () { khiDoi(cb.checked); } });
    return h('label', { class: 'dong-bat' }, cb, h('span', { text: nhan }));
  }
  function oSo(id, gt, min, max, khiDoi) {
    var o = h('input', { type: 'number', id: id, inputmode: 'numeric', min: String(min), max: String(max), step: '1', value: String(gt), class: 'o-nhap o-so' });
    o.addEventListener('change', function () {
      var v = o.value.trim();
      if (!/^\d+$/.test(v) || +v < min || +v > max) { ui.datLoi(o, 'Nhập số nguyên từ ' + min + ' đến ' + max + '.'); return; }
      ui.datLoi(o, ''); khiDoi(+v);
    });
    return o;
  }
  function selMau(chon) {
    var s = h('select', { class: 'o-nhap', 'aria-label': 'Màu nhóm' });
    MAU.forEach(function (m) { s.appendChild(h('option', { value: m.ma, selected: m.ma === chon, text: m.ten })); });
    return s;
  }

  /* ---------- Nhóm việc ---------- */
  function kiemTenNhom(ten, ds, boQuaId) {
    ten = (ten || '').trim();
    if (!ten) return 'Hãy nhập tên nhóm.';
    if (ten.length > 60) return 'Tên nhóm tối đa 60 ký tự.';
    var k = MW.chuanHoaTim(ten);
    for (var i = 0; i < ds.length; i++) if (ds[i].id !== boQuaId && MW.chuanHoaTim(ds[i].ten) === k) return 'Đã có nhóm tên này.';
    return '';
  }
  function layNhom() {
    return Promise.all([MW.db.layTatCa('taskGroups'), MW.db.layTatCa('tasks')]).then(function (kq) {
      var ds = kq[0].sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0) || String(a.ten).localeCompare(String(b.ten), 'vi'); });
      var dem = {}, demRac = {};
      kq[1].forEach(function (t) {
        if (!t.nhomId) return;
        dem[t.nhomId] = (dem[t.nhomId] || 0) + 1;
        if (t.daXoa === 1) demRac[t.nhomId] = (demRac[t.nhomId] || 0) + 1;
      });
      return { ds: ds, dem: dem, demRac: demRac };
    });
  }

  function veNhom(hop) {
    MW.xoaCon(hop);
    hop.appendChild(h('p', { class: 'phu', text: 'Đang tải…' }));
    return layNhom().then(function (d) {
      MW.xoaCon(hop);
      if (!d.ds.length) hop.appendChild(h('p', { class: 'phu', text: 'Chưa có nhóm nào. Việc không thuộc nhóm nào hiện là "Chưa phân nhóm". Hãy thêm nhóm ở ô bên dưới.' }));
      var ul = h('ul', { class: 'ds-nhom' });
      d.ds.forEach(function (g, i) {
        var sl = d.dem[g.id] || 0;
        ul.appendChild(h('li', { class: 'dong-nhom' },
          h('span', { class: 'cham-mau', style: 'background:' + (g.mau || '#475569'), 'aria-hidden': 'true' }),
          h('span', { class: 'ten-nhom' }, h('strong', { text: g.ten }), h('span', { class: 'phu nho', text: (tenMau(g.mau) ? tenMau(g.mau) + ' · ' : '') + sl + ' việc' })),
          h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Chuyển nhóm ' + g.ten + ' lên', disabled: i === 0, onclick: function () { doiCho(d.ds, i, -1, hop); } }, '↑'),
          h('button', { type: 'button', class: 'nut nut-vuong', 'aria-label': 'Chuyển nhóm ' + g.ten + ' xuống', disabled: i === d.ds.length - 1, onclick: function () { doiCho(d.ds, i, 1, hop); } }, '↓'),
          h('button', { type: 'button', class: 'nut', onclick: function () { suaNhom(g, d, hop); }, text: 'Sửa' }),
          h('button', { type: 'button', class: 'nut nut-nguy-vien', onclick: function () { xoaNhom(g, d, hop); }, text: 'Xóa' })));
      });
      hop.appendChild(ul);

      var ten = h('input', { type: 'text', class: 'o-nhap', maxlength: '60', autocomplete: 'off', placeholder: 'Ví dụ: Đoàn – Hội' });
      var mau = selMau(MAU[d.ds.length % MAU.length].ma);
      var them = function () {
        var loi = kiemTenNhom(ten.value, d.ds, null);
        ui.datLoi(ten, loi);
        if (loi) { ten.focus(); return; }
        var thuTu = d.ds.reduce(function (m, g) { return Math.max(m, g.thuTu || 0); }, 0) + 1;
        var bg = { id: MW.taoId(), ten: ten.value.trim(), mau: mau.value, thuTu: thuTu, ngayTao: Date.now(), ngayCapNhat: Date.now() };
        MW.db.them('taskGroups', bg).then(function () { ui.toast('Đã thêm nhóm "' + bg.ten + '"'); return veNhom(hop); })
          .catch(function (e) { ui.toast(MW.loiChu(e, 'Thêm nhóm'), { loai: 'loi' }); });
      };
      ten.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); them(); } });
      hop.appendChild(h('div', { class: 'hang-them' },
        ui.truong('Tên nhóm mới', ten), ui.truong('Màu', mau),
        h('button', { type: 'button', class: 'nut nut-chinh', onclick: them, text: 'Thêm nhóm' })));
    }).catch(function (e) {
      MW.xoaCon(hop);
      hop.appendChild(h('p', { class: 'loi-dong', role: 'alert', text: MW.loiChu(e, 'Đọc danh sách nhóm') }));
    });
  }

  function doiCho(ds, i, huong, hop) {
    var j = i + huong;
    if (j < 0 || j >= ds.length) return;
    var mang = ds.slice();
    var t = mang[i]; mang[i] = mang[j]; mang[j] = t;
    MW.db.giaoDich('taskGroups', 'readwrite', function (s) {
      return Promise.all(mang.map(function (g, k) { g.thuTu = k + 1; g.ngayCapNhat = Date.now(); return yc(s.taskGroups.put(g)); }));
    }).then(function () { return veNhom(hop); })
      .catch(function (e) { ui.toast(MW.loiChu(e, 'Đổi thứ tự nhóm'), { loai: 'loi' }); });
  }

  function suaNhom(g, d, hop) {
    var ten = h('input', { type: 'text', class: 'o-nhap', maxlength: '60', value: g.ten, autocomplete: 'off' });
    var mau = selMau(g.mau);
    var nd = h('div', null, ui.truong('Tên nhóm', ten, { batBuoc: true }), ui.truong('Màu', mau));
    ten.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = document.querySelector('.hop .nut-chinh'); if (b) b.click(); } });
    ui.hop({ tieuDe: 'Sửa nhóm', noiDung: nd, macDinh: 'luu',
      nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'luu', ten: 'Lưu', loai: 'chinh' }],
      kiem: function (ma) {
        if (ma !== 'luu') return true;
        var loi = kiemTenNhom(ten.value, d.ds, g.id);
        ui.datLoi(ten, loi);
        return !loi;
      } }).then(function (ma) {
      if (ma !== 'luu') return;
      var bg = Object.assign({}, g, { ten: ten.value.trim(), mau: mau.value, ngayCapNhat: Date.now() });
      return MW.db.ghi('taskGroups', bg).then(function () { ui.toast('Đã lưu nhóm'); return veNhom(hop); });
    }).catch(function (e) { ui.toast(MW.loiChu(e, 'Sửa nhóm'), { loai: 'loi' }); });
  }

  function xoaNhom(g, d, hop) {
    var sl = d.dem[g.id] || 0;
    var loiBao = function (e) { ui.toast(MW.loiChu(e, 'Xóa nhóm'), { loai: 'loi' }); };
    if (!sl) {
      ui.hoi({ tieuDe: 'Xóa nhóm "' + g.ten + '"?', noiDung: 'Nhóm này chưa có việc nào.', nutXacNhan: 'Xóa nhóm', nguyHiem: true }).then(function (co) {
        if (!co) return;
        return MW.db.xoa('taskGroups', g.id).then(function () { ui.toast('Đã xóa nhóm'); return veNhom(hop); });
      }).catch(loiBao);
      return;
    }
    var sel = h('select', { class: 'o-nhap', id: 'nhom-nhan' });
    sel.appendChild(h('option', { value: '', text: 'Chưa phân nhóm' }));
    d.ds.forEach(function (x) { if (x.id !== g.id) sel.appendChild(h('option', { value: x.id, text: x.ten })); });
    var rac = d.demRac[g.id] || 0;
    var nd = h('div', null,
      h('p', { text: 'Nhóm "' + g.ten + '" đang có ' + sl + ' việc' + (rac ? ' (trong đó ' + rac + ' việc đang ở thùng rác)' : '') + '. Hãy chọn nơi nhận các việc này; không việc nào bị xóa.' }),
      ui.truong('Chuyển các việc sang', sel));
    ui.hop({ tieuDe: 'Xóa nhóm "' + g.ten + '"', noiDung: nd, macDinh: 'huy',
      nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'xoa', ten: 'Chuyển việc và xóa nhóm', loai: 'nguy' }] }).then(function (ma) {
      if (ma !== 'xoa') return;
      var dich = sel.value || null;
      var tenDich = dich ? (d.ds.filter(function (x) { return x.id === dich; })[0] || {}).ten : 'Chưa phân nhóm';
      // Một giao dịch: đổi nhóm các việc + ghi lịch sử + xóa nhóm. Lỗi thì không đổi gì.
      return MW.db.giaoDich(['taskGroups', 'tasks', 'taskHistory'], 'readwrite', function (s) {
        return yc(s.tasks.index('nhomId').getAll(g.id)).then(function (dsViec) {
          var luc = Date.now();
          return Promise.all(dsViec.map(function (t) {
            t.nhomId = dich; t.ngayCapNhat = luc;
            return yc(s.tasks.put(t)).then(function () {
              return yc(s.taskHistory.add({ id: MW.taoId(), taskId: t.id, luc: luc, loai: 'sua', truong: 'nhomId',
                cu: g.ten, moi: tenDich, ghiChu: 'Xóa nhóm "' + g.ten + '"' }));
            });
          }));
        }).then(function () { return yc(s.taskGroups.delete(g.id)); });
      }).then(function () { ui.toast('Đã chuyển ' + sl + ' việc sang "' + tenDich + '" và xóa nhóm'); return veNhom(hop); });
    }).catch(loiBao);
  }

  /* ---------- Xóa dữ liệu ---------- */
  var TEN_KHO = { tasks: 'Công việc', taskGroups: 'Nhóm việc', taskHistory: 'Dòng lịch sử', events: 'Sự kiện',
    memorableDays: 'Ngày đáng nhớ', notifications: 'Thông báo', reminders: 'Mốc nhắc đã phát', recurringRules: 'Quy tắc lặp', attachments: 'Tệp đính kèm' };
  var KHO_HIEN = ['tasks', 'taskGroups', 'taskHistory', 'events', 'memorableDays', 'notifications', 'reminders', 'attachments'];

  function xacNhanXoaTatCa(tk) {
    var tong = 0; Object.keys(tk).forEach(function (k) { if (k !== 'settings') tong += tk[k]; });
    var o = h('input', { type: 'text', class: 'o-nhap', autocomplete: 'off', 'aria-label': 'Gõ XOA để xác nhận', 'data-khong-gn': '1', placeholder: 'Gõ XOA' });
    var ds = h('ul', { class: 'ds-dem' });
    KHO_HIEN.forEach(function (k) { if (tk[k]) ds.appendChild(h('li', { text: TEN_KHO[k] + ': ' + MW.soHienThi(tk[k]) })); });
    var nd = h('div', null,
      h('p', { text: 'Sẽ xóa vĩnh viễn toàn bộ dữ liệu MY WORK trên thiết bị này (' + MW.soHienThi(tong) + ' bản ghi) và cài đặt. Không thể hoàn tác.' }),
      tong ? ds : null,
      h('p', { class: 'phu nho', text: 'Dữ liệu của phần mềm khác trên cùng tên miền (ví dụ MY MONEY) không bị đụng tới.' }),
      MW.ui.coManHinh('sao-luu') ? null : h('p', { class: 'canh-bao', text: 'Chú ý: bản này chưa có chức năng xuất sao lưu, nên dữ liệu bị xóa sẽ không lấy lại được.' }),
      ui.truong('Gõ XOA để xác nhận', o));
    return ui.hop({ tieuDe: 'Xóa toàn bộ dữ liệu MY WORK?', noiDung: nd, macDinh: 'huy',
      nut: [{ ma: 'huy', ten: 'Hủy' }, { ma: 'xoa', ten: 'Xóa toàn bộ', loai: 'nguy' }],
      khiMo: function (nut) {
        nut.xoa.disabled = true;
        o.addEventListener('input', function () { nut.xoa.disabled = MW.chuanHoaTim(o.value) !== 'xoa'; });
      } }).then(function (ma) { return ma === 'xoa'; });
  }

  /* ---------- Thông báo trình duyệt (v1.1) ---------- */
  function veThongBaoTrinhDuyet(hop) {
    var TB = MW.thongBaoHT;
    function ve() {
      MW.xoaCon(hop);
      var q = TB.quyen();
      if (q === 'khong-ho-tro') {
        hop.appendChild(h('p', { id: 'tb-trang-thai', text: 'Trạng thái: Không hỗ trợ' }));
        hop.appendChild(h('p', { class: 'phu nho', text: 'Trình duyệt này không hỗ trợ thông báo hệ thống cho MY WORK (iPhone chỉ hỗ trợ khi đã cài lên màn hình chính, iOS 16.4 trở lên). Nhắc vẫn hiện trong ứng dụng khi đang mở. Dùng Xuất ra ngoài → Lịch (.ics) để Lịch iPhone tự báo.' }));
        return;
      }
      var bat = TB.dangBat();
      var nhan = q === 'granted' ? 'Đã cho phép' : q === 'denied' ? 'Bị chặn' : 'Chưa cấp quyền';
      hop.appendChild(h('p', { id: 'tb-trang-thai', text: 'Trạng thái: ' + nhan + (q === 'granted' ? (bat ? ' · đang bật' : ' · đang tắt') : '') }));
      if (q === 'denied') {
        hop.appendChild(h('p', { class: 'canh-bao', text: 'Trình duyệt đang chặn thông báo của MY WORK. Để bật lại: bấm biểu tượng ổ khóa cạnh thanh địa chỉ → Thông báo → Cho phép (trên iPhone: Cài đặt → Thông báo → MY WORK), rồi quay lại đây.' }));
      } else {
        var nutBat = h('button', { type: 'button', class: 'nut nut-chinh', id: 'tb-bat', text: q === 'granted' ? (bat ? 'Đã bật' : 'Bật thông báo') : 'Bật thông báo', disabled: q === 'granted' && bat, onclick: function () {
          // Xin quyền ngay trong thao tác bấm nút (không hỏi lúc mở trang)
          TB.xinQuyen().then(function (kq) {
            if (kq === 'granted') return MW.caiDat.set('thongBaoTrinhDuyet', { bat: true }).then(function () { ui.toast('Đã bật thông báo hệ thống'); MW.bus.emit('caiDatDoi', 'thongBaoTrinhDuyet'); });
            ui.toast(kq === 'denied' ? 'Trình duyệt đã chặn thông báo.' : 'Chưa được cấp quyền thông báo.');
          }).catch(function (e) { ui.toast(MW.loiChu(e, 'Bật thông báo'), { loai: 'loi' }); }).then(ve);
        } });
        hop.appendChild(h('div', { class: 'hang-nut' }, nutBat));
        if (q === 'granted') {
          hop.appendChild(oBat('Gửi thông báo khi ứng dụng ở nền', bat, function (b) {
            MW.caiDat.set('thongBaoTrinhDuyet', { bat: b }).then(function () { ui.toast(b ? 'Đã bật' : 'Đã tắt'); MW.bus.emit('caiDatDoi', 'thongBaoTrinhDuyet'); })
              .catch(function (e) { ui.toast(MW.loiChu(e, 'Lưu cài đặt'), { loai: 'loi' }); }).then(ve);
          }));
          hop.appendChild(h('div', { class: 'hang-nut' }, h('button', { type: 'button', class: 'nut', id: 'tb-gui-thu', text: 'Gửi thử', onclick: function () {
            TB.guiThu().then(function () { ui.toast('Đã gửi thử. Nếu không thấy, kiểm tra cài đặt thông báo của trình duyệt.'); })
              .catch(function (e) { ui.toast(MW.loiChu(e, 'Gửi thử'), { loai: 'loi' }); });
          } })));
        }
      }
      hop.appendChild(h('p', { class: 'phu nho', text: 'Chỉ gửi khi ứng dụng còn chạy nhưng đang ẩn (tab nền, cửa sổ thu nhỏ); khi đang xem thì chỉ có thông báo trong ứng dụng. Gộp thành một thông báo mỗi lần. Không bảo đảm đúng giờ, và không nhắc được khi đã đóng hẳn ứng dụng; dùng Xuất ra ngoài → Lịch (.ics) để iPhone tự báo.' }));
    }
    ve();
  }

  /* ---------- Màn hình Cài đặt ---------- */
  function veCaiDat(vung) {
    vung.appendChild(ui.tieuDe('Cài đặt', { quayLai: 'them' }));
    var goc = h('div', { class: 'luoi-the' });
    vung.appendChild(goc);
    return MW.caiDat.tai().then(function () {
      /* Chung */
      var tCh = the('Chung');
      var ten = h('input', { type: 'text', class: 'o-nhap', id: 'cd-ten', maxlength: '60', autocomplete: 'off', value: MW.caiDat.get('tenHienThi') });
      ten.addEventListener('change', function () {
        var v = ten.value.trim();
        if (v.length > 60) { ui.datLoi(ten, 'Tên tối đa 60 ký tự.'); return; }
        ui.datLoi(ten, ''); ten.value = v; luu('tenHienThi', v);
      });
      tCh.appendChild(ui.truong('Tên hiển thị', ten, { ghiChu: 'Chỉ dùng để chào ở màn hình Tổng quan; không gửi đi đâu.' }));
      var cdNow = MW.caiDat.get('chuDe') || ui.chuDe.hienTai();
      var rd = function (gt, nhan) {
        var r = h('input', { type: 'radio', name: 'chude', value: gt, checked: cdNow === gt, onchange: function () {
          if (!r.checked) return; ui.chuDe.dat(gt); luu('chuDe', gt, 'Đã đổi giao diện'); } });
        return h('label', { class: 'dong-bat' }, r, h('span', { text: nhan }));
      };
      tCh.appendChild(h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Giao diện' }), rd('sang', '☀ Sáng'), rd('toi', '🌙 Tối')));
      goc.appendChild(tCh);

      /* Nhóm việc */
      var tNh = the('Nhóm việc', 'Nhóm là tùy chọn; việc không thuộc nhóm nào hiện là "Chưa phân nhóm".');
      var hopNhom = h('div'); tNh.appendChild(hopNhom); goc.appendChild(tNh);
      veNhom(hopNhom);

      /* Trạng thái và ưu tiên (v1.2) */
      var tTT = the('Trạng thái và ưu tiên', 'Đổi tên, màu (và thứ tự trạng thái) cho hợp cách gọi của bạn. Cách tính quá hạn, hoàn thành, báo cáo không đổi.');
      var hopTT = h('div', { id: 'dm-hop' }); tTT.appendChild(hopTT); goc.appendChild(tTT);
      MW.danhMuc.veManHinh(hopTT);

      /* Nhắc */
      var tN = the('Nhắc việc', 'Nhắc chỉ hiện trong ứng dụng khi đang mở (chuông và thông báo). Xem mục Hướng dẫn để biết giới hạn.');
      var g = MW.caiDat.get('gioNhac');
      var g1 = h('input', { type: 'time', class: 'o-nhap', id: 'cd-gio1', value: g[0] });
      var g2 = h('input', { type: 'time', class: 'o-nhap', id: 'cd-gio2', value: g[1] });
      var luuGio = function () {
        if (!MW.laGio(g1.value)) { ui.datLoi(g1, 'Hãy nhập giờ hợp lệ.'); return; }
        if (!MW.laGio(g2.value)) { ui.datLoi(g2, 'Hãy nhập giờ hợp lệ.'); return; }
        ui.datLoi(g1, ''); ui.datLoi(g2, '');
        if (g1.value >= g2.value) { ui.datLoi(g2, 'Giờ nhắc thứ hai phải muộn hơn giờ thứ nhất.'); return; }
        luu('gioNhac', [g1.value, g2.value]);
      };
      g1.addEventListener('change', luuGio); g2.addEventListener('change', luuGio);
      tN.appendChild(h('div', { class: 'hang-hai' }, ui.truong('Giờ nhắc thứ nhất', g1), ui.truong('Giờ nhắc thứ hai', g2)));
      var nb = MW.caiDat.get('nhacBat');
      var loaiNhac = [['viecDenHan', 'Việc đến hạn'], ['suKien', 'Sự kiện'], ['ngayDangNho', 'Ngày đáng nhớ'], ['saoLuu', 'Nhắc sao lưu']];
      var fs = h('fieldset', { class: 'nhom-chon' }, h('legend', { text: 'Loại nhắc được bật' }));
      loaiNhac.forEach(function (l) {
        fs.appendChild(oBat(l[1], nb[l[0]] !== false, function (b) {
          var cur = MW.caiDat.get('nhacBat'); cur[l[0]] = b; luu('nhacBat', cur);
        }));
      });
      tN.appendChild(fs);
      tN.appendChild(ui.truong('Việc "sắp đến hạn" tính trong (ngày)', oSo('cd-nguong', MW.caiDat.get('nguongSapDenHan'), 1, 30, function (v) { luu('nguongSapDenHan', v); })));
      tN.appendChild(ui.truong('Nhắc sao lưu sau (ngày chưa sao lưu)', oSo('cd-saoluu', MW.caiDat.get('nhacSaoLuuSauNgay'), 1, 90, function (v) { luu('nhacSaoLuuSauNgay', v); })));
      goc.appendChild(tN);

      /* Nhập bằng giọng nói (v1.4) */
      if (MW.giongNoi) {
        var tGN = the('Nhập bằng giọng nói');
        var hopGN = h('div', { id: 'gn-hop' }); tGN.appendChild(hopGN); goc.appendChild(tGN);
        MW.giongNoi.veCaiDat(hopGN);
      }

      /* Thông báo trình duyệt (v1.1) */
      if (MW.thongBaoHT) {
        var tTB = the('Thông báo trình duyệt');
        var hopTB = h('div', { id: 'tb-hop' });
        tTB.appendChild(hopTB); goc.appendChild(tTB);
        veThongBaoTrinhDuyet(hopTB);
      }

      /* Dung lượng và tệp đính kèm (v1.2) */
      if (MW.dinhKem) {
        var tDL = the('Dung lượng và tệp đính kèm');
        var hopDL = h('div', { id: 'dl-hop' }); tDL.appendChild(hopDL); goc.appendChild(tDL);
        MW.dinhKem.veDungLuong(hopDL);
      }

      /* Dữ liệu */
      var tD = the('Dữ liệu trên thiết bị này', 'Dữ liệu chỉ nằm trên thiết bị đang dùng; không có máy chủ hay đồng bộ. Chuyển sang máy khác bằng tệp sao lưu.');
      var hopTk = h('div', { class: 'phu', text: 'Đang đếm…' });
      tD.appendChild(hopTk);
      var hopBn = h('p', { class: 'phu nho' });
      tD.appendChild(hopBn);
      var nutXoa = h('button', { type: 'button', class: 'nut nut-nguy-vien', text: 'Xóa toàn bộ dữ liệu MY WORK…', onclick: function () {
        MW.db.thongKe().then(xacNhanXoaTatCa).then(function (co) {
          if (!co) return;
          ui.toast('Đang xóa…');
          return MW.db.xoaDuLieuMyWork().then(function () { location.hash = ''; location.reload(); });
        }).catch(function (e) { ui.toast(MW.loiChu(e, 'Xóa dữ liệu'), { loai: 'loi' }); });
      } });
      if (ui.coManHinh('sao-luu')) tD.appendChild(h('p', null, h('a', { class: 'nut', href: '#/sao-luu', text: 'Sao lưu – phục hồi' })));
      tD.appendChild(nutXoa);
      goc.appendChild(tD);
      MW.db.thongKe().then(function (tk) {
        MW.xoaCon(hopTk);
        var ul = h('ul', { class: 'ds-dem' });
        KHO_HIEN.forEach(function (k) { ul.appendChild(h('li', null, h('span', { text: TEN_KHO[k] }), h('strong', { text: MW.soHienThi(tk[k]) }))); });
        hopTk.appendChild(ul);
      }).catch(function (e) { hopTk.textContent = MW.loiChu(e, 'Đếm bản ghi'); });
      var bn = [];
      var p1 = (navigator.storage && navigator.storage.persisted) ? navigator.storage.persisted().then(function (p) {
        bn.push(p ? 'Trình duyệt đã đồng ý giữ dữ liệu lâu dài (vẫn nên sao lưu định kỳ).' : 'Trình duyệt chưa bảo đảm giữ dữ liệu lâu dài; hãy sao lưu định kỳ.');
      }) : Promise.resolve();
      var p2 = (navigator.storage && navigator.storage.estimate) ? navigator.storage.estimate().then(function (e) {
        if (e && e.usage != null) bn.push('Đang dùng khoảng ' + (e.usage / 1048576).toFixed(1).replace('.', ',') + ' MB (chung cho cả tên miền).');
      }) : Promise.resolve();
      Promise.all([p1, p2]).catch(function () { /* bỏ qua */ }).then(function () { hopBn.textContent = bn.join(' '); });

      /* Ứng dụng */
      var tU = the('Ứng dụng');
      var tt = MW.pwa ? MW.pwa.trangThai() : 'chua-ho-tro';
      tU.appendChild(h('p', { text: MW.CFG.TEN + ' phiên bản ' + MW.CFG.PHIEN_BAN_HIEN_THI + ' (' + MW.CFG.PHIEN_BAN + ') · dữ liệu phiên bản ' + MW.CFG.PHIEN_BAN_DU_LIEU }));
      tU.appendChild(h('p', { class: 'phu nho', text: tt === 'san-sang' ? 'Chạy được khi không có mạng: đã sẵn sàng.'
        : tt === 'dang-cai' ? 'Đang chuẩn bị chế độ không cần mạng…'
        : 'Chế độ không cần mạng chỉ hoạt động khi mở qua địa chỉ https của ứng dụng (hoặc localhost).' }));
      if (tt !== 'chua-ho-tro') {
        tU.appendChild(h('button', { type: 'button', class: 'nut', text: 'Kiểm tra bản mới', onclick: function () {
          ui.toast('Đang kiểm tra…');
          MW.pwa.kiemTra().then(function (co) { ui.toast(co ? 'Có bản mới, bấm "Cập nhật".' : 'Bạn đang dùng bản mới nhất.'); });
        } }));
      }
      if (MW.pwa && MW.pwa.coBanMoi()) tU.appendChild(h('button', { type: 'button', class: 'nut nut-chinh', text: 'Cập nhật lên bản mới', onclick: function () { MW.pwa.capNhat(); } }));
      goc.appendChild(tU);
    });
  }

  /* ---------- Hướng dẫn ---------- */
  function muc(tieu, nd) { return h('section', { class: 'the' }, h('h2', { text: tieu }), nd); }
  function dsu(arr, kieu) { return h(kieu || 'ul', { class: 'ds-hd' }, arr.map(function (t) { return h('li', { text: t }); })); }

  function veHuongDan(vung) {
    vung.appendChild(ui.tieuDe('Hướng dẫn', { quayLai: 'them' }));
    var goc = h('div', { class: 'luoi-the' });
    goc.appendChild(muc('Cài lên màn hình chính (nên làm trước khi nhập dữ liệu)', h('div', null,
      h('p', { class: 'dam', text: 'iPhone, iPad (Safari):' }),
      dsu(['Mở địa chỉ của MY WORK bằng Safari.', 'Bấm nút Chia sẻ (hình vuông có mũi tên lên).', 'Chọn "Thêm vào Màn hình chính", rồi bấm Thêm.', 'Từ nay chỉ mở MY WORK bằng biểu tượng vừa tạo.'], 'ol'),
      h('p', { class: 'canh-bao', text: 'Bản mở trong Safari và bản mở từ biểu tượng trên màn hình chính là hai kho dữ liệu riêng, không thấy dữ liệu của nhau.' }),
      h('p', { class: 'dam', text: 'Windows (Chrome, Edge):' }),
      dsu(['Mở địa chỉ của MY WORK.', 'Bấm biểu tượng cài đặt ở cuối thanh địa chỉ, hoặc tìm mục "Cài đặt … làm ứng dụng" trong menu của trình duyệt.'], 'ol'))));
    goc.appendChild(muc('Dữ liệu nằm ở đâu', dsu([
      'Dữ liệu chỉ lưu trên thiết bị đang dùng, không gửi lên máy chủ nào. iPhone và Windows là hai bộ dữ liệu riêng.',
      'Chuyển dữ liệu sang máy khác bằng tệp sao lưu JSON' + (ui.coManHinh('sao-luu') ? ' (mục Sao lưu – phục hồi).' : ' (chức năng này sẽ có ở bước sau của phiên bản 1.0).'),
      'Gỡ ứng dụng hoặc xóa dữ liệu duyệt web của trang sẽ làm mất dữ liệu. Khi mở trong Safari thường, trình duyệt có thể tự dọn dữ liệu của trang không dùng trong thời gian dài. Không có bảo đảm tuyệt đối, hãy sao lưu định kỳ.',
      'MY WORK dùng chung tên miền với phần mềm khác của bạn (ví dụ MY MONEY). Dữ liệu của hai phần mềm được tách riêng, nhưng nếu bạn xóa toàn bộ dữ liệu trang trong cài đặt trình duyệt thì cả hai cùng mất.'])));
    goc.appendChild(muc('Nhắc việc hoạt động thế nào', dsu([
      'Đang mở ứng dụng: nhắc hiện trong ứng dụng (toast và chuông).',
      'Ứng dụng chạy nền (còn sống nhưng đang ẩn): nếu bạn bật ở Cài đặt → Thông báo trình duyệt và đã cấp quyền, ứng dụng gửi MỘT thông báo hệ thống gộp ("Có N nhắc mới"); bấm vào thông báo để mở màn Thông báo. Trình duyệt có thể làm chậm bộ đếm giờ, iPhone thường tạm dừng ứng dụng ngay khi bạn rời đi, nên KHÔNG bảo đảm đúng giờ. Mở lại ứng dụng sẽ có tóm tắt các nhắc đã đến.',
      'Ứng dụng đã đóng: không nhắc được (cần máy chủ đẩy thông báo, MY WORK không dùng). Muốn iPhone tự báo, xuất lịch .ics rồi nhập vào ứng dụng Lịch (mục Xuất ra ngoài).'])));
    goc.appendChild(muc('Xuất CSV và lịch .ics', dsu([
      'Vào: Thêm → Xuất ra ngoài. CSV cho danh sách việc, sự kiện, ngày đáng nhớ; mở bằng Excel (dấu phân cách mặc định là ; đổi sang , được ngay trong màn hình đó).',
      'Xuất đúng danh sách đang lọc: Công việc → Xuất CSV. Xuất việc của một kỳ: Báo cáo → Xuất CSV.',
      'Ô bắt đầu bằng = + - @ được thêm dấu \' phía trước để Excel không chạy thành công thức. Việc trong Thùng rác không được xuất.',
      'Lịch .ics gồm sự kiện và hạn của việc chưa xong, kèm chuông báo theo "nhắc trước". Ngày đáng nhớ không đưa vào. Đưa vào Lịch iPhone: Lưu vào Tệp, mở tệp .ics, bấm "Thêm tất cả"; nhập lại cùng tệp không nhân đôi.',
      'Xuất một chiều: việc đã xong hoặc đã xóa trong MY WORK không tự mất khỏi Lịch iPhone.'])));
    goc.appendChild(muc('Báo cáo', dsu([
      'Vào: Thêm → Báo cáo. Chọn kỳ Ngày, Tuần, Tháng hoặc Năm; bấm ‹ › để đổi kỳ, Nay để về kỳ hiện tại. Xem báo cáo không ghi gì vào dữ liệu.',
      'Việc thuộc kỳ theo hạn gốc (hạn lúc đặt đầu tiên), nên dời hạn không làm việc trễ biến mất khỏi kỳ cũ. Việc không có hạn thì theo ngày tạo.',
      'Tỷ lệ hoàn thành = Hoàn thành ÷ (Tổng − Hủy bỏ). Trễ hạn gồm việc xong sau hạn gốc và việc chưa xong mà hạn gốc đã qua; Hủy bỏ và Tạm hoãn không tính trễ.',
      'Bốn biểu đồ: theo trạng thái, theo nhóm, theo mức ưu tiên, đúng hạn / trễ hạn. Mỗi biểu đồ có bảng số bên dưới.',
      'Nếu bạn đã đổi tên trạng thái hoặc ưu tiên (Cài đặt → Trạng thái và ưu tiên), các câu giải thích trong phần này vẫn dùng tên mặc định (Chưa bắt đầu, Hoàn thành, Hủy bỏ…).'])));
    goc.appendChild(muc('Trạng thái và ưu tiên', dsu([
      'Vào: Thêm → Cài đặt → Trạng thái và ưu tiên. Bấm Sửa để đổi tên (tối đa 24 ký tự, không trùng) và chọn một trong 10 màu; trạng thái có thể đổi thứ tự bằng ↑ ↓.',
      'Ưu tiên chỉ đổi tên và màu; thứ tự Thấp → Khẩn cấp giữ nguyên vì là mức độ. Không thêm, xóa, ẩn mục nào.',
      'Chỉ đổi cách hiển thị: việc đã lưu không bị sửa; lịch sử và tệp CSV luôn dùng tên hiện hành. Tùy chỉnh đi theo tệp sao lưu. Khôi phục mặc định có xác nhận.'])));
    goc.appendChild(muc('Ngày âm lịch và ngày giỗ', dsu([
      'Vào: Ngày đáng nhớ → Thêm. Chọn Lịch: Âm lịch rồi nhập ngày, tháng âm. Loại "Ngày giỗ" tự gợi ý âm lịch. Các nút Tết, Rằm, Giỗ Tổ... chỉ điền sẵn vào mẫu, bạn bấm Lưu mới lưu.',
      'Âm lịch tính theo giờ Việt Nam (UTC+7), không đổi theo múi giờ thiết bị; hỗ trợ ngày dương từ 1900 đến 2100. Ngày dương kế tiếp hiện ngay trong mẫu, danh sách, Lịch, Tổng quan và nhắc.',
      'Tháng nhuận: ngày âm luôn tính vào tháng thường có số đó (ví dụ 15/6 ÂL luôn là tháng 6 thường, bỏ qua tháng 6 nhuận). Tháng âm chỉ có 29 ngày thì ngày 30 được tính vào ngày 29.',
      'Một ngày âm có thể rơi hai lần hoặc không lần nào trong một năm dương; Lịch hiện đúng từng lần. Năm gốc là NĂM ÂM LỊCH (số lần giỗ, tuổi, số năm tính theo năm âm).',
      'Lưu ý: tệp sao lưu tạo từ phiên bản này không nhập được vào MY WORK 1.1 (bản cũ sẽ từ chối, báo tạo bởi bản mới hơn).'])));
    goc.appendChild(muc('Tệp đính kèm của việc', dsu([
      'Mở một việc → mục Chi tiết → Tệp đính kèm → Thêm tệp. iPhone cho chọn Thư viện ảnh, Chụp ảnh hoặc ứng dụng Tệp. Việc mới: tệp được giữ tạm và chỉ ghi khi bấm Lưu; bỏ form thì không để lại tệp.',
      'Nhận ảnh (jpg, png, gif, webp, heic), pdf, txt, csv, Word, Excel, PowerPoint. Không nhận html, svg, xml, js, exe và các loại khác (an toàn vì MY WORK chung tên miền với phần mềm khác).',
      'Giới hạn: 5 MB mỗi tệp, 10 tệp mỗi việc, 30 MB toàn máy (từ 20 MB có cảnh báo). Ảnh tự thu nhỏ còn tối đa 1600 px và nén JPEG trước khi lưu; app báo kích thước trước và sau.',
      'Ảnh: bấm Xem để xem ngay trong ứng dụng. Tệp khác: Chia sẻ / Lưu (iPhone: bảng chia sẻ, chọn Lưu vào Tệp; Windows: tải xuống).',
      'Xóa một tệp là xóa hẳn (không qua Thùng rác) và có ghi vào lịch sử việc. Việc vào Thùng rác thì giữ tệp; xóa hẳn việc thì tệp bị xóa theo. Việc định kỳ: lượt mới không mang tệp của lượt trước.',
      'Sao lưu: tệp sao lưu JSON GỒM tệp đính kèm (tệp lớn hơn nhiều; từ khoảng 20 MB app cảnh báo và có nút "Không kèm tệp đính kèm"). Phục hồi Gộp thêm tệp mới và giữ tệp trong máy; Thay thế khôi phục đúng như trong tệp và nói rõ số tệp sẽ mất. Tệp sao lưu "không kèm" thì giữ nguyên tệp đính kèm của việc còn tồn tại. Cài đặt → Dung lượng và tệp đính kèm cho biết tổng, mức trình duyệt và tệp lớn nhất. Gỡ ứng dụng hoặc xóa dữ liệu trình duyệt sẽ mất tệp: hãy sao lưu định kỳ.'])));
    goc.appendChild(muc('Việc định kỳ (lặp lại)', dsu([
      'Tạo việc lặp: Công việc → Thêm việc → nhập Hạn → mục Chi tiết → Lặp lại. Việc vừa tạo là lượt đầu tiên.',
      'Việc mới của mỗi lượt chỉ được tạo khi đến ngày của lượt, vào lúc bạn mở ứng dụng (hoặc đang mở khi qua nửa đêm). Ứng dụng không tạo việc khi đã đóng.',
      'Nếu lâu ngày không mở, ứng dụng hỏi: Tạo bù (tối đa 31 lượt gần nhất), Bỏ qua hoặc Để sau.',
      'Tạm dừng rồi Tiếp tục: các lượt trong thời gian dừng bị bỏ qua. Kết thúc: ngừng tạo việc mới. Xóa quy tắc: không xóa các việc đã tạo.',
      'Sửa quy tắc chỉ ảnh hưởng các lượt tạo sau. Nếu dùng MY WORK trên hai máy và nhập tệp sao lưu ở chế độ Gộp, lượt trùng (cùng quy tắc, cùng ngày) được bỏ qua; nên chọn một máy chính để chạy việc định kỳ.',
      'Vào: Thêm → Việc định kỳ.'])));
    goc.appendChild(muc('Mẹo: đặt lời nhắc lặp trong ứng dụng Lời nhắc của iPhone', dsu([
      'Mở ứng dụng Lời nhắc có sẵn của iPhone, tạo lời nhắc "Mở MY WORK xem việc hôm nay".', 'Đặt giờ 11:00, chọn Lặp lại: Hằng ngày.', 'Tạo thêm một lời nhắc nữa lúc 16:00.'], 'ol')));
    vung.appendChild(goc);
  }

  ui.dangKy({ id: 'cai-dat', ten: 'Cài đặt', bieuTuong: '⚙', vung: 'them', thuTu: 40, moTa: 'Tên, giao diện, nhóm việc, giờ nhắc, dữ liệu', ve: veCaiDat });
  ui.dangKy({ id: 'huong-dan', ten: 'Hướng dẫn', bieuTuong: '?', vung: 'them', thuTu: 50, moTa: 'Cài lên màn hình chính, lưu ý dữ liệu và nhắc việc', ve: veHuongDan });
})();
