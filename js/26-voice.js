/* =====================================================================
   MY WORK – 26-voice.js  (v1.4.0, YC-20261223-04, luồng 1)
   Nhập bằng giọng nói cho ô chữ một dòng và nhiều dòng.
   - Dùng Web Speech API có sẵn trong trình duyệt (vi-VN). Không thư viện, không CDN, không khóa API.
   - Lời nói CÓ THỂ được trình duyệt gửi tới dịch vụ nhận dạng của hãng (Google, Apple, Microsoft).
     MY WORK không ghi âm, không lưu âm thanh, không lưu lời nói; chữ nhận về chỉ nằm trong ô.
   - Tắt mặc định. Cài đặt theo thiết bị: localStorage "mywork_giongnoi", KHÔNG nằm trong tệp sao lưu.
   - Chưa bật hoặc trình duyệt không hỗ trợ: không có nút nào (không có nút chết).
   - iPhone đã cài lên màn hình chính: chỉ hiện nút sau khi "Thử micro" ở Cài đặt thành công.
   - Điền vào ô như gõ tay: phát sự kiện input/change; chỉ ghi dữ liệu khi người dùng bấm Lưu như thường lệ.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h, ui = MW.ui;

  var KHOA = 'mywork_giongnoi';
  var NGON_NGU = 'vi-VN';
  var IM_LANG_DAU_MS = 5000;     // chờ lời nói đầu tiên
  var IM_LANG_SAU_MS = 3000;     // im lặng sau lần nhận chữ cuối thì dừng
  var TOI_DA_MS = 60000;         // mỗi lần nghe tối đa

  /* ---------- Cài đặt theo thiết bị ---------- */
  function doc() { try { return JSON.parse(localStorage.getItem(KHOA) || '{}') || {}; } catch (_) { return {}; } }
  function ghi(o) { try { localStorage.setItem(KHOA, JSON.stringify(o)); return true; } catch (_) { return false; } }
  function dat(k, v) { var o = doc(); o[k] = v; return ghi(o); }

  function ctor() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }
  function hoTro() { return !!ctor(); }
  function laIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function laManHinhChinh() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function canThuTruoc() { return laIOS() && laManHinhChinh(); }
  function dangBat() { return doc().bat === 1; }
  function choPhepNut() { return hoTro() && dangBat() && (!canThuTruoc() || doc().thu === 'ok'); }

  // Chế độ cục bộ (Chrome/Edge mới), chỉ dùng khi người dùng chọn (mặc định tắt vì thường kém chính xác hơn dịch vụ trực tuyến): hỏi một lần lúc nạp để lúc bấm nút gọi start() ngay, không chờ
  var cucBoCoSan = false;
  (function () {
    var C = ctor();
    try {
      if (C && typeof C.available === 'function') {
        C.available({ langs: [NGON_NGU], processLocally: true }).then(function (kq) { cucBoCoSan = (kq === 'available'); }, function () { /* bỏ qua */ });
      }
    } catch (_) { /* bỏ qua */ }
  })();

  /* ---------- Thông báo lỗi tiếng Việt ---------- */
  function loiChu(ma) {
    switch (ma) {
      case 'no-speech': return 'Không nghe thấy gì. Hãy nói gần micro hơn rồi thử lại.';
      case 'not-allowed': return 'Chưa được cấp quyền dùng micro. Hãy cho phép micro cho MY WORK (Cài đặt của Safari/Chrome/Edge, hoặc biểu tượng ổ khóa cạnh thanh địa chỉ), rồi mở lại ứng dụng.';
      case 'service-not-allowed': return 'Máy chưa cho dùng nhận dạng giọng nói. Trên iPhone hãy bật Siri và Đọc chính tả (Cài đặt › Cài đặt chung › Bàn phím › Bật Đọc chính tả); trên máy tính kiểm tra quyền micro và dịch vụ giọng nói của trình duyệt.';
      case 'network': return 'Cần có mạng để nhận dạng giọng nói. Bạn có thể gõ tay như thường.';
      case 'audio-capture': return 'Không tìm thấy micro trên thiết bị này.';
      case 'language-not-supported': return 'Thiết bị chưa hỗ trợ nhận dạng tiếng Việt.';
      case 'bad-grammar': case 'phrases-not-supported': return 'Dịch vụ giọng nói không khả dụng (mã ' + ma + ').';
      case 'khong-bat-dau': return 'Không bắt đầu nghe được. Hãy thử lại.';
      default: return 'Dịch vụ nhận dạng giọng nói không khả dụng' + (ma ? ' (mã ' + ma + ')' : '') + '. Bạn có thể gõ tay như thường.';
    }
  }

  /* ---------- Một phiên nghe ----------
     o: { khiTam(chuCuoi, chuTam), khiKetThuc({ chu, loi, nghe }) }; trả { dung(), huy(), cheDo } */
  function taoPhien(o) {
    var C = ctor();
    var r = new C();
    var p = { r: r, chuCuoi: '', chuTam: '', loi: '', nghe: false, xong: false, hen: null, henToiDa: null, cheDo: 'qua mạng hoặc do trình duyệt quyết định' };
    r.lang = NGON_NGU; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    if (cucBoCoSan && doc().cucBo === 1) { try { r.processLocally = true; p.cheDo = 'xử lý ngay trên máy'; } catch (_) { /* bỏ qua */ } }
    function datHen(ms) { clearTimeout(p.hen); p.hen = setTimeout(function () { p.dung(); }, ms); }
    p.dung = function () { try { r.stop(); } catch (_) { /* bỏ qua */ } };
    p.huy = function () { try { r.abort(); } catch (_) { /* bỏ qua */ } };
    r.onstart = function () { datHen(IM_LANG_DAU_MS); p.henToiDa = setTimeout(function () { p.dung(); }, TOI_DA_MS); };
    r.onspeechstart = function () { datHen(IM_LANG_SAU_MS + 2000); };
    r.onresult = function (e) {
      var f = '', t = '';
      for (var i = 0; i < e.results.length; i++) {
        var x = e.results[i], s = x[0] ? x[0].transcript : '';
        if (x.isFinal) f += s; else t += s;
      }
      p.chuCuoi = f; p.chuTam = t; p.nghe = !!(f || t);
      datHen(IM_LANG_SAU_MS);
      if (o.khiTam) o.khiTam(f, t);
    };
    r.onerror = function (e) { p.loi = (e && e.error) || 'khong-ro'; };
    r.onend = function () {
      if (p.xong) return; p.xong = true;
      clearTimeout(p.hen); clearTimeout(p.henToiDa);
      var chu = (p.chuCuoi || p.chuTam || '').trim();
      if (o.khiKetThuc) o.khiKetThuc({ chu: chu, loi: p.loi === 'aborted' ? '' : p.loi, nghe: p.nghe });
    };
    p.batDau = function () {
      try { r.start(); }
      catch (_) { p.xong = true; if (o.khiKetThuc) o.khiKetThuc({ chu: '', loi: 'khong-bat-dau', nghe: false }); }
    };
    return p;
  }

  /* ---------- Điền chữ vào ô ---------- */
  var daBaoTuChoi = false;      // quyền micro bị từ chối: báo đúng một lần
  var biChan = false;           // quyền micro bị từ chối: mọi nút mờ đi đến khi mở lại ứng dụng
  var dangNghe = null;          // phiên của một ô đang nghe

  function nhanCuaO(o) {
    var t = '';
    if (o.getAttribute('aria-label')) t = o.getAttribute('aria-label');
    else if (o.id) { var l = document.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(o.id) : o.id) + '"]'); if (l) t = l.textContent; }
    if (!t) t = o.getAttribute('placeholder') || 'ô chữ';
    return t.replace(/\s*\*\s*$/, '').trim();
  }

  function ghepVao(goc, chu) {
    var ins = chu.trim();
    if (goc.laNhieuDong) ins = ins.replace(/\s*xuống dòng\s*/gi, '\n').replace(/\n[ \t]+/g, '\n');
    if (!ins) return { text: goc.truoc + goc.sau, con: goc.truoc.length, cat: false };
    var b = goc.truoc, a = goc.sau;
    if (b && !/\s$/.test(b) && ins.charAt(0) !== '\n') ins = ' ' + ins;
    if (a && !/^\s/.test(a) && !/^[.,;:!?)\]]/.test(a) && ins.charAt(ins.length - 1) !== '\n') ins = ins + ' ';
    var cat = false;
    if (goc.toiDa > 0 && (b.length + ins.length + a.length) > goc.toiDa) {
      ins = ins.slice(0, Math.max(0, goc.toiDa - b.length - a.length)); cat = true;
    }
    return { text: b + ins + a, con: b.length + ins.length, cat: cat };
  }

  function veNut(nut, nghe) {
    nut.classList.toggle('gn-nghe', !!nghe);
    nut.setAttribute('aria-pressed', nghe ? 'true' : 'false');
  }

  function batDauNghe(o, nut, tt) {
    if (!hoTro()) return;
    var s = (o.selectionStart == null) ? o.value.length : o.selectionStart;
    var e = (o.selectionEnd == null) ? s : o.selectionEnd;
    var goc = { truoc: o.value.slice(0, s), sau: o.value.slice(e), toiDa: o.maxLength > 0 ? o.maxLength : 0,
      laNhieuDong: o.tagName === 'TEXTAREA', giaTriDau: o.value };
    var ph = null, cat = false;
    function hienTam(f, t) {
      var kq = ghepVao(goc, f + t);
      if (kq.cat) cat = true;
      o.value = kq.text;
      try { o.setSelectionRange(kq.con, kq.con); } catch (_) { /* bỏ qua */ }
      o.classList.add('gn-tam');
    }
    ph = taoPhien({
      khiTam: hienTam,
      khiKetThuc: function (kq) {
        o.classList.remove('gn-tam');
        veNut(nut, false); tt.hidden = true;
        if (dangNghe === ph) dangNghe = null;
        if (kq.chu) {
          var k = ghepVao(goc, kq.chu);
          o.value = k.text;
          try { o.setSelectionRange(k.con, k.con); } catch (_) { /* bỏ qua */ }
          if (o.value !== goc.giaTriDau) {
            o.dispatchEvent(new Event('input', { bubbles: true }));
            o.dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (k.cat || cat) ui.toast('Đã cắt bớt cho vừa giới hạn ' + goc.toiDa + ' ký tự.');
        } else {
          o.value = goc.giaTriDau;
        }
        if (kq.loi === 'not-allowed' || kq.loi === 'service-not-allowed') {
          if (kq.loi === 'not-allowed') {
            biChan = true; chanTatCa();
            if (!daBaoTuChoi) { daBaoTuChoi = true; ui.toast(loiChu(kq.loi), { loai: 'loi' }); }
          } else ui.toast(loiChu(kq.loi), { loai: 'loi' });
        } else if (kq.loi) {
          ui.toast(loiChu(kq.loi), { loai: 'loi' });
        } else if (!kq.chu) {
          ui.toast(loiChu('no-speech'));
        }
        var tiep = ph.hangDoi; ph.hangDoi = null;
        if (tiep) tiep();
      }
    });
    dangNghe = ph; ph.o = o;
    veNut(nut, true); tt.hidden = false;
    ph.batDau();
  }

  function chanNut(nut) { nut.classList.add('gn-chan'); nut.setAttribute('aria-disabled', 'true'); nut.title = 'Micro đang bị chặn'; }
  function chanTatCa() { var ds = document.querySelectorAll('.gn-nut'); for (var i = 0; i < ds.length; i++) chanNut(ds[i]); }

  function bamNut(o, nut, tt) {
    if (nut.classList.contains('gn-chan')) return;
    if (dangNghe && dangNghe.o === o) { dangNghe.dung(); return; }
    if (dangNghe) {                       // chỉ một ô nghe: dừng ô cũ rồi mới nghe ô này
      var cu = dangNghe;
      cu.hangDoi = function () { batDauNghe(o, nut, tt); };
      cu.dung();
      return;
    }
    batDauNghe(o, nut, tt);
  }

  /* ---------- Gắn / gỡ nút micro ---------- */
  function hopLe(o) {
    if (o.hasAttribute('data-gn') || o.hasAttribute('data-khong-gn')) return false;
    if (o.readOnly || o.disabled || o.hidden) return false;
    if (o.tagName === 'TEXTAREA') return true;
    var kieu = (o.getAttribute('type') || 'text').toLowerCase();
    if (kieu !== 'text' && kieu !== 'search') return false;
    var im = (o.getAttribute('inputmode') || '').toLowerCase();
    if (im === 'numeric' || im === 'decimal' || im === 'tel' || im === 'email' || im === 'url') return false;
    var ac = (o.getAttribute('autocomplete') || '').toLowerCase();
    if (ac === 'one-time-code' || ac.indexOf('password') >= 0) return false;
    return true;
  }

  function gan(o) {
    var boc = h('div', { class: 'gn-boc' });
    var tt = h('div', { class: 'gn-tt', role: 'status', hidden: true, text: 'Đang nghe… nói đi, chạm 🎤 để dừng' });
    var nut = h('button', { type: 'button', class: 'gn-nut', 'aria-pressed': 'false',
      'aria-label': 'Nhập bằng giọng nói: ' + nhanCuaO(o),
      onmousedown: function (e) { e.preventDefault(); },
      onclick: function () { bamNut(o, nut, tt); } }, h('span', { 'aria-hidden': 'true', text: '🎤' }));
    if (biChan) chanNut(nut);
    var coTieuDiem = document.activeElement === o;
    var s = o.selectionStart, e = o.selectionEnd;
    o.parentNode.insertBefore(boc, o);
    boc.appendChild(o); boc.appendChild(nut); boc.appendChild(tt);
    o.classList.add('gn-co'); o.setAttribute('data-gn', '1');
    if (coTieuDiem) { try { o.focus(); if (s != null) o.setSelectionRange(s, e); } catch (_) { /* bỏ qua */ } }
  }

  function go() {
    if (dangNghe) { dangNghe.hangDoi = null; dangNghe.dung(); }
    var ds = document.querySelectorAll('.gn-boc');
    for (var i = 0; i < ds.length; i++) {
      var boc = ds[i], o = boc.querySelector('[data-gn]');
      if (o && boc.parentNode) {
        o.classList.remove('gn-co', 'gn-tam'); o.removeAttribute('data-gn');
        boc.parentNode.insertBefore(o, boc);
      }
      if (boc.parentNode) boc.parentNode.removeChild(boc);
    }
  }

  function quet() {
    if (!choPhepNut()) { if (document.querySelector('.gn-boc')) go(); return; }
    // dọn khung mồ côi (ô đã bị gỡ khỏi khung)
    var boc = document.querySelectorAll('.gn-boc');
    for (var i = 0; i < boc.length; i++) if (!boc[i].querySelector('[data-gn]') && boc[i].parentNode) boc[i].parentNode.removeChild(boc[i]);
    if (dangNghe && dangNghe.o && !dangNghe.o.isConnected) { dangNghe.hangDoi = null; dangNghe.dung(); }
    var ds = document.querySelectorAll('input.o-nhap:not([data-gn]), textarea.o-nhap:not([data-gn])');
    for (var j = 0; j < ds.length; j++) if (ds[j].parentNode && hopLe(ds[j])) gan(ds[j]);
  }

  var henQuet = null;
  function datLichQuet() { clearTimeout(henQuet); henQuet = setTimeout(quet, 40); }
  function khoiTao() {
    if (!window.MutationObserver) return;
    new MutationObserver(datLichQuet).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', function () { if (dangNghe) { dangNghe.hangDoi = null; dangNghe.dung(); } });
    document.addEventListener('visibilitychange', function () { if (document.hidden && dangNghe) { dangNghe.hangDoi = null; dangNghe.dung(); } });
    quet();
  }

  /* ---------- Cài đặt: công tắc, cảnh báo, Thử micro, hướng dẫn ---------- */
  var CANH_BAO = 'Lời nói có thể được gửi tới dịch vụ nhận dạng của trình duyệt (Google, Apple hoặc Microsoft tùy máy). MY WORK không gửi và không lưu âm thanh. Đừng nói thông tin mật.';

  function moiTruong() {
    return (canThuTruoc() ? 'iPhone/iPad, app cài lên màn hình chính' : laIOS() ? 'iPhone/iPad, mở bằng Safari' : 'máy tính hoặc Android, trình duyệt thường');
  }

  function veCaiDat(vung) {
    function ve() {
      MW.xoaCon(vung);
      var hoTroNay = hoTro();
      vung.appendChild(h('p', { class: 'phu nho', text: 'Bấm 🎤 cạnh ô chữ để nói thay vì gõ. Chữ nhận được hiện trong ô như bạn gõ tay, và chỉ được ghi khi bạn bấm Lưu.' }));
      if (!hoTroNay) {
        vung.appendChild(h('p', { class: 'canh-bao', id: 'gn-khong-ho-tro', text: 'Trình duyệt này không hỗ trợ nhận dạng giọng nói, nên MY WORK không hiện nút micro. Xem hướng dẫn dùng micro bàn phím bên dưới.' }));
      } else {
        var cb = h('input', { type: 'checkbox', id: 'gn-bat', checked: dangBat() });
        cb.addEventListener('change', function () {
          if (cb.checked) {
            cb.checked = false;
            ui.hop({ tieuDe: 'Bật nhập bằng giọng nói?', noiDung: h('div', null, h('p', { text: CANH_BAO }),
              h('p', { class: 'phu nho', text: 'Bạn có thể tắt lại bất cứ lúc nào. Cài đặt này chỉ áp dụng cho thiết bị đang dùng.' })),
              nut: [{ ma: 'huy', ten: 'Không bật' }, { ma: 'bat', ten: 'Tôi hiểu, bật', loai: 'chinh' }], macDinh: 'huy' }).then(function (ma) {
              if (ma === 'bat') { dat('bat', 1); ui.toast('Đã bật nhập bằng giọng nói'); quet(); }
              ve();
            });
          } else {
            dat('bat', 0); ui.toast('Đã tắt nhập bằng giọng nói'); quet(); ve();
          }
        });
        vung.appendChild(h('label', { class: 'dong-bat' }, cb, h('span', { text: 'Bật nhập bằng giọng nói' })));
        vung.appendChild(h('p', { class: 'phu nho', text: 'Ngôn ngữ: Tiếng Việt (vi-VN). Độ chính xác do dịch vụ nhận dạng của trình duyệt quyết định; nói chậm, rõ, gần micro sẽ tốt hơn.' }));
        if (cucBoCoSan) {
          var cb2 = h('input', { type: 'checkbox', id: 'gn-cuc-bo', checked: doc().cucBo === 1 });
          cb2.addEventListener('change', function () { dat('cucBo', cb2.checked ? 1 : 0); ui.toast(cb2.checked ? 'Ưu tiên xử lý trên máy' : 'Dùng dịch vụ mặc định của trình duyệt'); });
          vung.appendChild(h('label', { class: 'dong-bat' }, cb2, h('span', { text: 'Ưu tiên xử lý ngay trên máy (riêng tư hơn, thường kém chính xác hơn)' })));
        }
        if (dangBat() && canThuTruoc() && doc().thu !== 'ok') {
          vung.appendChild(h('p', { class: 'canh-bao', id: 'gn-can-thu', text: 'Trên iPhone đã cài lên màn hình chính, nút micro chỉ hiện sau khi bấm "Thử micro" bên dưới và thử thành công.' }));
        }
        vung.appendChild(h('p', { class: 'phu nho', text: 'Khi thử, lời nói cũng có thể được gửi tới dịch vụ nhận dạng của trình duyệt.' }));
        var kq = h('div', { class: 'gn-kq', id: 'gn-kq', role: 'status' });
        var nutThu = h('button', { type: 'button', class: 'nut', id: 'gn-thu', text: 'Thử micro' });
        nutThu.addEventListener('click', function () { thuMicro(nutThu, kq); });
        vung.appendChild(h('div', { class: 'hang-nut' }, nutThu));
        vung.appendChild(kq);
      }
      vung.appendChild(h('p', { class: 'phu nho', id: 'gn-huong-dan', text: 'Cách khác không cần cài đặt này: iPhone bật Đọc chính tả (Cài đặt › Cài đặt chung › Bàn phím › Bật Đọc chính tả) rồi bấm micro trên bàn phím; Windows bấm Win + H. Hai cách này chỉ dùng cho ô chữ, không dùng cho ô ngày, giờ, ô chọn.' }));
    }
    ve();
  }

  var dangThu = null;
  function thuMicro(nut, kq) {
    if (dangThu) { dangThu.dung(); return; }
    if (dangNghe) { dangNghe.hangDoi = null; dangNghe.dung(); }
    MW.xoaCon(kq);
    kq.appendChild(h('p', { text: 'Đang nghe… hãy nói một câu ngắn (ví dụ: "xin chào MY WORK").' }));
    nut.textContent = 'Dừng thử';
    var ph = taoPhien({
      khiTam: function (f, t) {
        MW.xoaCon(kq);
        kq.appendChild(h('p', { text: 'Đang nghe… ' + (f + t) }));
      },
      khiKetThuc: function (r) {
        dangThu = null; nut.textContent = 'Thử micro';
        MW.xoaCon(kq);
        var dong = [];
        if (r.chu) {
          dat('thu', 'ok');
          dong.push(h('p', { class: 'gn-ok', text: 'Kết quả: DÙNG ĐƯỢC trong chế độ này.' }));
          dong.push(h('p', { text: 'Chữ nhận được: "' + r.chu + '"' }));
          quet();
        } else if (r.loi === 'no-speech' || (!r.loi && !r.chu)) {
          dong.push(h('p', { text: 'Chưa nghe thấy gì (mã no-speech). Micro có thể vẫn dùng được; hãy bấm Thử micro và nói to hơn.' }));
        } else {
          dat('thu', 'loi:' + r.loi);
          dong.push(h('p', { class: 'canh-bao', text: 'Kết quả: KHÔNG DÙNG ĐƯỢC trong chế độ này. Mã lỗi: ' + r.loi + '.' }));
          dong.push(h('p', { text: loiChu(r.loi) }));
          quet();
        }
        dong.push(h('p', { class: 'phu nho', text: 'Môi trường: ' + moiTruong() + ' · nhận dạng: ' + (ph.cheDo) + '.' }));
        dong.forEach(function (d) { kq.appendChild(d); });
        if (doc().bat === 1 && canThuTruoc()) {
          var cn = document.getElementById('gn-can-thu');
          if (cn && r.chu) cn.parentNode.removeChild(cn);
        }
      }
    });
    dangThu = ph;
    ph.batDau();
  }

  MW.giongNoi = {
    veCaiDat: veCaiDat, quet: quet, khoiTao: khoiTao,
    hoTro: hoTro, dangBat: dangBat, choPhepNut: choPhepNut, loiChu: loiChu,
    KHOA: KHOA
  };
})();
