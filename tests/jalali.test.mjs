import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const D = createRequire(import.meta.url)("../jalali.js");

const persian = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric"});
const intlJalali = date => {
  const p = Object.fromEntries(persian.formatToParts(date).filter(x => x.type !== "literal").map(x => [x.type, Number(x.value)]));
  return [p.year, p.month, p.day];
};

test("known dates", () => {
  assert.equal(D.isoToJalali("2024-03-20", true), "1403/01/01");   // Nowruz 1403
  assert.equal(D.isoToJalali("2025-03-21", true), "1404/01/01");   // Nowruz 1404
  assert.equal(D.isoToJalali("2026-03-21", true), "1405/01/01");   // Nowruz 1405
  assert.equal(D.isoToJalali("2026-12-18", true), "1405/09/27");
  assert.equal(D.isoToJalali("2025-03-20", true), "1403/12/30");   // 1403 is a leap year
  assert.equal(D.isoToJalali("2026-03-20", true), "1404/12/29");   // 1404 is not
  assert.equal(D.jalaliToISO("1403/12/30"), "2025-03-20");
  assert.equal(D.isoToJalali("2026-12-18"), "۱۴۰۵/۰۹/۲۷");
});

test("every day of Jalali years 1300-1500 matches the platform calendar and round-trips", () => {
  const start = Date.UTC(1921, 2, 22), end = Date.UTC(2122, 2, 19);
  let count = 0;
  for (let t = start; t <= end; t += 86400000) {
    const date = new Date(t), iso = date.toISOString().slice(0, 10);
    const [jy, jm, jd] = intlJalali(date);
    const mine = D.toJalali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    assert.deepEqual([mine.jy, mine.jm, mine.jd], [jy, jm, jd], iso);
    const text = `${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")}`;
    assert.equal(D.jalaliToISO(text), iso, "round trip " + text);
    count++;
  }
  assert.ok(count > 73000);
});

test("input forms: Persian and Arabic digits, dash separators, short month and day", () => {
  for (const text of ["۱۴۰۵/۰۹/۲۷", "١٤٠٥/٠٩/٢٧", "1405-9-27", " 1405/09/27 "]) assert.equal(D.jalaliToISO(text), "2026-12-18", text);
});

test("invalid input is refused with a Persian message", () => {
  for (const text of ["", "abc", "1405/13/01", "1405/00/10", "1405/01/32", "1405/07/31", "1404/12/30", "1299/01/01", "2026-12-18", "1405/9"]) {
    assert.throws(() => D.jalaliToISO(text), /[آ-ی]/, text);
  }
  assert.equal(D.isoToJalali("not a date"), "");
  assert.equal(D.isoToJalali("2026-13-45"), "");
  assert.equal(D.isoToJalali(null), "");
});

test("month lengths and leap years", () => {
  assert.deepEqual([1, 6, 7, 11].map(m => D.monthLength(1405, m)), [31, 31, 30, 30]);
  assert.equal(D.monthLength(1403, 12), 30);
  assert.equal(D.monthLength(1404, 12), 29);
});

test("today in Tehran is a valid Jalali date and converts back to the same ISO day", () => {
  const iso = D.todayISO();
  assert.match(iso, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(D.jalaliToISO(D.todayJalali()), iso);
});
