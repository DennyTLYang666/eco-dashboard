/* 經紀業清單與明細（假資料）：node --test tests/brokers.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, getElementById: () => null };
await import("../assets/js/fmt.js");
ECO.news = { when: () => "12/25" };
await import("../assets/js/brokers.js");
const T = ECO.brokers._t;
const doc = {
  updated: "2026-12-25T00:00:00+08:00",
  brokers: [
    { name: "喆測不動產有限公司", address: "桃園市甲區一路1號", district: "甲區", phone: "03-0000000", brand: "測慶", kind: "加盟", franchisor: "測慶總部", biz_items: "仲介", ubn: "00000001", reg_no: "H1-1", reg_state: "執業中-" },
    { name: "<b>壞</b>有限公司", address: "桃園市乙區二路2號", district: "乙區", phone: "0900000001", brand: null, biz_items: "代銷", ubn: null }],
  branches: [
    { hq: "喆測不動產有限公司", store: "永安辦事處", address: "桃園市乙區三路3號", brand: "測慶", kind: "加盟", hq_address: "桃園市甲區一路1號", ubn: "00000001" },
    { hq: "外縣市有限公司", store: "桃園店", address: "桃園市甲區四路4號", brand: null, hq_address: "臺北市五路5號" }]
};
const rows = T.flatten(doc), f = (x) => ({ q: "", type: "", dist: "", brand: "", biz: "", ...x });
const names = (x) => T.hits(rows, f(x)).map((r) => r.store || r.name).sort();

test("電話：各種寫法、掉了 0、分機；看不懂的不給撥號", () => {
  const t = (p) => { const r = T.tel(p); return r && [r.show, r.href]; };
  assert.deepEqual(t("910268005"), ["0910-268-005", "tel:0910268005"]);
  assert.deepEqual(t("0988-231538"), ["0988-231-538", "tel:0988231538"]);
  assert.deepEqual(t("03-4514599"), ["03-4514599", "tel:034514599"]);
  assert.deepEqual(t("4514599"), ["03-4514599", "tel:034514599"]);
  assert.deepEqual(t("02-12345678"), ["02-12345678", "tel:0212345678"]);
  assert.deepEqual(t("03-4514599#123"), ["03-4514599 分機 123", "tel:034514599,123"]);
  assert.deepEqual(t("03-4514599(代辦)"), ["03-4514599", "tel:034514599"]);
  assert.deepEqual(t("0912-34"), ["0912-34", ""]);
  assert.equal(t(""), null); assert.equal(t(null), null);
});
test("清單：公司與分處所一起找，條件要全部符合", () => {
  assert.equal(rows.length, 4);
  assert.deepEqual(names({ q: "喆測" }), ["喆測不動產有限公司", "永安辦事處"].sort());
  assert.deepEqual(names({ q: "喆測 永安" }), ["永安辦事處"]);
  assert.deepEqual(names({ q: "0900-000" }), ["<b>壞</b>有限公司"]);
  assert.deepEqual(names({ q: "00000001", type: "公司" }), ["喆測不動產有限公司", "<b>壞</b>有限公司"].sort());   // 統編、電話都找
  assert.deepEqual(names({ dist: "乙區" }), ["<b>壞</b>有限公司", "永安辦事處"].sort());
  assert.deepEqual(names({ brand: "-" }), ["<b>壞</b>有限公司", "桃園店"].sort());
  assert.deepEqual(names({ biz: "代銷" }), ["<b>壞</b>有限公司"]);
});
test("明細：地址、電話；分處所用總公司電話並註明；內容有跳脫", () => {
  const by = (n) => rows.find((r) => (r.store || r.name) === n);
  const a = T.detail(doc, by("喆測不動產有限公司"));
  assert.match(a, /桃園市甲區一路1號/); assert.match(a, /tel:030000000/); assert.match(a, /桃園分處所（1）/); assert.match(a, /執業中</);
  const b = T.detail(doc, by("永安辦事處"));
  assert.match(b, /桃園市乙區三路3號/); assert.match(b, /總公司電話（名冊沒有分處所電話）/); assert.match(b, /H1-1/);
  assert.match(T.detail(doc, by("桃園店")), /名冊沒有分處所電話/);
  assert.ok(!T.detail(doc, by("<b>壞</b>有限公司")).includes("<b>壞"));
});
