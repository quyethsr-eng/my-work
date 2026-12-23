/* =====================================================================
   MY WORK – 21-attach.js  (v1.2, luồng 3)
   Tệp đính kèm của CÔNG VIỆC (YC-20261223-01 mục 0a, 4.2, NT35, NT36, NT39).
   - Lưu Blob vào kho "attachments" (khóa id, chỉ mục taskId). Không đổi phiên bản CSDL.
   - Loại tệp theo BẢNG CỐ ĐỊNH theo đuôi; từ chối html, svg, xml, js, exe và mọi loại khác.
   - Ảnh: kiểm byte đầu + giải mã thử (không phải ảnh thật thì từ chối), tự thu nhỏ ≤ 1600 px, JPEG 0,8.
   - Giới hạn ở MỘT chỗ: MW.CFG.DINH_KEM. 1 MB = 1.048.576 byte.
   - Một giao dịch ghi tệp + dòng lịch sử; đọc lại so kích thước; lỗi thì không để bản ghi dở.
   - Việc mới chưa lưu: tệp giữ trong bộ nhớ, ghi cùng giao dịch tạo việc (ghiVao).
   - Xóa tệp: hỏi xác nhận, xóa hẳn (không qua Thùng rác). Xóa hẳn việc: xóa tệp theo (xoaTheoViec).
   Sao lưu/phục hồi có tệp đính kèm: 15-backup.js (luồng 4). Màn Dung lượng: veDungLuong.
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW, h = MW.h;
  var CFG = MW.CFG, G = CFG.DINH_KEM;
  var yc = function () { return MW.db.yc.apply(null, arguments); };

  /* ---------- Bảng loại tệp (đuôi -> kiểu lưu, nhóm) ---------- */
  var LOAI = {
    jpg: ['image/jpeg', 'anh'], jpeg: ['image/jpeg', 'anh'], png: ['image/png', 'anh'], gif: ['image/gif', 'anh'],
    webp: ['image/webp', 'anh'], heic: ['image/heic', 'anh'], heif: ['image/heif', 'anh'],
    pdf: ['application/pdf', 'pdf'], txt: ['text/plain', 'van'], csv: ['text/csv', 'bang'],
    doc: ['application/msword', 'van'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'van'],
    xls: ['application/vnd.ms-excel', 'bang'],
    xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'bang'],
    ppt: ['application/vnd.ms-powerpoint', 'trinh'],
    pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'trinh']
  };
  var DS_DUOI_NHAN = 'ảnh (jpg, png, gif, webp, heic), pdf, txt, csv, Word, Excel, PowerPoint';
  var BIEU_TUONG = { anh: '🖼', pdf: '📕', van: '📄', bang: '📊', trinh: '📽' };

  /* ---------- Chữ ---------- */
  function dl(n) {
    n = +n || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1).replace('.', ',') + ' KB';
    return (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }
  function mb(n) { var x = n / 1048576; return (x === Math.floor(x) ? String(x) : x.toFixed(1).replace('.', ',')) + ' MB'; }
  // Số kèm đơn vị đủ để phân biệt với giới hạn (tệp 5 MB + 1 byte không được hiện thành "5,0 MB, tối đa 5 MB")
  function dlRoRang(n, gioiHan) {
    var a = dl(n);
    return a === dl(gioiHan) || mb(n) === mb(gioiHan) ? MW.soHienThi(n) + ' byte' : a;
  }
  function loiNguoiDung(msg) { var e = new Error(msg); e.nguoiDung = msg; return e; }
  function thongDiep(e) {
    if (e && e.nguoiDung) return e.nguoiDung;
    if (e && (e.name === 'QuotaExceededError' || (e.inner && e.inner.name === 'QuotaExceededError'))) {
      return 'Bộ nhớ của thiết bị đã đầy nên chưa lưu được tệp. Dữ liệu cũ vẫn còn nguyên. Hãy giải phóng dung lượng rồi thử lại.';
    }
    try { console.error('[MY WORK] tệp đính kèm', e); } catch (_) { /* bỏ qua */ }
    return 'Có lỗi khi ghi tệp, không có gì bị lưu dở. Hãy thử lại.';
  }

  /* ---------- Tên tệp ---------- */
  function lamSachTen(ten) {
    var s = String(ten == null ? '' : ten);
    s = s.split(/[\\/]/).pop();                              // bỏ đường dẫn
    s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
    if (!s) s = 'tep';
    if (s.length > G.TEN_TOI_DA) {
      var d = s.lastIndexOf('.');
      var duoi = d > 0 && s.length - d <= 10 ? s.slice(d) : '';
      s = s.slice(0, G.TEN_TOI_DA - duoi.length) + duoi;
    }
    return s;
  }
  function duoiCua(ten) {
    var d = ten.lastIndexOf('.');
    return d > 0 && d < ten.length - 1 ? ten.slice(d + 1).toLowerCase() : '';
  }
  function doiDuoi(ten, duoiMoi) {
    var d = ten.lastIndexOf('.');
    var goc = d > 0 ? ten.slice(0, d) : ten;
    return goc + '.' + duoiMoi;
  }

  /* ---------- Đọc byte đầu để nhận diện ảnh ---------- */
  function docDau(blob, n) {
    return new Promise(function (ok, loi) {
      var r = new FileReader();
      r.onload = function () { ok(new Uint8Array(r.result)); };
      r.onerror = function () { loi(r.error || new Error('Không đọc được tệp')); };
      r.readAsArrayBuffer(blob.slice(0, n));
    });
  }
  function ascii(b, tu, den) { var s = ''; for (var i = tu; i < den && i < b.length; i++) s += String.fromCharCode(b[i]); return s; }
  function dauAnhDung(duoi, b) {
    switch (duoi) {
      case 'jpg': case 'jpeg': return b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
      case 'png': return b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 4) === 'PNG' && b[4] === 0x0D && b[5] === 0x0A;
      case 'gif': return ascii(b, 0, 4) === 'GIF8';
      case 'webp': return ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP';
      case 'heic': case 'heif': return ascii(b, 4, 8) === 'ftyp';
      default: return false;
    }
  }

  /* ---------- Giải mã và thu nhỏ ảnh ---------- */
  function giaiMaAnh(blob) {
    return new Promise(function (ok, loi) {
      function quaImg() {
        var url = URL.createObjectURL(blob), im = new Image();
        im.onload = function () { var r = { nguon: im, w: im.naturalWidth, h: im.naturalHeight, don: function () { URL.revokeObjectURL(url); } }; ok(r); };
        im.onerror = function () { URL.revokeObjectURL(url); loi(new Error('khong-giai-ma')); };
        im.src = url;
      }
      if (typeof window.createImageBitmap === 'function') {
        window.createImageBitmap(blob).then(function (bm) {
          ok({ nguon: bm, w: bm.width, h: bm.height, don: function () { try { bm.close(); } catch (_) { /* bỏ qua */ } } });
        }, quaImg);
      } else quaImg();
    });
  }
  function veLaiJpeg(gm, canhDai) {
    return new Promise(function (ok, loi) {
      var tiLe = Math.min(1, canhDai / Math.max(gm.w, gm.h));
      var w = Math.max(1, Math.round(gm.w * tiLe)), hh = Math.max(1, Math.round(gm.h * tiLe));
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = hh;
      var cx = cv.getContext('2d');
      if (!cx) { loi(new Error('khong-co-canvas')); return; }
      cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, hh);      // ảnh PNG trong suốt -> nền trắng khi sang JPEG
      cx.drawImage(gm.nguon, 0, 0, w, hh);
      var xong = function (b) { cv.width = 0; cv.height = 0; if (b) ok({ blob: b, w: w, h: hh }); else loi(new Error('khong-nen-duoc')); };
      if (cv.toBlob) cv.toBlob(xong, 'image/jpeg', G.CHAT_LUONG);
      else { try { var u = cv.toDataURL('image/jpeg', G.CHAT_LUONG).split(',')[1]; var bin = atob(u), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); xong(new Blob([a], { type: 'image/jpeg' })); } catch (e) { loi(e); } }
    });
  }

  /* ---------- Xử lý MỘT tệp người dùng chọn -> bản ghi sẵn sàng ghi (chưa có id, taskId) ---------- */
  function xuLyTep(file) {
    var ten = lamSachTen(file && file.name);
    var duoi = duoiCua(ten);
    if (!duoi) return Promise.reject(loiNguoiDung('Tệp không có đuôi tên (ví dụ .pdf) nên không biết là loại gì. Chỉ nhận ' + DS_DUOI_NHAN + '.'));
    var mo = Object.prototype.hasOwnProperty.call(LOAI, duoi) ? LOAI[duoi] : null;
    if (!mo) return Promise.reject(loiNguoiDung('Loại tệp ".' + duoi + '" không được nhận. Chỉ nhận ' + DS_DUOI_NHAN + '.'));
    if (!file.size) return Promise.reject(loiNguoiDung('Tệp trống (0 byte).'));
    var kieu = mo[0], nhom = mo[1];
    var quaLon = function (n) { return loiNguoiDung('Tệp ' + dlRoRang(n, G.TOI_DA_TEP) + ', tối đa ' + mb(G.TOI_DA_TEP) + ' mỗi tệp. Hãy nén tệp hoặc chia nhỏ.'); };

    // Chặn tệp rất lớn trước khi đọc vào bộ nhớ: ảnh được phép lớn hơn vì sẽ thu nhỏ (nhưng không quá GIOI_HAN_DOC_ANH)
    if (nhom !== 'anh' && file.size > G.TOI_DA_TEP) return Promise.reject(quaLon(file.size));
    if (nhom === 'anh' && file.size > G.DOC_ANH_TOI_DA) {
      return Promise.reject(loiNguoiDung('Ảnh ' + dl(file.size) + ' quá lớn để xử lý (tối đa ' + mb(G.DOC_ANH_TOI_DA) + ' trước khi thu nhỏ).'));
    }

    // Sao vào bộ nhớ (không giữ tham chiếu tệp ngoài: iPhone có thể thu hồi tệp tạm)
    return new Promise(function (ok, loi) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { loi(loiNguoiDung('Không đọc được tệp này. Hãy chọn lại.')); };
      r.readAsArrayBuffer(file);
    }).then(function (buf) {
      var goc = new Blob([buf], { type: kieu });
      if (nhom !== 'anh') {
        return { ten: ten, kieu: kieu, blob: goc, kichThuoc: goc.size, daThuNho: false, kichThuocGoc: goc.size, nhom: nhom };
      }
      return docDau(goc, 16).then(function (b) {
        var khongAnh = loiNguoiDung('Tệp có đuôi ảnh (.' + duoi + ') nhưng nội dung không phải ảnh thật.');
        if (!dauAnhDung(duoi, b)) throw khongAnh;
        var laHeic = duoi === 'heic' || duoi === 'heif';
        return giaiMaAnh(goc).then(function (gm) {
          if (!(gm.w >= 1 && gm.h >= 1)) { gm.don(); throw khongAnh; }
          var canhDai = Math.max(gm.w, gm.h);
          var canThu = canhDai > G.ANH_CANH_DAI || goc.size > G.ANH_NGUONG_NEN;
          if (!canThu) { gm.don(); return { ten: ten, kieu: kieu, blob: goc, kichThuoc: goc.size, daThuNho: false, kichThuocGoc: goc.size, nhom: nhom }; }
          return veLaiJpeg(gm, G.ANH_CANH_DAI).then(function (kq) {
            gm.don();
            var nho = canhDai > G.ANH_CANH_DAI;
            if (!nho && kq.blob.size >= goc.size) {          // không cần thu nhỏ và nén không lợi: giữ bản gốc
              if (goc.size > G.TOI_DA_TEP) throw quaLon(goc.size);
              return { ten: ten, kieu: kieu, blob: goc, kichThuoc: goc.size, daThuNho: false, kichThuocGoc: goc.size, nhom: nhom };
            }
            if (kq.blob.size > G.TOI_DA_TEP) throw quaLon(kq.blob.size);
            return { ten: laHeic || duoi !== 'jpg' && duoi !== 'jpeg' ? doiDuoi(ten, 'jpg') : ten, kieu: 'image/jpeg', blob: kq.blob, kichThuoc: kq.blob.size,
              daThuNho: true, kichThuocGoc: goc.size, nhom: nhom };
          }, function (e) {
            gm.don();
            if (e && e.nguoiDung) throw e;
            if (goc.size > G.TOI_DA_TEP) throw loiNguoiDung('Ảnh ' + dlRoRang(goc.size, G.TOI_DA_TEP) + ' vượt ' + mb(G.TOI_DA_TEP) + ' và trình duyệt không thu nhỏ được. Hãy thu nhỏ ảnh trước khi đính kèm.');
            return { ten: ten, kieu: kieu, blob: goc, kichThuoc: goc.size, daThuNho: false, kichThuocGoc: goc.size, nhom: nhom };
          });
        }, function (e) {
          if (e && e.nguoiDung) throw e;
          if (laHeic) {                                     // trình duyệt không giải mã HEIC: nhận nguyên bản nếu không quá lớn (đã kiểm byte đầu)
            if (goc.size > G.TOI_DA_TEP) throw loiNguoiDung('Ảnh HEIC ' + dlRoRang(goc.size, G.TOI_DA_TEP) + ' vượt ' + mb(G.TOI_DA_TEP) + ' và trình duyệt này không thu nhỏ được. Hãy thu nhỏ ảnh trước khi đính kèm.');
            return { ten: ten, kieu: kieu, blob: goc, kichThuoc: goc.size, daThuNho: false, kichThuocGoc: goc.size, nhom: nhom };
          }
          throw khongAnh;
        });
      });
    });
  }

  /* ---------- Giới hạn ---------- */
  function kiemGioiHan(soTepViec, tongToanMay, kichThuocMoi) {
    if (soTepViec >= G.TOI_DA_VIEC) throw loiNguoiDung('Việc này đã có ' + soTepViec + ' tệp, tối đa ' + G.TOI_DA_VIEC + ' tệp mỗi việc. Hãy xóa bớt tệp trước khi thêm.');
    if (tongToanMay + kichThuocMoi > G.TOI_DA_TONG) {
      throw loiNguoiDung('Tổng tệp đính kèm sẽ là ' + dlRoRang(tongToanMay + kichThuocMoi, G.TOI_DA_TONG) + ', tối đa ' + mb(G.TOI_DA_TONG) + ' toàn máy (hiện đang dùng ' + dl(tongToanMay) + '). Hãy xóa bớt tệp ở các việc khác.');
    }
  }

  /* ---------- Đọc dữ liệu ---------- */
  function meta(r) {
    return { id: r.id, taskId: r.taskId, ten: r.ten, kieu: r.kieu, kichThuoc: r.kichThuoc, daThuNho: !!r.daThuNho, kichThuocGoc: r.kichThuocGoc || r.kichThuoc, ngayTao: r.ngayTao };
  }
  // Chỉ siêu dữ liệu (con trỏ Blob không đọc nội dung)
  function chayCon(req, fn) {
    return new Promise(function (ok, loi) {
      req.onerror = function () { loi(req.error); };
      req.onsuccess = function () {
        var c = req.result;
        if (!c) { ok(); return; }
        try { fn(c.value); } catch (e) { loi(e); return; }
        c.continue();
      };
    });
  }
  function taiTheoViec(taskId) {
    return MW.db.giaoDich('attachments', 'readonly', function (s) {
      var kq = [];
      return chayCon(s.attachments.index('taskId').openCursor(IDBKeyRange.only(taskId)), function (r) { kq.push(meta(r)); }).then(function () {
        kq.sort(function (a, b) { return a.ngayTao - b.ngayTao || (a.id < b.id ? -1 : 1); });
        return kq;
      });
    });
  }
  function tongToanMay(s) {
    var tong = 0, so = 0;
    return chayCon(s.attachments.openCursor(), function (r) { tong += r.kichThuoc || 0; so++; }).then(function () { return { byte: tong, soTep: so }; });
  }
  // Cho màn Dung lượng (luồng 4): tổng, số tệp, danh sách tệp lớn nhất kèm mã việc
  function thongKe(soLon) {
    return MW.db.giaoDich(['attachments', 'tasks'], 'readonly', function (s) {
      var ds = [];
      return chayCon(s.attachments.openCursor(), function (r) { ds.push(meta(r)); }).then(function () {
        ds.sort(function (a, b) { return b.kichThuoc - a.kichThuoc; });
        var lon = ds.slice(0, soLon || 5);
        return Promise.all(lon.map(function (m) { return yc(s.tasks.get(m.taskId)).then(function (t) { m.maViec = t ? t.ma : ''; m.tenViec = t ? t.ten : ''; }); })).then(function () {
          return { soTep: ds.length, byte: ds.reduce(function (a, m) { return a + m.kichThuoc; }, 0), lonNhat: lon };
        });
      });
    });
  }
  function demTheoViec(taskId) { return MW.db.giaoDich('attachments', 'readonly', function (s) { return yc(s.attachments.index('taskId').count(IDBKeyRange.only(taskId))); }); }
  function docBlob(id) {
    return MW.db.lay('attachments', id).then(function (r) {
      if (!r || !r.noiDung) throw loiNguoiDung('Không tìm thấy tệp này (có thể đã bị xóa ở cửa sổ khác).');
      return { blob: new Blob([r.noiDung], { type: r.kieu }), ten: r.ten, kieu: r.kieu };
    });
  }

  /* ---------- Ghi ---------- */
  function lsMoi(taskId, luc, loai, ten, ghiChu) {
    return { id: MW.taoId(), taskId: taskId, luc: luc, loai: loai, truong: 'dinhKem', cu: loai === 'dinh_kem_xoa' ? ten : null, moi: loai === 'dinh_kem_them' ? ten : null, ghiChu: ghiChu || '' };
  }
  function banGhi(taskId, x, luc) {
    return { id: MW.taoId(), taskId: taskId, ten: x.ten, kieu: x.kieu, kichThuoc: x.kichThuoc, noiDung: x.blob, daThuNho: !!x.daThuNho, kichThuocGoc: x.kichThuocGoc || x.kichThuoc, ngayTao: luc };
  }
  // Thêm vào việc ĐÃ CÓ: kiểm giới hạn trong chính giao dịch, ghi tệp + dòng lịch sử, rồi đọc lại so kích thước
  function ghiMot(taskId, x) {
    var luc = Date.now();
    var bg = banGhi(taskId, x, luc);
    return MW.db.giaoDich(['attachments', 'taskHistory', 'tasks'], 'readwrite', function (s) {
      return yc(s.tasks.get(taskId)).then(function (t) {
        if (!t || t.daXoa === 1) throw loiNguoiDung('Việc này không còn (có thể đã bị xóa hoặc chuyển vào Thùng rác ở cửa sổ khác).');
        return yc(s.attachments.index('taskId').count(IDBKeyRange.only(taskId))).then(function (soTep) {
          return tongToanMay(s).then(function (tg) {
            kiemGioiHan(soTep, tg.byte, x.kichThuoc);
            return yc(s.attachments.add(bg)).then(function () { return yc(s.taskHistory.add(lsMoi(taskId, luc, 'dinh_kem_them', x.ten, dl(x.kichThuoc)))); })
              .then(function () { return { tongSau: tg.byte + x.kichThuoc, soSau: soTep + 1 }; });
          });
        });
      });
    }).then(function (kq) {
      return MW.db.lay('attachments', bg.id).then(function (r) {
        if (r && r.noiDung && r.noiDung.size === x.kichThuoc) return Object.assign({ id: bg.id }, kq);
        return MW.db.giaoDich(['attachments', 'taskHistory'], 'readwrite', function (s) {
          return yc(s.attachments.delete(bg.id)).then(function () { return yc(s.taskHistory.index('taskId').getAll(taskId)); }).then(function (ls) {
            return Promise.all(ls.filter(function (l) { return l.loai === 'dinh_kem_them' && l.moi === x.ten && l.luc === luc; }).map(function (l) { return yc(s.taskHistory.delete(l.id)); }));
          });
        }).then(function () { throw loiNguoiDung('Ghi tệp "' + x.ten + '" không trọn vẹn (kích thước đọc lại không khớp). Đã hủy, không để lại gì. Hãy thử lại.'); });
      });
    });
  }
  // Việc MỚI: gọi trong CÙNG giao dịch tạo việc (s phải gồm attachments, taskHistory). ds: các mục tạm
  function ghiVao(s, taskId, ds) {
    var luc = Date.now() + 1;
    return tongToanMay(s).then(function (tg) {
      var tong = tg.byte;
      ds.forEach(function (x, i) { kiemGioiHan(i, tong, x.kichThuoc); tong += x.kichThuoc; });
      return ds.reduce(function (p, x, i) {
        return p.then(function () { return yc(s.attachments.add(banGhi(taskId, x, luc + i))); })
          .then(function () { return yc(s.taskHistory.add(lsMoi(taskId, luc + i, 'dinh_kem_them', x.ten, dl(x.kichThuoc)))); });
      }, Promise.resolve());
    });
  }
  function xoaMot(id) {
    return MW.db.giaoDich(['attachments', 'taskHistory'], 'readwrite', function (s) {
      return yc(s.attachments.get(id)).then(function (r) {
        if (!r) return null;
        return yc(s.attachments.delete(id)).then(function () { return yc(s.taskHistory.add(lsMoi(r.taskId, Date.now(), 'dinh_kem_xoa', r.ten, dl(r.kichThuoc)))); }).then(function () { return r.ten; });
      });
    });
  }
  // Xóa mọi tệp của một việc, trong giao dịch của người gọi (xóa hẳn việc)
  function xoaTheoViec(s, taskId) {
    return yc(s.attachments.index('taskId').getAllKeys(IDBKeyRange.only(taskId))).then(function (ks) {
      return Promise.all(ks.map(function (k) { return yc(s.attachments.delete(k)); }));
    });
  }

  /* ---------- Giao tệp cho người dùng ---------- */
  function diDong() { return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function taiXuong(blob, ten) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: ten, rel: 'noopener' });
    a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 4000);
  }
  function giao(blob, ten, kieu) {
    var ui = MW.ui, f = null;
    try { f = new File([blob], ten, { type: kieu }); } catch (_) { f = null; }
    var coShare = diDong() && f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] });
    if (coShare) {
      return navigator.share({ files: [f], title: ten }).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        ui.toast('Không mở được bảng Chia sẻ. Hãy thử lại.', { loai: 'loi' });
      });
    }
    taiXuong(blob, ten);
    ui.toast('Đã tải "' + ten + '" xuống (xem mục Tải xuống của trình duyệt).');
    return Promise.resolve();
  }
  function xemAnh(m) {
    var ui = MW.ui;
    return docBlob(m.id).then(function (b) { return hienAnh(b.blob, m.ten, m.kieu); }).catch(function (e) { ui.toast(thongDiep(e), { loai: 'loi' }); });
  }
  function hienAnh(blob, ten, kieu) {
    var ui = MW.ui;
    var url = URL.createObjectURL(blob);
    var img = h('img', { class: 'dk-anh', src: url, alt: ten });
    return ui.hop({ tieuDe: ten, noiDung: h('div', { class: 'dk-xem' }, img),
      nut: [{ ma: 'luu', ten: 'Chia sẻ / Lưu' }, { ma: 'dong', ten: 'Đóng', loai: 'chinh' }], macDinh: 'dong',
      kiem: function (ma) { if (ma === 'luu') { giao(blob, ten, kieu); return false; } } })
      .then(function () { URL.revokeObjectURL(url); });
  }

  /* ---------- Hộp báo từ chối (S2) ---------- */
  function hopTuChoi(ds) {
    var ui = MW.ui;
    var nd = ds.length === 1 ? h('p', { text: ds[0].lyDo })
      : h('ul', { class: 'dk-loi-ds' }, ds.map(function (x) { return h('li', null, h('strong', { text: '"' + x.ten + '": ' }), h('span', { text: x.lyDo })); }));
    return ui.hop({ tieuDe: '⚠ ' + (ds.length === 1 ? 'Không thêm được "' + ds[0].ten + '"' : 'Không thêm được ' + ds.length + ' tệp'), noiDung: nd,
      nut: [{ ma: 'dong', ten: 'Đóng', loai: 'chinh' }] });
  }

  /* ---------- Mục "Tệp đính kèm" trong form việc (S1) ----------
     opt: { taskId: id việc hoặc null (việc mới), tien: tiền tố id, khiDoi(): gọi khi danh sách tạm đổi (việc mới) }
     trả { node, layTam(): các mục tạm, daCo(): có mục tạm?, ghiVao(s, taskId) } */
  function khoiTrongForm(opt) {
    var ui = MW.ui;
    var taskId = opt.taskId || null;
    var tam = [];            // việc mới: các mục chưa ghi
    var dsDb = [];           // việc đã có: siêu dữ liệu
    var tongDb = 0;          // tổng toàn máy (không kể mục tạm)
    var dangXuLy = false;
    var node = h('section', { class: 'dk-khoi', id: opt.tien + '-dk', 'aria-label': 'Tệp đính kèm' });
    // Thao tác ở đây tự ghi ngay (việc đã có) nên không được làm form "đang sửa dở"
    ['input', 'change'].forEach(function (ev) { node.addEventListener(ev, function (e) { e.stopPropagation(); }); });

    function danhSach() { return taskId ? dsDb : tam; }
    function nap() {
      var p = [MW.db.giaoDich('attachments', 'readonly', function (s) { return tongToanMay(s); })];
      if (taskId) p.push(taiTheoViec(taskId));
      return Promise.all(p).then(function (kq) { tongDb = kq[0].byte; if (taskId) dsDb = kq[1]; });
    }
    function tongHienThi() { return tongDb + (taskId ? 0 : tam.reduce(function (a, x) { return a + x.kichThuoc; }, 0)); }

    function ve() {
      MW.xoaCon(node);
      var ds = danhSach();
      var tongViec = ds.reduce(function (a, x) { return a + x.kichThuoc; }, 0);
      node.appendChild(h('h3', { class: 'dk-tieu', text: 'Tệp đính kèm (' + ds.length + '/' + G.TOI_DA_VIEC + (ds.length ? ' · ' + dl(tongViec) : '') + ')' }));
      if (!ds.length) node.appendChild(h('p', { class: 'phu', text: 'Chưa có tệp đính kèm.' }));
      var ul = h('ul', { class: 'dk-ds' });
      ds.forEach(function (m, i) { ul.appendChild(dong(m, i)); });
      if (ds.length) node.appendChild(ul);
      var input = h('input', { type: 'file', multiple: 'multiple', class: 'dk-chon', id: opt.tien + '-dk-chon', hidden: true, 'aria-label': 'Chọn tệp đính kèm',
        accept: 'image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx' });
      input.addEventListener('change', function () {
        var fs = Array.prototype.slice.call(input.files || []);
        input.value = '';
        if (fs.length) them(fs);
      });
      var nut = h('button', { type: 'button', class: 'nut', id: opt.tien + '-dk-them', text: dangXuLy ? 'Đang xử lý…' : '+ Thêm tệp', disabled: dangXuLy,
        onclick: function () { input.click(); } });
      node.appendChild(h('div', { class: 'hang-nut' }, nut, input));
      node.appendChild(h('p', { class: 'phu nho', text: 'Tối đa ' + mb(G.TOI_DA_TEP) + ' mỗi tệp, ' + G.TOI_DA_VIEC + ' tệp mỗi việc, ' + mb(G.TOI_DA_TONG) + ' toàn máy. Ảnh tự thu nhỏ. Nhận: ' + DS_DUOI_NHAN + '.' }));
      var tg = tongHienThi();
      if (tg >= G.CANH_BAO_TONG) {
        node.appendChild(h('p', { class: 'canh-bao', role: 'status', id: opt.tien + '-dk-canhbao', text: 'Tổng tệp đính kèm toàn máy đã ' + dl(tg) + ' / ' + mb(G.TOI_DA_TONG) + '. Gần đầy: hãy xóa bớt tệp không cần.' }));
      }
    }

    function dong(m, i) {
      var nhom = (LOAI[duoiCua(m.ten)] || [])[1];
      var laAnh = nhom === 'anh' || /^image\//.test(m.kieu);
      var phu = dl(m.kichThuoc) + (m.daThuNho ? ' · đã thu nhỏ từ ' + dl(m.kichThuocGoc) : '') + (taskId ? '' : ' · chưa lưu');
      var layBlob = function () { return taskId ? docBlob(m.id) : Promise.resolve({ blob: m.blob, ten: m.ten, kieu: m.kieu }); };
      var xem = laAnh
        ? h('button', { type: 'button', class: 'nut nut-nho', text: 'Xem', 'aria-label': 'Xem ' + m.ten, onclick: function () {
            layBlob().then(function (b) { return hienAnh(b.blob, m.ten, m.kieu); }).catch(function (e) { ui.toast(thongDiep(e), { loai: 'loi' }); });
          } })
        : h('button', { type: 'button', class: 'nut nut-nho', text: 'Chia sẻ / Lưu', 'aria-label': 'Chia sẻ hoặc lưu ' + m.ten, onclick: function () {
            layBlob().then(function (b) { return giao(b.blob, m.ten, m.kieu); }).catch(function (e) { ui.toast(thongDiep(e), { loai: 'loi' }); });
          } });
      var xoa = h('button', { type: 'button', class: 'nut nut-nho nut-nguy-vien', text: 'Xóa', 'aria-label': 'Xóa ' + m.ten, onclick: function () { xoaTep(m, i); } });
      return h('li', { class: 'dk-dong' },
        h('span', { class: 'dk-bt', 'aria-hidden': 'true', text: BIEU_TUONG[nhom] || '📎' }),
        h('span', { class: 'dk-nd' }, h('span', { class: 'dk-ten', text: m.ten }), h('span', { class: 'dk-phu phu nho', text: phu })),
        h('span', { class: 'dk-nut' }, xem, xoa));
    }

    function xoaTep(m, i) {
      ui.hoi({ tieuDe: 'Xóa tệp "' + m.ten + '"?', noiDung: 'Tệp bị xóa hẳn khỏi thiết bị, không qua Thùng rác và không khôi phục được.' + (taskId ? ' Việc này sẽ ghi một dòng vào lịch sử.' : ''), nutXacNhan: 'Xóa tệp', nguyHiem: true })
        .then(function (co) {
          if (!co) return;
          if (!taskId) { tam.splice(i, 1); if (opt.khiDoi) opt.khiDoi(); ve(); return; }
          return xoaMot(m.id).then(function () { return nap(); }).then(function () { ve(); ui.toast('Đã xóa tệp "' + m.ten + '"'); MW.bus.emit('dinhKemDoi', { taskId: taskId }); });
        }).catch(function (e) { ui.toast(thongDiep(e), { loai: 'loi' }); });
    }

    function them(fs) {
      if (dangXuLy) return;
      dangXuLy = true; ve();
      var loi = [], da = [];
      var chuoi = nap();
      fs.forEach(function (f) {
        chuoi = chuoi.then(function () {
          return xuLyTep(f).then(function (x) {
            if (!taskId) {
              kiemGioiHan(tam.length, tongDb + tam.reduce(function (a, y) { return a + y.kichThuoc; }, 0), x.kichThuoc);
              tam.push(x); da.push(x);
              if (opt.khiDoi) opt.khiDoi();
              return;
            }
            return ghiMot(taskId, x).then(function () { da.push(x); return nap(); });
          }).catch(function (e) { loi.push({ ten: lamSachTen(f && f.name), lyDo: thongDiep(e) }); });
        });
      });
      return chuoi.then(function () {
        dangXuLy = false;
        return (taskId ? nap() : Promise.resolve()).catch(function () { /* bỏ qua */ });
      }).then(function () {
        ve();
        if (da.length) {
          var x0 = da[0];
          var tb = da.length === 1
            ? 'Đã đính kèm "' + x0.ten + '"' + (x0.daThuNho ? ' (thu nhỏ từ ' + dl(x0.kichThuocGoc) + ' còn ' + dl(x0.kichThuoc) + ')' : '') + (taskId ? '' : ' (sẽ ghi khi bấm Lưu)')
            : 'Đã đính kèm ' + da.length + ' tệp' + da.filter(function (x) { return x.daThuNho; }).map(function (x) { return ' · "' + x.ten + '" thu nhỏ từ ' + dl(x.kichThuocGoc) + ' còn ' + dl(x.kichThuoc); }).join('') + (taskId ? '' : ' (sẽ ghi khi bấm Lưu)');
          ui.toast(tb, { ms: 5000 });
          if (taskId) MW.bus.emit('dinhKemDoi', { taskId: taskId });
        }
        if (loi.length) return hopTuChoi(loi);
      });
    }

    ve();
    nap().then(ve, function (e) { node.appendChild(h('p', { class: 'loi-dong', role: 'alert', text: thongDiep(e) })); });
    return {
      node: node,
      layTam: function () { return tam.slice(); },
      daCo: function () { return tam.length > 0; },
      ghiVao: function (s, id) { return tam.length ? ghiVao(s, id, tam) : Promise.resolve(); }
    };
  }

  /* ---------- Màn Dung lượng (Cài đặt) ---------- */
  function veDungLuong(node) {
    MW.xoaCon(node);
    node.appendChild(h('p', { class: 'phu', text: 'Đang đếm…' }));
    var uoc = (navigator.storage && navigator.storage.estimate) ? navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null);
    return Promise.all([thongKe(5), uoc]).then(function (kq) {
      var tk = kq[0], e = kq[1];
      MW.xoaCon(node);
      var pt = Math.min(100, Math.round(tk.byte / G.TOI_DA_TONG * 100));
      node.appendChild(h('p', { class: 'dam', id: 'dl-tong', text: 'Tệp đính kèm: ' + dl(tk.byte) + ' / ' + mb(G.TOI_DA_TONG) + ' (' + tk.soTep + ' tệp)' }));
      var bar = h('div', { class: 'dl-thanh', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pt), 'aria-label': 'Đã dùng ' + pt + '% mức tệp đính kèm' },
        h('span', { style: 'width:' + pt + '%' }));
      node.appendChild(bar);
      node.appendChild(h('p', { class: 'phu nho', id: 'dl-pt', text: pt + '%' }));
      if (tk.byte >= G.CANH_BAO_TONG) node.appendChild(h('p', { class: 'canh-bao', id: 'dl-canh-bao', text: 'Tổng tệp đính kèm đã từ ' + mb(G.CANH_BAO_TONG) + ': tệp sao lưu sẽ lớn, có thể chậm hoặc lỗi trên iPhone cũ. Hãy xóa bớt tệp không cần.' }));
      if (e && e.quota != null && e.usage != null) node.appendChild(h('p', { class: 'phu nho', id: 'dl-trinh-duyet', text: 'Trình duyệt cho phép khoảng ' + dl(e.quota) + ', đã dùng ' + dl(e.usage) + ' (chung cho cả tên miền).' }));
      if (tk.lonNhat.length) {
        node.appendChild(h('h3', { class: 'dk-tieu', text: 'Tệp lớn nhất' }));
        var ul = h('ul', { class: 'dk-ds', id: 'dl-lon' });
        tk.lonNhat.forEach(function (m) {
          ul.appendChild(h('li', { class: 'dk-dong' },
            h('span', { class: 'dk-ten', text: m.ten + (m.maViec ? ' (' + m.maViec + ')' : '') }),
            h('span', { class: 'phu nho', text: dl(m.kichThuoc) }),
            h('a', { class: 'nut nut-nho', href: '#/viec/' + encodeURIComponent(m.taskId), text: 'Mở việc', 'aria-label': 'Mở việc chứa ' + m.ten })));
        });
        node.appendChild(ul);
      }
      node.appendChild(h('p', { class: 'phu nho', text: 'Gỡ ứng dụng hoặc xóa dữ liệu trình duyệt sẽ mất toàn bộ dữ liệu, kể cả tệp đính kèm. Hãy sao lưu định kỳ (tệp sao lưu đã gồm tệp đính kèm).' }));
    }).catch(function (e) { MW.xoaCon(node); node.appendChild(h('p', { class: 'canh-bao', text: MW.loiChu(e, 'Đếm dung lượng') })); });
  }

  MW.dinhKem = {
    LOAI: LOAI, dungLuong: dl, mb: mb, lamSachTen: lamSachTen, xuLyTep: xuLyTep, kiemGioiHan: kiemGioiHan,
    taiTheoViec: taiTheoViec, demTheoViec: demTheoViec, thongKe: thongKe, docBlob: docBlob,
    ghiMot: ghiMot, ghiVao: ghiVao, xoaMot: xoaMot, xoaTheoViec: xoaTheoViec,
    giao: giao, xemAnh: xemAnh, khoiTrongForm: khoiTrongForm, duoiCua: duoiCua, veDungLuong: veDungLuong
  };
})();
