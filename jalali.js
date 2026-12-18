/* NOVA date helpers: Jalali (Persian) calendar <-> ISO (Gregorian) dates.
 * The API and the database keep ISO YYYY-MM-DD; Jalali exists only at the screen edge.
 * The conversion is arithmetic (the 33-year-cycle algorithm of jalaali-js, MIT) so it does not depend on the
 * browser's calendar data. tests/jalali.test.mjs checks it against Intl for every day of Jalali years 1300-1500. */
(function (root) {
  "use strict";
  var BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  function jalCal(jy, withoutLeap) {
    var bl = BREAKS.length, gy = jy + 621, leapJ = -14, jp = BREAKS[0], jm, jump = 0, leap, leapG, march, n, i;
    if (jy < jp || jy >= BREAKS[bl - 1]) throw new Error("Invalid Jalali year " + jy);
    for (i = 1; i < bl; i += 1) {
      jm = BREAKS[i]; jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (withoutLeap) return { gy: gy, march: march };
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }
  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  }
  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div(mod(j, 1461), 4) * 5 + 308, gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1;
    return { gy: div(j, 1461) - 100100 + div(8 - gm, 6), gm: gm, gd: gd };
  }
  function j2d(jy, jm, jd) {
    var r = jalCal(jy, true);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }
  function d2j(jdn) {
    var gy = d2g(jdn).gy, jy = gy - 621, r = jalCal(jy, false), jdn1f = g2d(gy, 3, r.march), jd, jm, k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) return { jy: jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
      k -= 186;
    } else {
      jy -= 1; k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30); jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }

  function isLeap(jy) { return jalCal(jy, false).leap === 0; }
  function monthLength(jy, jm) { return jm <= 6 ? 31 : jm <= 11 ? 30 : (isLeap(jy) ? 30 : 29); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  // Persian and Arabic-Indic digits to ASCII.
  function digits(v) {
    return String(v == null ? "" : v).replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); });
  }
  function faDigits(v) { return String(v).replace(/[0-9]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; }); }

  function toJalali(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function toGregorian(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }

  // "2026-12-18" -> "۱۴۰۵/۰۹/۲۷"; anything that is not a valid ISO date gives "".
  function isoToJalali(iso, latin) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return "";
    var gy = +m[1], gm = +m[2], gd = +m[3];
    if (gm < 1 || gm > 12 || gd < 1 || gd > 31) return "";
    var j;
    try { j = toJalali(gy, gm, gd); } catch (e) { return ""; }
    var text = j.jy + "/" + pad(j.jm) + "/" + pad(j.jd);
    return latin ? text : faDigits(text);
  }

  // "۱۴۰۵/۰۹/۲۷" (any digits, / or - separators) -> "2026-12-18". Throws a Persian message when invalid.
  var MESSAGE = "تاریخ را به شکل سال/ماه/روز شمسی وارد کن؛ مثل ۱۴۰۵/۰۹/۲۷.";
  function jalaliToISO(text) {
    var m = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/.exec(digits(text).trim());
    if (!m) throw new Error(MESSAGE);
    var jy = +m[1], jm = +m[2], jd = +m[3];
    if (jy < 1300 || jy > 1600 || jm < 1 || jm > 12 || jd < 1 || jd > monthLength(jy, jm)) throw new Error("این روز در تقویم شمسی معتبر نیست.");
    var g = toGregorian(jy, jm, jd);
    return g.gy + "-" + pad(g.gm) + "-" + pad(g.gd);
  }

  function todayISO() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  function todayJalali() { return isoToJalali(todayISO()); }

  root.NovaDate = { toJalali: toJalali, toGregorian: toGregorian, isLeap: isLeap, monthLength: monthLength, digits: digits, faDigits: faDigits,
    isoToJalali: isoToJalali, jalaliToISO: jalaliToISO, todayISO: todayISO, todayJalali: todayJalali, MESSAGE: MESSAGE };
  if (typeof module !== "undefined" && module.exports) module.exports = root.NovaDate;
})(typeof window !== "undefined" ? window : globalThis);
