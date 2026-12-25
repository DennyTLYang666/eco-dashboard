/* 「不動產 › 經紀業」與「經紀業統計」：桃園市經紀業名冊（re_brokers.json，政府開放資料）。
   清單一列一家公司或一處分處所，點名稱看明細（地址、電話、登記資料、分處所）。
   只放名冊的公開營業資料；不放 591 刊登人、不放 CRM 的內容。檔案較大，打開這兩頁才載入。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc, $ = (id) => document.getElementById(id), PAGE = 50;
  const S = { state: "", doc: null, rows: [], built: false, flt: { q: "", type: "", dist: "", brand: "", biz: "" }, limit: PAGE };
  const n = (v) => v == null ? "—" : Number(v).toLocaleString("en-US");
  const area = (a) => (/市(.{1,3}?區)/.exec(a || "") || [])[1] || "";
  const ext = (href, text) => '<a class="ext" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + " ↗</a>";
  const mapUrl = (a) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);

  /* 電話寫法不一（0910268005、0988-231538、03-4514599#12）→ { show, href }；看不懂的照原樣顯示、不給撥號 */
  function tel(p) {
    const raw = String(p == null ? "" : p).trim();
    if (!raw) return null;
    const m = /^([\d\-()\s]+?)(?:[#*轉]+(\d{1,6}))?(?:\(.*\)|（.*）)?$/.exec(raw);
    let d = m ? m[1].replace(/\D/g, "") : "";
    if (/^9\d{8}$/.test(d) || /^3\d{7}$/.test(d)) d = "0" + d;
    else if (/^\d{7}$/.test(d)) d = "03" + d;
    if (!/^0\d{8,9}$/.test(d)) return { show: raw, href: "" };
    const show = /^09\d{8}$/.test(d) ? d.slice(0, 4) + "-" + d.slice(4, 7) + "-" + d.slice(7) : d.slice(0, 2) + "-" + d.slice(2);
    return { show: show + (m[2] ? " 分機 " + m[2] : ""), href: "tel:" + d + (m[2] ? "," + m[2] : "") };
  }
  const telHtml = (p) => { const t = tel(p); return !t ? '<span class="mut">—</span>' : t.href ? '<a class="ext br-tel" href="' + esc(t.href) + '">' + esc(t.show) + "</a>" : esc(t.show); };

  /* 公司＋分處所攤成一張表；分處所用公司名找總公司，電話沿用公司的 */
  function flatten(d) {
    const hq = new Map(d.brokers.map((b) => [b.name, b]));
    const subs = new Map();
    const a = d.brokers.map((b, i) => Object.assign({ id: "b" + i, type: "公司", dist: b.district || area(b.address), store: "", hqRow: null }, b));
    const c = (d.branches || []).map((x, i) => {
      const row = Object.assign({}, x, { id: "s" + i, type: "分處所", name: x.hq, dist: area(x.address), hqRow: hq.get(x.hq) || null });
      if (!subs.has(x.hq)) subs.set(x.hq, []);
      subs.get(x.hq).push(row);
      return row;
    });
    return a.concat(c).map((r) => Object.assign(r, { subs: subs.get(r.name) || [],
      key: [r.name, r.store, r.brand, r.address, r.ubn, r.reg_no, r.franchisor].join(" ").toLowerCase(), digits: String(r.phone || "").replace(/\D/g, "") }))
      .sort((x, y) => x.dist.localeCompare(y.dist, "zh-Hant") || (x.store || x.name).localeCompare(y.store || y.name, "zh-Hant"));
  }
  /* 每個字詞都要中（空白隔開）；純數字也找電話 */
  function hits(rows, f) {
    const ws = f.q.trim().toLowerCase().replace(/臺/g, "台").split(/\s+/).filter(Boolean);
    return rows.filter((r) => (!f.type || r.type === f.type) && (!f.dist || r.dist === f.dist) && (!f.brand || (f.brand === "-" ? !r.brand : r.brand === f.brand)) && (!f.biz || (r.biz_items || "").includes(f.biz)) &&
      ws.every((w) => { const d = w.replace(/\D/g, ""); return r.key.replace(/臺/g, "台").includes(w) || (/^[\d\-]{4,}$/.test(w) && r.digits.includes(d)); }));
  }
  function count(list, key) {
    const m = {};
    list.forEach((x) => { const k = key(x); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }
  const opts = (list, all) => '<option value="">' + all + "</option>" + list.map((x) => '<option value="' + esc(x[0]) + '">' + esc(x[0]) + "（" + x[1] + "）</option>").join("");
  const head = (d) => '更新 ' + esc(ECO.news.when(d.updated)) + (Date.now() - Date.parse(d.updated) > 40 * 864e5 ? ' <span class="badge warn">超過 40 天沒更新</span>' : "") + "・公司 " + n(d.counts.brokers) + " 家・分處所 " + n(d.counts.branches) + " 處";
  const source = (d) => "來源：" + (d.sources || []).map((x) => ext(x.url, x.name)).join("、") + "（" + esc(d.license) + "）。";
  const none = '<section class="block"><h2>不動產經紀業</h2><p class="mut">讀不到名冊資料（re_brokers.json），稍後再試。</p></section>';

  /* ---------- 清單 ---------- */
  function build() {
    const d = S.doc;
    $("estate-br").innerHTML = '<section class="block"><h2>不動產經紀業 <span class="mut sm">' + esc(d.city) + '</span></h2><p class="mut">' + head(d) + "</p>" +
      '<div class="ffilters"><input type="search" data-br="q" placeholder="找公司、店名、品牌、地址、電話、統編" aria-label="搜尋經紀業">' +
      '<select data-br="type" aria-label="公司或分處所">' + opts(count(S.rows, (r) => r.type), "公司＋分處所") + "</select>" +
      '<select data-br="dist" aria-label="行政區">' + opts(count(S.rows, (r) => r.dist), "全部行政區") + "</select>" +
      '<select data-br="brand" aria-label="品牌">' + opts(count(S.rows, (r) => r.brand), "全部品牌") + '<option value="-">沒有品牌</option></select>' +
      '<select data-br="biz" aria-label="執業項目"><option value="">仲介＋代銷</option><option value="仲介">有做仲介</option><option value="代銷">有做代銷</option></select>' +
      '<button type="button" data-brclear>清除條件</button></div><div id="br-list" aria-live="polite"></div>' +
      '<p class="note">' + source(d) + "點名稱看明細。分處所的名冊沒有電話，列的是總公司電話。</p></section>";
    S.built = true;
    Object.keys(S.flt).forEach((k) => { const el = document.querySelector('[data-br="' + k + '"]'); if (el) el.value = S.flt[k]; });
    list();
  }
  function list() {
    const l = hits(S.rows, S.flt), shown = l.slice(0, S.limit);
    $("br-list").innerHTML = '<p class="hint">符合 ' + n(l.length) + " 筆</p>" + (shown.length ? '<div class="tablewrap"><table class="mtable br-table"><thead><tr><th>名稱</th><th class="hide-s">品牌</th><th class="hide-s">地址</th><th>電話</th></tr></thead><tbody>' +
      shown.map((r) => '<tr><td class="wrapc"><button type="button" class="linkish br-open" data-brid="' + r.id + '">' + esc(r.store || r.name) + "</button>" + (r.store ? '<div class="mut sm">' + esc(r.name) + "・分處所</div>" : "") +
        '<div class="br-m mut sm">' + esc([r.brand, r.address].filter(Boolean).join("・")) + '</div></td><td class="hide-s">' + esc(r.brand || "—") + '</td><td class="hide-s wrapc">' + esc(r.address || "—") + "</td><td>" +
        (r.type === "公司" ? telHtml(r.phone) : r.hqRow && r.hqRow.phone ? telHtml(r.hqRow.phone) + '<div class="mut sm">總公司</div>' : '<span class="mut">—</span>') + "</td></tr>").join("") + "</tbody></table></div>" : '<p class="mut">沒有符合條件的經紀業。</p>') +
      (l.length > shown.length ? '<button type="button" class="more-btn" data-brmore>再顯示 ' + Math.min(PAGE, l.length - shown.length) + " 筆</button>" : "");
  }

  /* ---------- 明細 ---------- */
  function detail(r) {
    const line = (k, html) => html ? "<dt>" + k + "</dt><dd>" + html + "</dd>" : "";
    const addr = (a) => a ? esc(a) + " " + ext(mapUrl(a), "地圖") : '<span class="mut">名冊沒有</span>';
    const b = r.type === "公司" ? r : r.hqRow, others = r.subs.filter((x) => x !== r);
    const phone = r.type === "公司" ? telHtml(r.phone) : b && b.phone ? telHtml(b.phone) + ' <span class="mut sm">總公司電話（名冊沒有分處所電話）</span>' : '<span class="mut">名冊沒有分處所電話</span>';
    const q = [r.name, r.store && !r.store.includes(r.name) ? r.store : ""].filter(Boolean).join(" ");
    return '<dl class="br-dl">' + (r.store ? line("公司", b ? '<button type="button" class="linkish" data-brid="' + b.id + '">' + esc(r.name) + "</button>" : esc(r.name)) : "") +
      line("地址", addr(r.address)) + line("電話", phone) +
      line("品牌", r.brand ? esc(r.brand + (r.kind ? "（" + r.kind + "）" : "")) : "") + line("加盟總部", esc(r.franchisor || "")) +
      (r.store ? line("總公司地址", r.hq_address ? addr(r.hq_address) : "") : "") +
      line("執業項目", esc(r.biz_items || "")) + line(r.store ? "公司狀態" : "狀態", esc(((b || r).reg_state || "").replace(/-$/, ""))) + line(r.store ? "公司登錄號碼" : "登錄號碼", esc((b || r).reg_no || "")) + line("統一編號", esc(r.ubn || "")) + line("組織", esc(r.org_type || "")) + "</dl>" +
      (others.length ? "<h4>" + (r.store ? "同公司其他" : "桃園") + "分處所（" + others.length + '）</h4><ul class="br-subs">' + others.map((x) => '<li><button type="button" class="linkish" data-brid="' + x.id + '">' + esc(x.store) + '</button><div class="mut sm">' + esc(x.address || "") + "</div></li>").join("") + "</ul>" : "") +
      '<p class="links">' + ext("https://www.google.com/search?q=" + encodeURIComponent(q + " 電話"), "找這家店") + '</p><p class="mut sm">政府名冊的登記資料，可能和現況不同；更新 ' + esc(ECO.news.when(S.doc.updated)) + "。</p>";
  }
  function open(id) {
    const r = S.rows.find((x) => x.id === id);
    if (!r) return;
    ECO.dialog.open(r.store || r.name, detail(r));
    const box = document.querySelector("#dlg .dlg-in");
    if (box) box.scrollTop = 0;
  }

  /* ---------- 統計 ---------- */
  function stat() {
    const d = S.doc, co = S.rows.filter((r) => r.type === "公司"), sub = new Map(count(S.rows.filter((r) => r.type === "分處所"), (r) => r.dist)), ds = count(co, (r) => r.dist), mx = ds.length ? ds[0][1] : 1;
    const go = (k, v, t) => '<button type="button" class="linkish" data-brgo="' + k + '" data-v="' + esc(v) + '">' + esc(t || v) + "</button>";
    const biz = (w) => co.filter((r) => (r.biz_items || "") === w).length;
    $("estate-stat").innerHTML = '<section class="block"><h2>經紀業統計 <span class="mut sm">' + esc(d.city) + '</span></h2><p class="mut">' + head(d) + "</p>" +
      '<p class="mut">公司執業項目：只做仲介 ' + n(biz("仲介")) + "・只做代銷 " + n(biz("代銷")) + "・兩種都做 " + n(biz("仲介、代銷")) + "</p>" +
      '<div class="two"><div><h3>各區家數</h3><table class="mtable"><thead><tr><th>行政區</th><th class="r">公司</th><th class="r">分處所</th><th class="barc"></th></tr></thead><tbody>' +
      ds.map((x) => "<tr><td>" + go("dist", x[0]) + '</td><td class="r">' + x[1] + '</td><td class="r">' + (sub.get(x[0]) || 0) + '</td><td class="barc"><i style="width:' + Math.round(x[1] / mx * 100) + '%"></i></td></tr>').join("") + "</tbody></table></div>" +
      '<div><h3>品牌（前 15，公司＋分處所）</h3><table class="mtable"><thead><tr><th>品牌</th><th class="r">據點</th></tr></thead><tbody>' + count(S.rows, (r) => r.brand).slice(0, 15).map((x) => "<tr><td>" + go("brand", x[0]) + '</td><td class="r">' + x[1] + "</td></tr>").join("") + "</tbody></table></div></div>" +
      '<p class="note">' + source(d) + "點行政區或品牌看清單。品牌由加盟總部與公司名稱判斷，沒有標示的不列入。</p></section>";
  }

  function draw() {
    if (S.state !== "ok") return ["estate-br", "estate-stat"].forEach((k) => ($(k).innerHTML = '<section class="block"><p class="mut">載入中…</p></section>'));
    if (!S.doc) return ["estate-br", "estate-stat"].forEach((k) => ($(k).innerHTML = none));
    build();
    stat();
  }

  const pick = (e) => { const el = e.target.closest("[data-br]"); if (!el) return; S.flt[el.dataset.br] = el.value; S.limit = PAGE; list(); };
  document.addEventListener("input", pick);
  document.addEventListener("click", (e) => {
    const t = (sel) => e.target.closest(sel);
    let b;
    if ((b = t("[data-brid]"))) return open(b.dataset.brid);
    if (t("[data-brmore]")) { S.limit += PAGE; return list(); }
    if (t("[data-brclear]")) { S.flt = { q: "", type: "", dist: "", brand: "", biz: "" }; S.limit = PAGE; return build(); }
    if ((b = t("[data-brgo]"))) { S.flt = { q: "", type: "", dist: "", brand: "", biz: "", [b.dataset.brgo]: b.dataset.v }; S.limit = PAGE; build(); location.hash = "#estate/br"; }
  });

  ECO.brokers = {
    _t: { tel: tel, flatten: flatten, hits: hits, detail: (doc, r) => { S.doc = doc; return detail(r); } },
    reset: () => { S.state = ""; },   // 資料更新後，下次打開重讀；搜尋條件留著
    show: async function () {
      if (S.state) return;
      S.state = "run";
      if (!S.built) draw();
      S.doc = await ECO.load("data/site/re_brokers.json").catch(() => null);
      S.rows = S.doc ? flatten(S.doc) : [];
      S.state = "ok";
      draw();
    }
  };
})();
