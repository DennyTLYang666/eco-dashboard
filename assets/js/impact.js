/* 「新聞 › 重大事件」：戰爭、關稅、金融動盪、天災等事件的經過，與事後市場變化。資料由資料站 impact.json 提供（規則式計算，不是預測）。
   也負責概覽「重點新聞」上方的一行摘要。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc;
  const S = { doc: null, id: "", type: "", box: null };
  const HN = { 1: "第 1 天", 5: "1 週", 20: "1 個月", 60: "3 個月", 120: "半年" };
  const hname = (n) => HN[n] || n + " 天";
  const typeName = (id) => ((S.doc.types || []).find((t) => t.id === id) || { name: id }).name;
  const val = (v, kind) => (v == null ? '<span class="mut">—</span>' : '<span class="' + F.dir(+v.toFixed(kind === "rate" ? 2 : 1)) + '">' + (kind === "rate" ? F.sign(v, 2, "") : F.sign(v, 1, "%")) + "</span>");
  const link = (u, t) => (/^https:\/\//.test(u || "") ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(t) + "</a>" : esc(t));
  const badge = (e) => '<span class="badge">' + esc(typeName(e.type)) + "</span>" + (e.dir === "relief" ? '<span class="badge">緩和</span>' : "") + (e.ongoing ? '<span class="badge warn">進行中・第 ' + (e.days + 1) + " 天</span>" : "");
  /* 預設看最近發生、還在進行中的；沒有就看最新一件 */
  const first = (l) => (l.find((e) => e.ongoing) || l[0] || {}).id || "";
  const shown = () => S.doc.events.filter((e) => !S.type || e.type === S.type);

  function table(head, rows) {
    return '<div class="im-wrap"><table class="mtable im-t"><thead><tr><th>標的</th>' + head.map((h) => '<th class="r">' + h + "</th>").join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }
  const nm = (s) => esc(s.name) + (s.kind === "rate" ? '<small class="mut">（百分點）</small>' : "");

  function newsList(l) {
    return '<ul class="news">' + l.map((n) => "<li>" + link(n.u, n.t) + '<span class="mut">' + esc([n.s, F.md((n.d || "").slice(0, 10)), n.n > 1 ? n.n + " 家報導" : ""].filter(Boolean).join("・")) + "</span></li>").join("") + "</ul>";
  }

  function detail(e) {
    const D = S.doc, by = {};
    e.rows.forEach((r) => (by[r.id] = r));
    const rows = D.symbols.filter((s) => by[s.id]).map((s) => {
      const r = by[s.id];
      return '<tr><td class="nm">' + nm(s) + "</td>" + r.h.map((v, i) => '<td class="r' + (r.big[i] ? " im-big" : "") + '">' + val(v, s.kind) + "</td>").join("") +
        '<td class="r">' + val(r.last && r.last[1], s.kind) + "</td></tr>";
    });
    const near = (e.overlap || []).map((id) => D.events.find((x) => x.id === id)).filter(Boolean);
    return '<section class="block im-d"><h2>' + esc(e.title) + '</h2><p class="im-meta"><b>' + esc(e.date) + "</b>" + (e.region ? "<span>" + esc(e.region) + "</span>" : "") + badge(e) + "</p>" +
      "<p>" + esc(e.summary) + "</p>" +
      (e.points.length ? '<ul class="im-tl">' + e.points.map((p) => "<li><b>" + esc(p.d) + "</b>" + esc(p.t) + "</li>").join("") + "</ul>" : "") +
      "<h3>事後影響</h3>" + (rows.length ? '<ul class="im-say">' + e.text.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>" +
        table(D.horizons.map(hname).concat("至今"), rows) +
        '<p class="note">都是和「事件前最後一個收盤」比的累計變化，時間以交易日計（1 個月＝20 個交易日）。<span class="im-big im-key">有底色</span>＝超過平常波動的 2 倍；—＝還沒到那一天。</p>'
        : '<p class="mut">這段期間沒有行情資料。</p>') +
      (near.length ? '<p class="note im-warn">之後半年內還發生：' + near.map((x) => '<button type="button" class="linkish" data-im="' + esc(x.id) + '">' + esc(x.date + " " + x.title) + "</button>").join("、") + "。後段的變化不能全算在這件事上。</p>" : "") +
      (e.news.length ? "<h3>相關新聞</h3>" + newsList(e.news) : "") +
      '<p class="note">事件來源：' + e.src.map((s) => link(s.u, s.n)).join("、") + "</p></section>";
  }

  function compare() {
    const D = S.doc, g = (D.groups || []).filter((x) => !S.type || x.type === S.type), t = (D.types || []).find((x) => x.id === S.type);
    let h = g.map((x) => {
      const by = {};
      x.rows.forEach((r) => (by[r.id] = r));
      return "<h3>" + esc(typeName(x.type)) + ' <span class="mut sm">' + x.n + " 件衝擊事件的中位數，括號是上漲次數／件數</span></h3>" + table(D.horizons.map(hname), D.symbols.filter((s) => by[s.id]).map((s) =>
        '<tr><td class="nm">' + nm(s) + "</td>" + by[s.id].h.map((c) => '<td class="r">' + (c ? val(c.med, s.kind) + '<small class="mut">（' + c.up + "／" + c.n + "）</small>" : val(null)) + "</td>").join("") + "</tr>"));
    }).join("");
    if (!h) h = '<p class="mut">這一類還不到 3 件，樣本太少，不列中位數。</p>';
    const path = t ? [t] : (D.types || []).filter((x) => g.some((y) => y.type === x.id));
    return '<section class="block im-c"><h2>同類事件比較</h2>' + h + path.map((x) => '<p class="note"><b>' + esc(x.name) + "</b>：" + esc(x.path || "") + "（一般說明，不是預測）</p>").join("") + "</section>";
  }

  function paint() {
    const D = S.doc, l = shown();
    if (!l.some((e) => e.id === S.id)) S.id = first(l);
    const e = l.find((x) => x.id === S.id), types = (D.types || []).filter((t) => D.events.some((x) => x.type === t.id));
    S.box.innerHTML = '<div class="nf-head"><h2>重大事件與事後影響</h2><span class="mut">更新於 ' + F.tpe(new Date(D.updated), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + "・" + D.events.length + " 件</span></div>" +
      '<div class="tchips" role="group" aria-label="事件類型"><button type="button" data-it=""' + (S.type ? "" : ' class="on"') + ">全部</button>" + types.map((t) =>
        '<button type="button" data-it="' + esc(t.id) + '"' + (S.type === t.id ? ' class="on"' : "") + ">" + esc(t.name) + "</button>").join("") + "</div>" +
      '<div class="im-grid"><nav class="im-list" aria-label="事件清單">' + l.map((x) => '<button type="button" data-im="' + esc(x.id) + '"' + (x.id === S.id ? ' class="on" aria-current="true"' : "") + "><small>" + esc(x.date) + (x.ongoing ? "・進行中" : "") + "</small><b>" + esc(x.title) + "</b></button>").join("") + "</nav>" +
      '<div class="im-main">' + (e ? detail(e) : "") + compare() +
      ((D.recent || []).length ? '<section class="block"><h2>最近的重大新聞 <span class="mut sm">還沒列入上面事件的</span></h2>' + newsList(D.recent) + "</section>" : "") +
      '<p class="note">' + esc(D.note) + "</p></div></div>";
    aim();
  }
  /* 手機的清單是左右滑：把目前選的捲進畫面（分頁打開後才量得到位置） */
  function aim() {
    const n = S.box && S.box.querySelector(".im-list"), b = n && n.querySelector(".on");
    if (b) n.scrollLeft = b.offsetLeft - n.offsetLeft - 8;
  }

  /* 概覽一行：最近一件進行中的事件，和油價、台股從事件前到現在的變化 */
  function brief() {
    const el = document.getElementById("ov-impact");
    if (!el) return;
    const e = S.doc && S.doc.events.find((x) => x.ongoing && x.rows.length);
    const one = (id, name) => { const r = e.rows.find((x) => x.id === id); return r && r.last ? name + " " + F.sign(r.last[1], 1, "%") : ""; };
    el.innerHTML = e ? '<a class="fedline" href="#news/impact"><b>' + esc(e.title) + "</b>（第 " + (e.days + 1) + " 天）" + [one("brent", "油價"), one("twii", "台股")].filter(Boolean).map((t, i) => (i ? "、" : "：事件至今 ") + t).join("") + "</a>" : "";
  }

  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest("#impactpage [data-im],#impactpage [data-it]");
    if (!b) return;
    if (b.dataset.it != null) S.type = b.dataset.it;
    else { S.id = b.dataset.im; if (S.type && !shown().some((x) => x.id === S.id)) S.type = ""; }
    paint();
    /* 手機的清單在內容上方：點了事件就捲到內容 */
    if (b.dataset.im) { const m = S.box.querySelector(".im-main"); if (m && m.getBoundingClientRect().top > innerHeight * 0.6 || b.classList.contains("linkish")) m.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });

  ECO.impact = {
    aim: aim,
    render(doc) {
      S.doc = doc && Array.isArray(doc.events) && doc.events.length ? doc : null;
      brief();
      S.box = document.getElementById("impactpage");
      if (!S.box) return;
      if (S.doc) paint();
      else S.box.innerHTML = '<section class="block"><h2>重大事件與事後影響</h2><p class="mut">資料站還沒有這份資料，更新一次之後就會出現。</p></section>';
    }
  };
})();
