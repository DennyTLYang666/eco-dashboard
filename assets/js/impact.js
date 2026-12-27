/* 「新聞 › 重大事件」，三個檢視：最新新聞（major.json，每類最新的，有沒有市場影響都列）、事後影響（impact.json）、舊新聞與回測（major/，打開才載入）。
   都是資料站規則式計算，不是預測。也負責概覽「重點新聞」上方的幾行摘要。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc;
  const S = { doc: null, major: null, view: "news", id: "", type: "", box: null, back: null, backMsg: "", months: {}, month: "", monMsg: "" };
  const HN = { 1: "第 1 天", 5: "1 週", 20: "1 個月", 60: "3 個月", 120: "半年" };
  const hname = (n) => HN[n] || n + " 天";
  const typeName = (id) => ([].concat((S.major || {}).types || [], (S.doc || {}).types || []).find((t) => t.id === id) || { name: id }).name;
  const val = (v, kind) => (v == null ? '<span class="mut">—</span>' : '<span class="' + F.dir(+v.toFixed(kind === "rate" ? 2 : 1)) + '">' + (kind === "rate" ? F.sign(v, 2, "") : F.sign(v, 1, "%")) + "</span>");
  const link = (u, t) => (/^https:\/\//.test(u || "") ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(t) + "</a>" : esc(t));
  const badge = (e) => '<span class="badge">' + esc(typeName(e.type)) + "</span>" + (e.dir === "relief" ? '<span class="badge">緩和</span>' : "") + (e.auto ? '<span class="badge">依新聞自動列入・' + e.n + " 家報導</span>" : "") + (e.ongoing ? '<span class="badge warn">進行中・第 ' + (e.days + 1) + " 天</span>" : "");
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
      (e.summary ? "<p>" + esc(e.summary) + "</p>" : "") +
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
    if (!h) h = '<p class="mut">這一類人工查證過的事件還不到 3 件，不列中位數；新聞數量較多的統計在「舊新聞與回測」。</p>';
    const path = t ? [t] : (D.types || []).filter((x) => g.some((y) => y.type === x.id));
    return '<section class="block im-c"><h2>同類事件比較</h2>' + h + path.filter((x) => x.path).map((x) => '<p class="note"><b>' + esc(x.name) + "</b>：" + esc(x.path) + "（一般說明，不是預測）</p>").join("") + "</section>";
  }

  /* ---------- 最新重大新聞（major.json）：有沒有市場影響都列，新的在前 ---------- */
  const when = (d) => F.tpe(new Date(d), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const MV = [["twii", "台股"], ["spx", "美股"], ["brent", "油價"]];
  function itemHtml(n, old) {
    const mv = MV.filter((m) => n.mv && n.mv[m[0]] != null).map((m) => m[1] + " " + val(n.mv[m[0]]));
    const also = (n.also || []).map((a) => link(a.u, a.s)).join("、");
    return "<li>" + link(n.u, n.t) + '<span class="mut">' + esc([n.s, old ? n.d.slice(0, 10) : when(n.d), n.n > 1 ? n.n + " 家報導" : ""].filter(Boolean).join("・")) + (also ? "・另見 " + also : "") + "</span>" +
      (old ? "" : '<span class="im-mv">' + (mv.length ? "新聞後至今 " + mv.join("　") : '<span class="mut">新聞後還沒有收盤價</span>') + "</span>") + "</li>";
  }
  const byHot = (a, b) => b.n - a.n || (a.d < b.d ? 1 : -1), byNew = (a, b) => (a.d < b.d ? 1 : -1);
  /* 每一類最近 3 天裡報導最多的幾則，保證每類都看得到新的 */
  function lately(items, k) {
    const top = items.reduce((m, x) => (x.d > m ? x.d : m), ""), lim = Date.parse(top) - 3 * 864e5;
    const out = [], pairs = (t) => { const s = new Set(); for (let i = 0; i < t.length - 1; i++) if (/^[一-鿿]{2}$/.test(t.slice(i, i + 2))) s.add(t.slice(i, i + 2)); return s; };
    items.filter((x) => Date.parse(x.d) >= lim).sort(byHot).forEach((x) => {  // 講同一件事的（4 個以上相同的兩字詞）總覽只放一則，點「看全部」都看得到
      const p = pairs(x.t);
      if (out.length < k && !out.some((o) => [...o.p].filter((w) => p.has(w)).length >= 4)) out.push({ x: x, p: p });
    });
    return out.map((o) => o.x).sort(byNew);
  }
  function byDay(items, old) {
    const g = {};
    items.forEach((x) => (g[x.d.slice(0, 10)] = g[x.d.slice(0, 10)] || []).push(x));
    return Object.keys(g).sort().reverse().map((d) => "<h3>" + esc(d) + '（' + F.wd(d) + '） <span class="mut sm">' + g[d].length + ' 則</span></h3><ul class="news">' + g[d].sort(byHot).map((n) => itemHtml(n, old)).join("") + "</ul>").join("");
  }
  function latest() {
    const M = S.major;
    if (!M) return '<section class="block"><p class="mut">資料站還沒有最新重大新聞，更新一次之後就會出現。</p></section>';
    const note = '<p class="note">每類各自抓最新報導，不管有沒有影響市場都列。同一件事只列一則，「N 家報導」越多代表越受關注。「新聞後至今」從新聞出來前最後一個收盤算到最新收盤，不代表是這則新聞造成的。</p>';
    if (S.type) {
      const l = M.items.filter((x) => x.ty === S.type);
      return '<section class="block">' + (l.length ? byDay(l) : '<p class="mut">最近 ' + M.recent_days + " 天沒有這一類的新聞。</p>") + note + "</section>";
    }
    return '<div class="im-cards">' + M.types.map((t) => {
      const l = M.items.filter((x) => x.ty === t.id);
      return '<section class="block"><h2>' + esc(t.name) + ' <span class="mut sm">' + (t.newest ? "最新 " + when(t.newest) : "最近 " + M.recent_days + " 天沒有") + "</span></h2>" +
        (l.length ? '<ul class="news">' + lately(l, 5).map((n) => itemHtml(n)).join("") + '</ul><button type="button" class="linkish im-more" data-it="' + esc(t.id) + '">看全部 ' + l.length + " 則 ›</button>" : "") + "</section>";
    }).join("") + "</div>" + note;
  }

  /* ---------- 舊新聞與回測：打開才載入 ---------- */
  function backHtml() {
    const B = S.back, name = (id) => ((S.doc && S.doc.symbols.find((x) => x.id === id)) || { name: id, kind: "price" });
    if (!B) return '<section class="block"><p class="mut">' + (S.backMsg || "載入中…") + "</p></section>";
    const g = B.bt.groups.filter((x) => !S.type || x.type === S.type), base = {};
    B.bt.base.forEach((r) => (base[r.id] = r.h));
    const cell = (c, b, k) => '<td class="r">' + (c ? val(c.med, k) + '<small class="mut">（' + c.up + "%）</small>" + (b ? '<small class="mut im-base">平常 ' + (k === "rate" ? F.sign(b.med, 2, "") : F.sign(b.med, 1, "%")) + "（" + b.up + "%）</small>" : "") : val(null)) + "</td>";
    const tables = g.map((x) => "<h3>" + esc(typeName(x.type)) + ' <span class="mut sm">' + x.days + " 個大新聞日</span></h3>" + table(B.bt.horizons.map((n) => (n ? "再過 " + hname(n).replace("第 ", "") : "首日")), x.rows.map((r) => {
      const s = name(r.id);
      return '<tr><td class="nm">' + nm(s) + "</td>" + r.h.map((c, i) => cell(c, (base[r.id] || [])[i], s.kind)).join("") + "</tr>";
    })).replace("im-t", "im-t im-bt")).join("");
    const ms = B.idx.months, m = S.month, doc = S.months[m], list = doc ? doc.filter((x) => !S.type || x.ty === S.type) : null;
    return '<section class="block"><h2>大新聞之後，市場怎麼走 <span class="mut sm">' + esc(B.bt.from || "") + " 起，" + B.bt.items + " 件新聞</span></h2>" +
      (tables || '<p class="mut">這一類還沒有足夠的大新聞日。</p>') +
      '<p class="note">首日＝新聞出來後第一個交易日（和前一個收盤比）；後面幾欄從首日收盤起算。大字＝變化的中位數，括號＝上漲比例；「平常」＝同期間任何一天起算的結果，兩者差不多就表示新聞沒有明顯影響。' + esc(B.bt.note) + "</p>" +
      '<p><a href="' + esc(ECO.dataUrl("data/site/major/backtest.csv")) + '" download>下載逐則明細（CSV，可用 Excel 開）</a></p></section>' +
      '<section class="block"><h2>舊新聞</h2><div class="tchips im-ms" role="group" aria-label="月份">' + ms.map((x) => '<button type="button" data-mon="' + esc(x.m) + '"' + (x.m === m ? ' class="on"' : "") + ">" + esc(x.m) + " " + (S.type ? x.ty[S.type] || 0 : x.n) + "</button>").join("") + "</div>" +
      (list ? (list.length ? byDay(list, true) : '<p class="mut">這個月沒有這一類的新聞。</p>') : '<p class="mut">' + (S.monMsg || "選一個月份看當月的重大新聞。") + "</p>") + "</section>";
  }
  async function loadBack() {
    if (S.back) return;
    S.backMsg = "";
    try {
      const r = await Promise.all([ECO.load("data/site/major/backtest.json"), ECO.load("data/site/major/index.json")]);
      S.back = { bt: r[0], idx: r[1] };
    } catch (e) { S.backMsg = "目前讀不到回測資料，請稍後再試。"; }
    if (S.view === "back") paint();
  }
  async function loadMonth(m) {
    S.month = m; S.monMsg = "載入 " + m + "…"; paint();
    if (!S.months[m]) {
      try { S.months[m] = (await ECO.load("data/site/major/" + m + ".json")).items; } catch (e) { S.monMsg = "載入 " + m + " 失敗，請再點一次。"; }
    }
    if (S.month === m && S.view === "back") paint();
  }

  /* ---------- 事後影響 ---------- */
  function events() {
    if (!S.doc) return '<section class="block"><p class="mut">資料站還沒有事後影響的資料，更新一次之後就會出現。</p></section>';
    const D = S.doc, l = shown();
    if (!l.some((e) => e.id === S.id)) S.id = (l[0] || {}).id || "";
    const e = l.find((x) => x.id === S.id);
    return '<div class="im-grid"><nav class="im-list" aria-label="事件清單">' + l.map((x) => '<button type="button" data-im="' + esc(x.id) + '"' + (x.id === S.id ? ' class="on" aria-current="true"' : "") + "><small>" + esc(x.date) + "・" + esc(typeName(x.type)) + (x.ongoing ? "・進行中" : "") + "</small><b>" + esc(x.title) + "</b></button>").join("") + "</nav>" +
      '<div class="im-main">' + (e ? detail(e) : '<section class="block"><p class="mut">這一類還沒有事件。</p></section>') + compare() + '<p class="note">' + esc(D.note) + "</p></div></div>";
  }

  const VIEWS = [["news", "最新新聞"], ["events", "事後影響"], ["back", "舊新聞與回測"]];
  function paint() {
    const types = (S.major || S.doc).types, up = (S.major || S.doc).updated;
    S.box.innerHTML = '<div class="nf-head"><h2>重大事件</h2><span class="mut">更新於 ' + when(up) + "</span></div>" +
      '<div class="seg im-seg" role="group" aria-label="檢視">' + VIEWS.map((v) => '<button type="button" data-iv="' + v[0] + '"' + (S.view === v[0] ? ' class="on"' : "") + ">" + v[1] + "</button>").join("") + "</div>" +
      '<div class="tchips" role="group" aria-label="事件類型"><button type="button" data-it=""' + (S.type ? "" : ' class="on"') + ">全部</button>" + types.map((t) =>
        '<button type="button" data-it="' + esc(t.id) + '"' + (S.type === t.id ? ' class="on"' : "") + ">" + esc(t.name) + "</button>").join("") + "</div>" +
      '<div class="im-body">' + (S.view === "news" ? latest() : S.view === "events" ? events() : backHtml()) + "</div>";
    aim();
  }
  /* 手機的清單是左右滑：把目前選的捲進畫面（分頁打開後才量得到位置） */
  function aim() {
    const n = S.box && S.box.querySelector(".im-list"), b = n && n.querySelector(".on");
    if (b) n.scrollLeft = b.offsetLeft - n.offsetLeft - 8;
  }

  /* 概覽：最近 3 天報導最多的 3 件，每類最多一件 */
  function brief() {
    const el = document.getElementById("ov-impact");
    if (!el) return;
    const l = S.major ? S.major.types.map((t) => lately(S.major.items.filter((x) => x.ty === t.id), 99).sort(byHot)[0]).filter((x) => x && Date.now() - Date.parse(x.d) < 4 * 864e5).sort(byHot).slice(0, 3) : [];
    el.innerHTML = l.map((x) => '<a class="fedline" href="#news/impact"><b>' + esc(typeName(x.ty)) + "</b>　" + esc(x.t) + ' <span class="mut">' + when(x.d) + "</span></a>").join("");
  }

  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest("#impactpage [data-im],#impactpage [data-it],#impactpage [data-iv],#impactpage [data-mon]");
    if (!b) return;
    const d = b.dataset;
    if (d.mon) { loadMonth(d.mon); return; }
    if (d.iv) S.view = d.iv;
    else if (d.it != null) S.type = d.it;
    else { S.id = d.im; if (S.type && !shown().some((x) => x.id === S.id)) S.type = ""; }
    paint();
    if (S.view === "back") loadBack();
    if (b.classList.contains("im-more")) S.box.scrollIntoView({ block: "start" });
    /* 手機的清單在內容上方：點了事件就捲到內容 */
    if (d.im) { const m = S.box.querySelector(".im-main"); if (m && m.getBoundingClientRect().top > innerHeight * 0.6 || b.classList.contains("linkish")) m.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });

  ECO.impact = {
    aim: aim,
    render(doc, major) {
      S.doc = doc && Array.isArray(doc.events) && doc.events.length ? doc : null;
      S.major = major && Array.isArray(major.items) && major.items.length ? major : null;
      S.back = null; S.months = {}; S.month = "";  // 資料站更新了：回測與月份檔下次打開再讀
      brief();
      S.box = document.getElementById("impactpage");
      if (!S.box) return;
      if (S.doc || S.major) { paint(); if (S.view === "back") loadBack(); }
      else S.box.innerHTML = '<section class="block"><h2>重大事件</h2><p class="mut">資料站還沒有這份資料，更新一次之後就會出現。</p></section>';
    }
  };
})();
