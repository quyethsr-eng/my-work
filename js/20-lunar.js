/* =====================================================================
   MY WORK – 20-lunar.js
   Âm lịch Việt Nam (múi giờ CỐ ĐỊNH UTC+7, không theo múi giờ thiết bị).
   Hàm thuần, không đụng giao diện, không đụng dữ liệu. Phạm vi: ngày dương 1900-01-01 … 2100-12-31.

   Cơ sở thiên văn: điểm sóc (Jean Meeus, "Astronomical Algorithms") và kinh độ Mặt Trời.
   Quy tắc lịch: tháng 11 âm chứa đông chí (kinh độ Mặt Trời 270°); năm có 13 tháng thì tháng
   đầu tiên không có trung khí là tháng nhuận.

   Cách làm KHÁC bản gốc của Hồ Ngọc Đức: không có công thức "âm → dương" riêng (bản gốc sai ở
   59/25.933 ngày khi khứ hồi). Mọi chiều đều dựa trên MỘT bảng tháng của từng năm âm:
   sangAm tra bảng; sangDuong tra bảng rồi tự đối chiếu lại bằng sangAm, sai thì trả null.

   API (MW.amLich):
     sangAm(iso)                  -> { ngay, thang, nam, nhuan, soNgayThang } | null (ngoài phạm vi)
     sangDuong(ngay, thang, nam, nhuan) -> 'yyyy-mm-dd' | null
     ngayCuoiThang(thang, nam)    -> 29 | 30 (tháng thường) | null
     lanXayRa(ngay, thang, namDuong)    -> ['yyyy-mm-dd', …] trong năm DƯƠNG (0, 1 hoặc 2 ngày)
     lanKeTiep(ngay, thang, hn)         -> 'yyyy-mm-dd' | null
     hopLe(ngay, thang, nam, nhuan)     -> boolean
     canChi(namAm)                -> 'Canh Tý'
     bangThang(namAm)             -> [{ batDau: 'yyyy-mm-dd', so: 29|30, thang, nhuan }] (kiểm thử)
   ===================================================================== */
(function () {
  'use strict';
  var MW = window.MW = window.MW || {};
  var PI = Math.PI;
  var MUI_GIO = 7;                       // UTC+7 cố định
  var NAM_DAU = 1900, NAM_CUOI = 2100;   // phạm vi ngày dương hỗ trợ
  var CHU_KY = 29.530588853;

  function INT(x) { return Math.floor(x); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- Số ngày Julian (lịch Gregory) ---------- */
  function jdTu(dd, mm, yy) {
    var a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    return dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
  }
  function isoTuJd(jd) {
    var a = jd + 32044, b = INT((4 * a + 3) / 146097), c = a - INT(146097 * b / 4);
    var d = INT((4 * c + 3) / 1461), e = c - INT(1461 * d / 4), m = INT((5 * e + 2) / 153);
    var ngay = e - INT((153 * m + 2) / 5) + 1, thang = m + 3 - 12 * INT(m / 10), nam = 100 * b + d - 4800 + INT(m / 10);
    return nam + '-' + p2(thang) + '-' + p2(ngay);
  }
  function jdTuIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? jdTu(+m[3], +m[2], +m[1]) : NaN;
  }

  /* ---------- Thiên văn ---------- */
  var DR = PI / 180;
  function sin(x) { return Math.sin(x * DR); }
  // ΔT = TD - UT (giây), đa thức Espenak–Meeus, đủ cho 1900–2100
  function deltaT(nam) {
    var t;
    if (nam < 1920) { t = nam - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t * t * t - 0.000197 * t * t * t * t; }
    if (nam < 1941) { t = nam - 1920; return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t * t * t; }
    if (nam < 1961) { t = nam - 1950; return 29.07 + 0.407 * t - t * t / 233 + t * t * t / 2547; }
    if (nam < 1986) { t = nam - 1975; return 45.45 + 1.067 * t - t * t / 260 - t * t * t / 718; }
    if (nam < 2005) { t = nam - 2000; return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * Math.pow(t, 3) + 0.000651814 * Math.pow(t, 4) + 0.00002373599 * Math.pow(t, 5); }
    if (nam < 2050) { t = nam - 2000; return 62.92 + 0.32217 * t + 0.005589 * t * t; }
    return -20 + 32 * Math.pow((nam - 1820) / 100, 2) - 0.5628 * (2150 - nam);
  }
  function namTuJd(jd) { return 2000 + (jd - 2451545.0) / 365.25; }

  // Điểm sóc thứ k (k = 0 là sóc 06/01/2000), Meeus chương 49; kết quả: ngày Julian theo UT
  function diemSoc(k) {
    var T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    var E = 1 - 0.002516 * T - 0.0000074 * T2;
    var jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
    var M = 2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3;
    var Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4;
    var F = 160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4;
    var O = 124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3;
    var c = -0.40720 * sin(Mp) + 0.17241 * E * sin(M) + 0.01608 * sin(2 * Mp) + 0.01039 * sin(2 * F) +
      0.00739 * E * sin(Mp - M) - 0.00514 * E * sin(Mp + M) + 0.00208 * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) -
      0.00057 * sin(Mp + 2 * F) + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) +
      0.00038 * E * sin(M - 2 * F) - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(O) - 0.00007 * sin(Mp + 2 * M) +
      0.00004 * sin(2 * Mp - 2 * F) + 0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F) + 0.00003 * sin(2 * Mp + 2 * F) -
      0.00003 * sin(Mp + M + 2 * F) + 0.00003 * sin(Mp - M + 2 * F) - 0.00002 * sin(Mp - M - 2 * F) -
      0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
    var A = [
      [299.77 + 0.107408 * k - 0.009173 * T2, 0.000325], [251.88 + 0.016321 * k, 0.000165], [251.83 + 26.651886 * k, 0.000164],
      [349.42 + 36.412478 * k, 0.000126], [84.66 + 18.206239 * k, 0.000110], [141.74 + 53.303771 * k, 0.000062],
      [207.14 + 2.453732 * k, 0.000060], [154.84 + 7.306860 * k, 0.000056], [34.52 + 27.261239 * k, 0.000047],
      [207.19 + 0.121824 * k, 0.000042], [291.34 + 1.844379 * k, 0.000040], [161.72 + 24.198154 * k, 0.000037],
      [239.56 + 25.513099 * k, 0.000035], [331.55 + 3.592518 * k, 0.000023]];
    for (var i = 0; i < A.length; i++) c += A[i][1] * sin(A[i][0]);
    jde += c;
    return jde - deltaT(namTuJd(jde)) / 86400;
  }
  // Kinh độ biểu kiến của Mặt Trời (radian, 0..2π) tại ngày Julian UT `jdn` (Meeus chương 25, có hiệu chỉnh quang sai và chương động)
  function kinhDoMatTroi(jdn) {
    var jde = jdn + deltaT(namTuJd(jdn)) / 86400;
    var T = (jde - 2451545.0) / 36525, T2 = T * T;
    var M = 357.52911 + 35999.05029 * T - 0.0001537 * T2;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T2;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T2) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    var L = L0 + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
    L = L - 360 * INT(L / 360);
    return L * DR;
  }
  function cungMatTroi(jdn) { return INT(kinhDoMatTroi(jdn - 0.5 - MUI_GIO / 24) / PI * 6); }   // 0..11, mỗi cung 30°
  function ngaySocJd(k) { return INT(diemSoc(k) + 0.5 + MUI_GIO / 24); }                         // ngày dương (JDN) bắt đầu tháng

  var cacThang11 = {};
  function thang11(nam) {               // JDN ngày mùng 1 của tháng 11 âm chứa đông chí năm dương `nam`
    if (cacThang11[nam] != null) return cacThang11[nam];
    var k = INT((jdTu(31, 12, nam) - 2451550.09766) / CHU_KY), nm = ngaySocJd(k);
    if (cungMatTroi(nm) >= 9) nm = ngaySocJd(k - 1);
    return (cacThang11[nam] = nm);
  }
  function viTriNhuan(a11) {            // vị trí (tính từ tháng 11) của tháng nhuận trong năm 13 tháng
    var k = INT((a11 - 2451550.09766) / CHU_KY + 0.5), last, i = 1, arc = cungMatTroi(ngaySocJd(k + i));
    do { last = arc; i++; arc = cungMatTroi(ngaySocJd(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }

  /* ---------- Bảng tháng của một năm âm ----------
     Bảng Y: từ tháng 11 âm của năm Y-1 đến hết tháng 10 âm của năm Y. */
  var cacBang = {};
  function bang(Y) {
    if (cacBang[Y]) return cacBang[Y];
    var a11 = thang11(Y - 1), b11 = thang11(Y);
    var k = INT((a11 - 2451550.09766) / CHU_KY + 0.5);
    var n = Math.round((b11 - a11) / CHU_KY);       // 12 hoặc 13 tháng
    var nhuanTai = n === 13 ? viTriNhuan(a11) : -1;
    var ds = [];
    for (var i = 0; i < n; i++) {
      var bd = i === 0 ? a11 : ngaySocJd(k + i), kt = i + 1 < n ? ngaySocJd(k + i + 1) : b11;
      var th = i + 11, nh = false;
      if (nhuanTai >= 0 && i >= nhuanTai) { th = i + 10; if (i === nhuanTai) nh = true; }
      if (th > 12) th -= 12;
      ds.push({ jd: bd, so: kt - bd, thang: th, nhuan: nh });
    }
    return (cacBang[Y] = ds);
  }

  var cacNgay = {};
  function sangAm(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    var y = +m[1];
    if (y < NAM_DAU || y > NAM_CUOI) return null;
    if (cacNgay[iso] !== undefined) return cacNgay[iso];
    var jd = jdTu(+m[3], +m[2], y);
    if (isoTuJd(jd) !== iso) return (cacNgay[iso] = null);          // ngày không có thật
    var Y = jd >= thang11(y) ? y + 1 : y, t = bang(Y), kq = null;
    for (var i = t.length - 1; i >= 0; i--) {
      if (t[i].jd <= jd) {
        kq = { ngay: jd - t[i].jd + 1, thang: t[i].thang, nam: t[i].thang >= 11 ? Y - 1 : Y, nhuan: t[i].nhuan, soNgayThang: t[i].so };
        break;
      }
    }
    return (cacNgay[iso] = kq);
  }

  function timThang(thang, nam, nhuan) {  // phần tử bảng của (tháng, năm âm, nhuận?) hoặc null
    if (nam < NAM_DAU - 1 || nam > NAM_CUOI) return null;
    var t = bang(thang >= 11 ? nam + 1 : nam);
    for (var i = 0; i < t.length; i++) if (t[i].thang === thang && t[i].nhuan === !!nhuan) return t[i];
    return null;
  }
  function sangDuong(ngay, thang, nam, nhuan) {
    ngay = +ngay; thang = +thang; nam = +nam;
    if (!(ngay >= 1 && ngay <= 30 && thang >= 1 && thang <= 12 && nam >= NAM_DAU - 1 && nam <= NAM_CUOI)) return null;
    var tm = timThang(thang, nam, nhuan);
    if (!tm || ngay > tm.so) return null;
    var iso = isoTuJd(tm.jd + ngay - 1), y = +iso.slice(0, 4);
    if (y < NAM_DAU || y > NAM_CUOI) return null;
    var c = sangAm(iso);                                              // tự đối chiếu
    return c && c.ngay === ngay && c.thang === thang && c.nam === nam && c.nhuan === !!nhuan ? iso : null;
  }
  function hopLe(ngay, thang, nam, nhuan) { return sangDuong(ngay, thang, nam, nhuan) !== null; }
  function ngayCuoiThang(thang, nam) { var tm = timThang(+thang, +nam, false); return tm ? tm.so : null; }

  /* Ngày dương mà (ngay, thang) ÂL — tháng thường, bỏ qua tháng nhuận — rơi vào của năm âm `nam`.
     Ngày 30 ở tháng thiếu (29 ngày) lấy ngày 29. */
  function ngayCuaNamAm(ngay, thang, nam) {
    var tm = timThang(+thang, +nam, false);
    if (!tm) return null;
    return sangDuong(Math.min(+ngay, tm.so), thang, nam, false);
  }
  function lanXayRa(ngay, thang, namDuong) {
    var kq = [];
    [namDuong - 1, namDuong].forEach(function (L) {
      var iso = ngayCuaNamAm(ngay, thang, L);
      if (iso && +iso.slice(0, 4) === namDuong && kq.indexOf(iso) < 0) kq.push(iso);
    });
    return kq.sort();
  }
  function lanKeTiep(ngay, thang, hn) {
    var y = +String(hn).slice(0, 4), tot = null;
    for (var L = y - 1; L <= y + 1; L++) {
      var iso = ngayCuaNamAm(ngay, thang, L);
      if (iso && iso >= hn && (tot === null || iso < tot)) tot = iso;
    }
    return tot;
  }

  var CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
  var CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
  function canChi(nam) {
    nam = +nam;
    if (!isFinite(nam)) return '';
    return CAN[(((nam - 4) % 10) + 10) % 10] + ' ' + CHI[(((nam - 4) % 12) + 12) % 12];
  }

  function bangThang(namAm) {
    return bang(+namAm).map(function (x) { return { batDau: isoTuJd(x.jd), so: x.so, thang: x.thang, nhuan: x.nhuan }; });
  }

  MW.amLich = {
    NAM_DAU: NAM_DAU, NAM_CUOI: NAM_CUOI,
    sangAm: sangAm, sangDuong: sangDuong, hopLe: hopLe, ngayCuoiThang: ngayCuoiThang,
    lanXayRa: lanXayRa, lanKeTiep: lanKeTiep, canChi: canChi, bangThang: bangThang,
    _diem: { diemSoc: diemSoc, jdTu: jdTu, isoTuJd: isoTuJd, ngaySocJd: ngaySocJd, cungMatTroi: cungMatTroi }   // chỉ để kiểm thử
  };
})();
