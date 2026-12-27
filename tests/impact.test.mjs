/* 重大事件頁（假資料）：node --test tests/impact.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
const el = { impactpage: { innerHTML: "", querySelector: () => null }, "ov-impact": { innerHTML: "" } };
let click;
globalThis.document = { addEventListener: (t, f) => (click = f), getElementById: (i) => el[i] || null };
await import("../assets/js/fmt.js");
await import("../assets/js/impact.js");
const row = (id, h, last) => ({ id, base: ["2026-02-27", 1], h, big: h.map(() => false), last: ["2026-12-24", last] });
const ev = (id, o) => ({ id, date: "2026-02-28", title: id, type: "war", dir: "shock", region: "", ongoing: false, days: 10, summary: "", points: [], src: [{ n: "來源", u: "https://a.test/" }], text: ["一句話"], rows: [], overlap: [], news: [], ...o });
const doc = () => ({
  updated: "2026-12-27T10:00:00+08:00", horizons: [1, 120], note: "說明", recent: [], groups: [],
  symbols: [{ id: "brent", name: "油價", kind: "price" }, { id: "us10y", name: "殖利率", kind: "rate" }], types: [{ id: "war", name: "戰爭" }, { id: "trade", name: "關稅" }],
  events: [ev("新事件", { type: "trade" }), ev("<img src=x>", { ongoing: true, days: 301, rows: [row("brent", [7.26, null], 21.7), row("us10y", [0.09, 0.73], 1.07)], overlap: ["新事件"], news: [{ t: "<b>x</b>", u: "javascript:alert(1)", s: "s", d: "2026-12-26T10:00+08:00" }] })]
});
const press = (attr, v) => click({ target: { closest: () => ({ dataset: { [attr]: v }, classList: { contains: () => false } }) } });

test("預設看進行中的事件；內容有跳脫、不給危險連結", () => {
  ECO.impact.render(doc());
  const h = el.impactpage.innerHTML;
  assert.match(h, /進行中・第 302 天/);
  assert.match(h, /\+7\.3%/); assert.match(h, /\+0\.09/);
  assert.ok(!h.includes("<img src=x>") && !h.includes("<b>x</b>") && !h.includes("javascript:"));
  assert.match(el["ov-impact"].innerHTML, /油價 \+21\.7%/);
});
test("切換類型、事件", () => {
  press("it", "trade");
  assert.match(el.impactpage.innerHTML, /這段期間沒有行情資料/);
  assert.match(el.impactpage.innerHTML, /不到 3 件/);
});
test("資料站還沒有這份檔案：不出錯、概覽不顯示", () => {
  ECO.impact.render(null);
  assert.match(el.impactpage.innerHTML, /還沒有這份資料/);
  assert.equal(el["ov-impact"].innerHTML, "");
});
