/* 技術指標計算：node --test tests/ */
import test from "node:test";
import assert from "node:assert/strict";
await import("../assets/js/ta.js");
const T = globalThis.ECO.ta, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + " ≠ " + b);
const days = (n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));

test("SMA、布林", () => {
  assert.deepEqual(T.sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const b = T.boll([1, 2, 3, 4], 4, 2);
  near(b.up[3], 2.5 + 2 * Math.sqrt(1.25));
  near(b.lo[3], 2.5 - 2 * Math.sqrt(1.25));
});
test("RSI：Wilder 範例（StockCharts 公開範例第一個值約 70.5）", () => {
  const v = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00];
  const r = T.rsi(v, 14);
  assert.equal(r[13], null);
  near(r[14], 70.46, 0.1);
  near(r[15], 66.25, 0.1);
  assert.equal(T.rsi(Array(20).fill(5), 14)[19], 50);
});
test("KD：連漲趨近 100、不動是 50", () => {
  const k = T.kd(Array.from({ length: 60 }, (_, i) => 10 + i), 9);
  assert.equal(k.k[7], null);
  assert.ok(k.k[59] > 99 && k.d[59] > 99);
  assert.equal(T.kd(Array(20).fill(3), 9).k[19], 50);
});
test("KD：有最高／最低價就用，缺的那天用收盤", () => {
  const v = Array(12).fill(10), h = Array(12).fill(12), l = Array(12).fill(9);
  near(T.kd(v, 9, h, l).k[8], 50 * 2 / 3 + (1 / 3) * 100 / 3);
  assert.equal(T.kd(v, 9, Array(12).fill(null), Array(12).fill(null)).k[8], 50);
});
test("MACD：線性上漲 DIF 趨近 7（兩條 EMA 落後差 12.5−5.5）", () => {
  const m = T.macd(Array.from({ length: 400 }, (_, i) => 100 + i));
  near(m.dif[399], 7, 1e-3);
  near(m.osc[399], 0, 1e-3);
  assert.equal(m.dif[32], null);
});
test("穿越只看最近 n 筆", () => {
  assert.equal(T.cross([1, 1, 3], [2, 2, 2], 5), 1);
  assert.equal(T.cross([3, 3, 1], [2, 2, 2], 5), -1);
  assert.equal(T.cross([1, 3, 3, 3], [2, 2, 2, 2], 2), 0);
});
test("摘要：筆數不夠、多空排列、新高新低、高低點只看一年", () => {
  assert.equal(T.summary(days(59), Array(59).fill(1)), null);
  const up = Array.from({ length: 80 }, (_, i) => 10 + i * 0.1), s = T.summary(days(80), up);
  assert.equal(s.trend, "bull");
  assert.ok(s.sig.includes("high") && s.sig.includes("hot"));
  const d = T.summary(days(80), up.slice().reverse());
  assert.equal(d.trend, "bear");
  assert.ok(d.sig.includes("low") && d.sig.includes("cold"));
  const long = Array.from({ length: 500 }, (_, i) => i < 50 ? 99 : 10 + (i % 7));
  assert.equal(T.summary(days(500), long).hi, 16);
  assert.deepEqual(T.summary(days(80), Array(80).fill(5)).sig, []);
});
