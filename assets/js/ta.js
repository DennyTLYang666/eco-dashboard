/* 技術指標計算（純函式，不碰畫面；node 可直接測：tests/ta.test.mjs）。
   基金一天只有一個淨值，沒有最高、最低與成交量，所以：
   - KD 的 9 日高低點用「淨值的最高／最低」代替，數值會比有盤中高低價的股票 KD 敏感；股市有傳 h、l 就用真正的高低價。
   - 沒有成交量類、ATR 類指標。 */
(function (root) {
  const MIN = 60;  // 少於這個筆數不判斷（連 60 日線都算不出來）

  function sma(v, n) {
    let s = 0;
    return v.map((x, i) => { s += x; if (i >= n) s -= v[i - n]; return i >= n - 1 ? s / n : null; });
  }
  function ema(v, n) {
    const k = 2 / (n + 1);
    let e = null;
    return v.map((x) => (e = e == null ? x : x * k + e * (1 - k)));
  }
  /* RSI：Wilder 平滑 */
  function rsi(v, n) {
    let g = 0, l = 0;
    return v.map((x, i) => {
      if (!i) return null;
      const d = x - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up / n; l += dn / n; if (i < n) return null; }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
      return g + l === 0 ? 50 : 100 * g / (g + l);
    });
  }
  /* KD(9,3,3)：初值 50。h、l＝最高／最低價（可省略；缺的那天用收盤代替） */
  function kd(v, n, h, l) {
    const H = v.map((x, i) => h && h[i] != null ? h[i] : x), L = v.map((x, i) => l && l[i] != null ? l[i] : x);
    let k = 50, d = 50;
    const K = [], D = [];
    v.forEach((x, i) => {
      if (i < n - 1) { K.push(null); D.push(null); return; }
      let lo = L[i], hi = H[i];
      for (let j = i - n + 1; j < i; j++) { if (L[j] < lo) lo = L[j]; if (H[j] > hi) hi = H[j]; }
      k = k * 2 / 3 + (hi === lo ? 50 : (x - lo) / (hi - lo) * 100) / 3;
      d = d * 2 / 3 + k / 3;
      K.push(k); D.push(d);
    });
    return { k: K, d: D };
  }
  /* MACD(12,26,9)：柱＝DIF−訊號線；前 33 筆還沒穩定，不輸出 */
  function macd(v) {
    const a = ema(v, 12), b = ema(v, 26), dif = v.map((_, i) => a[i] - b[i]), sig = ema(dif, 9), ok = (i) => i >= 33;
    return { dif: dif.map((x, i) => ok(i) ? x : null), sig: sig.map((x, i) => ok(i) ? x : null), osc: dif.map((x, i) => ok(i) ? x - sig[i] : null) };
  }
  /* 布林通道(20,2)：母體標準差 */
  function boll(v, n, m) {
    const mid = sma(v, n);
    const sd = v.map((_, i) => {
      if (mid[i] == null) return null;
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (v[j] - mid[i]) * (v[j] - mid[i]);
      return Math.sqrt(s / n);
    });
    return { mid: mid, up: mid.map((x, i) => x == null ? null : x + m * sd[i]), lo: mid.map((x, i) => x == null ? null : x - m * sd[i]) };
  }

  /* 最近 within 筆內 a 對 b 的最後一次穿越：1 向上、−1 向下、0 沒有 */
  function cross(a, b, within) {
    for (let i = a.length - 1; i > a.length - 1 - within && i > 0; i--) {
      if (a[i] == null || b[i] == null || a[i - 1] == null || b[i - 1] == null) return 0;
      const now = a[i] - b[i], pre = a[i - 1] - b[i - 1];
      if (pre <= 0 && now > 0) return 1;
      if (pre >= 0 && now < 0) return -1;
    }
    return 0;
  }

  function all(v, h, l) {
    return { ma5: sma(v, 5), ma20: sma(v, 20), ma60: sma(v, 60), ma120: sma(v, 120), rsi: rsi(v, 14), kd: kd(v, 9, h, l), macd: macd(v), boll: boll(v, 20, 2) };
  }

  /* 摘要：表格與訊號用。dates、v 等長且沒有空值；筆數不夠回 null。
     高低點看最近一年：官網只給一年，之後累積變長也固定用 12 個月，前後才能比。 */
  function summary(dates, v, h, l) {
    const n = v.length;
    if (n < MIN) return null;
    const s = all(v, h, l), e = n - 1, x = v[e], pct = (a, b) => b ? (a / b - 1) * 100 : null;
    const yr = (+dates[e].slice(0, 4) - 1) + dates[e].slice(4), from = dates.findIndex((d) => d >= yr);
    const y = v.slice(from), hi = Math.max.apply(null, y), lo = Math.min.apply(null, y);
    const a = s.ma5[e], b = s.ma20[e], c = s.ma60[e];
    const o = {
      nav: x, date: dates[e], n: n, d1: pct(x, v[e - 1]), m1: pct(x, v[Math.max(0, e - 21)]),
      ma5: a, ma20: b, ma60: c, ma120: s.ma120[e], b20: pct(x, b), b60: pct(x, c),
      rsi: s.rsi[e], k: s.kd.k[e], d: s.kd.d[e], osc: s.macd.osc[e], oscp: s.macd.osc[e] / x * 100, dif: s.macd.dif[e],
      bu: s.boll.up[e], bl: s.boll.lo[e], pb: s.boll.up[e] === s.boll.lo[e] ? null : (x - s.boll.lo[e]) / (s.boll.up[e] - s.boll.lo[e]) * 100,
      hi: hi, lo: lo, pos: hi === lo ? null : (x - lo) / (hi - lo) * 100, dd: pct(x, hi)
    };
    o.trend = x > a && a > b && b > c ? "bull" : x < a && a < b && b < c ? "bear" : "mix";
    const zero = v.map(() => 0), sig = [], xm = cross(s.ma20, s.ma60, 5), xo = cross(s.macd.osc, zero, 5);
    if (xm) sig.push(xm > 0 ? "gold" : "dead");
    if (xo) sig.push(xo > 0 ? "macdup" : "macddn");
    if (o.rsi >= 70) sig.push("hot"); else if (o.rsi <= 30) sig.push("cold");
    if (o.pb != null && o.pb > 100) sig.push("bbup"); else if (o.pb != null && o.pb < 0) sig.push("bbdn");
    if (hi > lo && x === hi) sig.push("high"); else if (hi > lo && x === lo) sig.push("low");
    o.sig = sig;
    return o;
  }

  const api = { MIN: MIN, sma: sma, ema: ema, rsi: rsi, kd: kd, macd: macd, boll: boll, cross: cross, all: all, summary: summary };
  root.ECO = root.ECO || {};
  root.ECO.ta = api;
})(typeof window === "undefined" ? globalThis : window);
