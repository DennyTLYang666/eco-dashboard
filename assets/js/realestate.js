/* 「不動產 › 國產署標售」：國有財產署標售（fnp.json，政府開放資料）。檔案較大，打開這一頁才載入。經紀業在 brokers.js。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc, $ = (id) => document.getElementById(id);
  const S = { state: "", fnp: null, flt: { city: "", dist: "", kind: "", q: "" }, limit: 30 };
  const when = (iso) => ECO.news.when(iso);
  const n = (v) => v == null ? "—" : Number(v).toLocaleString("en-US");
  const old = (iso, days) => Date.now() - Date.parse(iso) > days * 864e5 ? ' <span class="badge warn">超過 ' + days + " 天沒更新</span>" : "";
  const opts = (list, cur, all) => '<option value="">' + all + "</option>" + list.map((x) => '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? " selected" : "") + ">" + esc(x[0]) + "（" + x[1] + "）</option>").join("");
  function count(list, key) {
    const m = {};
    list.forEach((x) => { const k = key(x); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  /* ---------- 國產署標售 ---------- */
  function hits() {
    const f = S.flt, q = f.q.trim().toLowerCase();
    return S.fnp.items.filter((x) => (!f.city || x.city === f.city) && (!f.dist || x.district === f.dist) && (!f.kind || x.kind === f.kind) && (!q || [x.mark, x.use, x.note, x.batch].join(" ").toLowerCase().includes(q)));
  }
  function fnpRows() {
    const l = hits(), shown = l.slice(0, S.limit);
    $("re-list").innerHTML = '<p class="mut">符合 ' + n(l.length) + ' 筆</p><div class="tablewrap"><table class="mtable"><thead><tr><th>標的</th><th>狀態</th><th class="hide-s">分區</th><th class="r">土地坪數</th><th class="r hide-s">建物坪數</th><th class="r hide-s">公告現值/㎡</th></tr></thead><tbody>' +
      (shown.map((x) => '<tr><td class="wrapc"><b>' + esc(x.district) + "</b> " + esc((x.mark || x.addr || "").replace(x.city + x.district, "")) + '<div class="mut">' + esc([x.share ? "持分 " + x.share : "", x.bid_date ? "開標 " + x.bid_date : "", x.batch || ""].filter(Boolean).join("・")) + "</div></td><td>" + esc(x.kind) + '</td><td class="hide-s">' + esc(x.use || "—") + '</td><td class="r">' + F.num(x.land_ping, 1) + '</td><td class="r hide-s">' + F.num(x.build_ping, 1) + '</td><td class="r hide-s">' + n(x.value_m2) + "</td></tr>").join("") ||
        '<tr><td colspan="6" class="mut">沒有符合條件的標的。</td></tr>') + "</tbody></table></div>" + (l.length > shown.length ? '<button type="button" class="more-btn" data-remore>再顯示 30 筆</button>' : "");
  }
  function fnpBlock() {
    const d = S.fnp;
    if (!d) return "<h2>國有財產署標售</h2><p class=\"mut\">讀不到標售資料（fnp.json），稍後再試。</p>";
    const f = S.flt, scope = d.items.filter((x) => !f.city || x.city === f.city);
    return '<h2>國有財產署標售 <span class="mut sm">' + esc((d.cities || []).join("、")) + '</span></h2><p class="mut">更新 ' + esc(when(d.updated)) + old(d.updated, 4) + "・" + Object.entries(d.counts).map((x) => esc(x[0]) + " " + n(x[1]) + " 筆").join("・") + "</p>" +
      '<div class="ffilters"><input type="search" data-re="q" placeholder="搜尋地段、分區、備註" aria-label="搜尋標的" value="' + esc(f.q) + '"><select data-re="city" aria-label="縣市">' + opts(count(d.items, (x) => x.city), f.city, "全部縣市") + '</select><select data-re="dist" aria-label="行政區">' + opts(count(scope, (x) => x.district), f.dist, "全部行政區") + '</select><select data-re="kind" aria-label="狀態">' + opts(count(d.items, (x) => x.kind), f.kind, "全部狀態") + "</select></div>" +
      '<div id="re-list"></div><p class="note">來源：' + esc(d.source.name) + "（" + esc(d.source.license) + "）。" + esc(d.source.note) + "。</p>";
  }

  function draw() {
    const box = $("estate-fnp");
    if (S.state !== "ok") { box.innerHTML = '<section class="block"><p class="mut">載入中…</p></section>'; return; }
    box.innerHTML = '<section class="block">' + fnpBlock() + "</section>";
    if (S.fnp) fnpRows();
  }

  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-re]");
    if (!el) return;
    S.flt[el.dataset.re] = el.value;
    S.limit = 30;
    if (el.dataset.re === "city") { S.flt.dist = ""; draw(); } else fnpRows();
  });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-remore]")) { S.limit += 30; fnpRows(); } });

  ECO.realestate = {
    reset: () => { S.state = ""; },   // 資料更新後，下次打開重讀
    show: async function () {
      if (S.state) return;
      S.state = "run";
      draw();
      S.fnp = await ECO.load("data/site/fnp.json").catch(() => null);
      S.state = "ok";
      draw();
    }
  };
})();
