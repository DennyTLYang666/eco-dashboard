/* 報價分頁：每個標的剛好出現一次、不會漏掉。node --test tests/ */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, querySelectorAll: () => [] };
globalThis.ECO = { fmt: { esc: String } };
await import("../assets/js/quotes.js");
const t = (id, group) => ({ id, group });
const run = (groups) => ECO.quotes.assign({ groups: Object.entries(groups).map(([g, ids]) => ({ id: g, tiles: ids.map((i) => t(i, g)) })) }).filter((x) => x.tiles.length);
const at = (r, id) => r.filter((x) => x.tiles.some((y) => y.id === id)).map((x) => x.sec.page + "/" + x.sec.title);

test("XAUUSD 在外匯頁第一區，期貨分開放", () => {
  const r = run({ us: ["spx"], metal: ["xau_spot", "xauusd", "gs_ratio"], fx: ["eurusd"], cross: ["eurjpy"] });
  assert.equal(r.find((x) => x.sec.page === "fx").tiles[0].id, "xau_spot");
  assert.deepEqual(at(r, "xauusd"), ["fx/貴金屬期貨與換算"]);
  assert.equal(ECO.quotes.codeOf(t("xau_spot", "metal")), "XAUUSD");
  assert.equal(ECO.quotes.codeOf(t("eurusd", "fx")), "EURUSD");
});
test("舊版資料（黃金放在商品、人民幣放在主要貨幣）也分得對", () => {
  const r = run({ asia: ["twii", "dax", "n225"], fx: ["usdcny", "eurusd"], cmd: ["xauusd", "brent"] });
  assert.deepEqual(at(r, "xauusd"), ["fx/貴金屬期貨與換算"]);
  assert.deepEqual(at(r, "usdcny"), ["fx/亞洲與新興貨幣"]);
  assert.deepEqual(at(r, "dax"), ["stocks/歐洲"]);
  assert.deepEqual(at(r, "brent"), ["cmd/能源與工業金屬"]);
});
test("沒看過的分組放「其他」；每個標的只出現一次", () => {
  const src = { us: ["spx"], ai: ["tw2330", "nvda"], newgroup: ["abc"] }, r = run(src), ids = r.flatMap((x) => x.tiles.map((y) => y.id));
  assert.deepEqual(at(r, "abc"), ["cmd/其他"]);
  assert.deepEqual(ids.slice().sort(), Object.values(src).flat().sort());
});
