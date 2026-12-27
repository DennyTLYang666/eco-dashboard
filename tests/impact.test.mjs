/* 重大事件頁（假資料）：node --test tests/impact.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
const el = { impactpage: { innerHTML: "", querySelector: () => null, scrollIntoView() {} }, "ov-impact": { innerHTML: "" } };
let click;
globalThis.document = { addEventListener: (t, f) => (click = f), getElementById: (i) => el[i] || null };
await import("../assets/js/fmt.js");
await import("../assets/js/impact.js");
const html = () => el.impactpage.innerHTML;
const row = (id, h, last) => ({ id, base: ["2026-02-27", 1], h, big: h.map(() => false), last: ["2026-12-24", last] });
const ev = (id, o) => ({ id, date: "2026-02-28", title: id, type: "war", dir: "shock", region: "", ongoing: false, days: 10, summary: "", points: [], src: [{ n: "來源", u: "https://a.test/" }], text: ["一句話"], rows: [], overlap: [], news: [], ...o });
const types = [{ id: "war", name: "戰爭" }, { id: "trade", name: "關稅" }];
const doc = () => ({
  updated: "2026-12-27T10:00:00+08:00", horizons: [1, 120], note: "說明", groups: [], types,
  symbols: [{ id: "brent", name: "油價", kind: "price" }, { id: "us10y", name: "殖利率", kind: "rate" }],
  events: [ev("自動事件", { type: "trade", dir: "news", auto: true, n: 9 }), ev("<img src=x>", { ongoing: true, days: 301, rows: [row("brent", [7.26, null], 21.7), row("us10y", [0.09, 0.73], 1.07)], overlap: ["自動事件"], news: [{ t: "<b>x</b>", u: "javascript:alert(1)", s: "s", d: "2026-12-26T10:00+08:00" }] })]
});
const at = (h) => new Date(Date.now() - h * 36e5).toISOString().slice(0, 16) + "+00:00";
const news = (t, ty, h, o) => ({ id: t, t, u: "https://n.test/x", s: "甲報", d: at(h), ty, n: 1, ...o });
const major = () => ({
  updated: "2026-12-27T22:00:00+08:00", recent_days: 30, types: types.map((t) => ({ ...t, newest: at(1) })),
  items: [news("剛發生還沒有行情", "trade", 1), news("<i>壞標題</i>", "trade", 2, { u: "javascript:alert(1)", also: [{ s: "乙", t: "x", u: "javascript:1" }] }), news("戰事大條", "war", 5, { n: 8, mv: { twii: -1.24, brent: 3.1 } }), news("二十天前的大事", "war", 480, { n: 30 })]
});
const btn = (attr, v) => ({ dataset: { [attr]: v }, classList: { contains: () => false } });
const press = (attr, v) => click({ target: { closest: () => btn(attr, v) } });
const tick = () => new Promise((r) => setTimeout(r, 5));

test("最新新聞：沒有市場影響也列；每類看最近的；內容有跳脫、不給危險連結", () => {
  ECO.impact.render(doc(), major());
  const h = html();
  assert.match(h, /剛發生還沒有行情/); assert.match(h, /新聞後還沒有收盤價/);
  assert.match(h, /台股 <span class="down">−1\.2%/); assert.match(h, /8 家報導/);
  assert.ok(!h.includes("二十天前的大事"), "總覽只放每類最近 3 天的");
  assert.ok(!h.includes("<i>壞標題") && !h.includes("javascript:"));
  assert.match(el["ov-impact"].innerHTML, /戰事大條[\s\S]*剛發生還沒有行情/);
});
test("選類型看全部；切到事後影響預設看最新一件", () => {
  press("it", "war");
  assert.match(html(), /戰事大條[\s\S]*二十天前的大事/);
  press("it", ""); press("iv", "events");
  assert.match(html(), /依新聞自動列入・9 家報導/);
  press("im", "<img src=x>");
  assert.match(html(), /進行中・第 302 天/); assert.match(html(), /\+7\.3%/); assert.match(html(), /\+0\.09/);
  assert.ok(!html().includes("<img src=x>") && !html().includes("<b>x</b>") && !html().includes("javascript:"));
});
test("舊新聞與回測：打開才載入，失敗有說明", async () => {
  const asked = [];
  const st = (med, up) => ({ n: 20, med, up });
  ECO.dataUrl = (p) => "https://d.test/" + p;
  ECO.load = async (p) => {
    asked.push(p);
    if (p.endsWith("backtest.json")) return { from: "2023-12-01", items: 5000, horizons: [0, 5], note: "說明", base: [{ id: "brent", h: [st(0.1, 52), st(0.3, 55)] }], groups: [{ type: "war", days: 40, rows: [{ id: "brent", h: [st(1.2, 70), null] }] }] };
    if (p.endsWith("index.json")) return { months: [{ m: "2025-04", n: 200, ty: { war: 40, trade: 60 } }] };
    if (p.endsWith("2025-04.json")) return { items: [{ ...news("對等關稅", "trade", 0), d: "2025-04-03T16:00+08:00" }] };
    throw new Error("x");
  };
  press("iv", "back");
  await tick();
  assert.match(html(), /40 個大新聞日/); assert.match(html(), /\+1\.2%/); assert.match(html(), /平常 \+0\.1%（52%）/); assert.match(html(), /backtest\.csv/);
  press("mon", "2025-04"); await tick();
  assert.match(html(), /對等關稅/); assert.match(html(), /2025-04-03/);
  press("mon", "2025-05"); await tick();
  assert.match(html(), /載入 2025-05 失敗/);
  assert.equal(asked.filter((p) => p.endsWith("index.json")).length, 1);
});
test("資料站還沒有檔案：不出錯、概覽不顯示", () => {
  ECO.impact.render(doc(), null);
  assert.equal(el["ov-impact"].innerHTML, "");
  press("iv", "news");
  assert.match(html(), /還沒有最新重大新聞/);
  ECO.impact.render(null, null);
  assert.match(html(), /還沒有這份資料/);
});
