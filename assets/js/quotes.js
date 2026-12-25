/* 報價方塊：把資料站 overview.json 的每一個標的分到各頁（股市、外匯、利率、商品、基金）。
   SECTIONS 照畫面順序寫：ids＝指定標的（優先，別區的 groups 不會拿走），groups＝資料站的分組；都沒對到的放進「其他」，不會漏掉資料。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc;

  const SECTIONS = [
    { page: "stocks", sub: "quote", title: "台股", ids: ["twii", "tw2330"] },
    { page: "stocks", sub: "quote", title: "美股", groups: ["us"] },
    { page: "stocks", sub: "quote", title: "AI 供應鏈", groups: ["ai"] },
    { page: "stocks", sub: "quote", title: "歐洲", ids: ["dax", "stoxx", "ftse"] },
    { page: "stocks", sub: "quote", title: "亞洲", groups: ["asia"] },
    { page: "fx", sub: "quote", title: "貴金屬現貨", fixed: true, ids: ["xau_spot", "xag_spot", "xpt_spot", "xpd_spot"],
      note: "國際現貨報價，每 1 盎司多少美元。來源沒有歷史，從開始收集那天起累積：滿 1 週、1 個月後才有週、月漲跌。" },
    { page: "fx", sub: "quote", title: "貴金屬期貨與換算", fixed: true, ids: ["xauusd", "silver", "platinum", "palladium", "twd_gold_g", "gs_ratio"], groups: ["metal"],
      note: "期貨和現貨有價差，不能混著比。新台幣／公克是國際價換算，不是銀樓或銀行的牌價。" },
    { page: "fx", sub: "quote", title: "主要貨幣對", fixed: true, ids: ["dxy", "eurusd", "usdjpy", "gbpusd", "audusd", "nzdusd", "usdcad", "usdchf"], groups: ["fx"] },
    { page: "fx", sub: "quote", title: "交叉盤", hint: "兩邊都不是美元", groups: ["cross"] },
    { page: "fx", sub: "quote", title: "亞洲與新興貨幣", hint: "1 美元兌多少", ids: ["usdcny", "usdkrw", "usdhkd", "usdsgd", "usdzar"], groups: ["fx_asia"] },
    { page: "fx", sub: "twd", title: "新台幣匯率", hint: "1 單位外幣兌台幣；紅色上漲＝外幣變貴", groups: ["twd"] },
    { page: "fx", sub: "crypto", title: "加密貨幣", hint: "台幣計價＝美元報價×美元匯率，未含台灣交易所價差", groups: ["twd_c"] },
    { page: "rates", sub: "quote", title: "美國公債殖利率", hint: "短天期→長天期", fixed: true, groups: ["rates"] },
    { page: "rates", sub: "risk", title: "市場風險", hint: "VIX 20 以上偏緊張、30 以上恐慌", fixed: true, groups: ["risk"] },
    { page: "cmd", sub: "quote", title: "能源與工業金屬", groups: ["cmd"] },
    { page: "cmd", sub: "quote", title: "農產品", hint: "期貨，美分／蒲式耳", groups: ["agri"] },
    { page: "funds", sub: "cat", title: "成熟市場股票", groups: ["f_dev"] },
    { page: "funds", sub: "cat", title: "新興與亞洲股票", groups: ["f_em"] },
    { page: "funds", sub: "cat", title: "產業與主題", groups: ["f_theme"] },
    { page: "funds", sub: "cat", title: "債券", groups: ["f_bond"] },
    { page: "funds", sub: "cat", title: "平衡與多重資產", groups: ["f_mix"] },
    { page: "funds", sub: "cat", title: "貨幣與保守", groups: ["f_cash"] },
    { page: "cmd", sub: "quote", title: "其他", rest: true }
  ];
  /* 今日重點（資料站的 highlights）放到哪一頁；sub 是資料站的分類名稱 */
  const POINTS = { "stocks/quote": "stocks", "fx/quote": "fx", "rates/quote": "rates", "cmd/quote": "cmd", "funds/cat": "funds", "macro/data": "all" };
  const FUND_NOTE = "用各類基金對應的公開 ETF 看大勢，不是基金本身的淨值。";

  const S = { ov: null, place: {}, sort: "perf" };
  try { if (localStorage.getItem("eco.qsort") === "def") S.sort = "def"; } catch (e) {}

  /* 外匯與貴金屬用國際代號當主要名稱 */
  const CODE = { xau_spot: "XAUUSD", xag_spot: "XAGUSD", xpt_spot: "XPTUSD", xpd_spot: "XPDUSD", dxy: "DXY" };
  const codeOf = (t) => CODE[t.id] || (/^(fx|cross|fx_asia)$/.test(t.group) ? t.id.toUpperCase() : "");

  /* 分配：回傳 [{sec, tiles}]，每個標的只會出現一次 */
  function assign(ov) {
    const all = ov.groups.flatMap((g) => g.tiles), by = {}, used = new Set();
    all.forEach((t) => (by[t.id] = t));
    const fixedIds = new Set(SECTIONS.flatMap((s) => s.ids || []));
    return SECTIONS.map((sec) => {
      const list = (sec.ids || []).map((i) => by[i]).filter(Boolean);
      if (sec.groups) list.push(...all.filter((t) => sec.groups.includes(t.group) && !fixedIds.has(t.id)));
      if (sec.rest) list.push(...all.filter((t) => !used.has(t.id)));
      const tiles = list.filter((t) => !used.has(t.id));
      tiles.forEach((t) => used.add(t.id));
      return { sec: sec, tiles: tiles };
    });
  }

  function tile(t) {
    const code = codeOf(t), unit = t.kind === "rate" ? "%" : "";
    const sub = [["週", t.w1], ["月", t.m1]].filter((x) => x[1] != null).map((x) => "<span>" + x[0] + ' <b class="' + F.dir(x[1]) + '">' + F.chg(t, x[1]) + "</b></span>").join("");
    const badge = t.stale ? '<span class="badge warn" title="' + esc(t.error || "資料較舊") + '">舊資料</span>'
      : t.show_date ? '<span class="badge" title="這一項的最新資料日期">' + F.md(t.date) + "</span>" : "";
    return '<button type="button" class="tile' + (t.stale ? " stale" : "") + '" title="' + esc(t.name) + '：點一下看新聞與走勢" data-news="' + esc(t.id) + '" data-title="' + esc(t.name) + '" data-yq="' + esc(t.yq || "") + '">' +
      '<div class="tile-h"><span class="nm">' + esc(code || t.short) + (code ? ' <small>' + esc(t.short) + "</small>" : "") + "</span>" + badge + "</div>" +
      '<div class="tile-v"><span class="val">' + F.num(t.value, t.dec) + unit + '</span><span class="chg ' + F.dir(t.chg) + '"><i>' + F.arrow(t.chg) + "</i> " + F.chg(t, t.chg) + "</span></div>" +
      '<div class="tile-f"><div class="sub">' + sub + "</div>" + F.spark(t.spark, 64, 24) + "</div></button>";
  }

  function points(key) {
    const hs = (S.ov.highlights || []).filter((h) => h.sub === POINTS[key] && h.tag !== "接下來");
    return !hs.length ? "" : '<ul class="points">' + hs.map((h) => '<li><span class="tag">' + esc(h.tag) + "</span><span>" + esc(h.text) + "</span></li>").join("") + "</ul>";
  }

  function paint() {
    if (!S.ov) return;
    const groups = {};
    assign(S.ov).forEach((x) => { if (x.tiles.length) (groups[x.sec.page + "/" + x.sec.sub] = groups[x.sec.page + "/" + x.sec.sub] || []).push(x); });
    S.place = {};
    document.querySelectorAll("[data-quotes]").forEach((box) => {
      const key = box.dataset.quotes, list = groups[key] || [];
      const sortable = list.some((x) => !x.sec.fixed && x.tiles.length > 1);
      const bar = sortable ? '<div class="qbar"><div class="seg" role="group" aria-label="排序"><button type="button" data-qsort="perf"' + (S.sort === "perf" ? ' class="on"' : "") + '>漲多到跌多</button><button type="button" data-qsort="def"' + (S.sort === "def" ? ' class="on"' : "") + ">固定順序</button></div></div>" : "";
      box.innerHTML = points(key) + (key === "funds/cat" ? '<p class="note">' + FUND_NOTE + "</p>" : "") + bar + (list.map((x) => {
        const s = x.sec;
        x.tiles.forEach((t) => (S.place[t.id] = "#" + key));
        const tiles = s.fixed || S.sort === "def" ? x.tiles : x.tiles.slice().sort((a, b) => (b.chg == null ? -Infinity : b.chg) - (a.chg == null ? -Infinity : a.chg));
        return '<section class="group"><h2>' + esc(s.title) + (s.hint ? ' <span class="mut sm">' + esc(s.hint) + "</span>" : "") + '</h2><div class="tiles">' + tiles.map(tile).join("") + "</div>" + (s.note ? '<p class="note">' + esc(s.note) + "</p>" : "") + "</section>";
      }).join("") || (key === "macro/data" ? "" : '<p class="mut">這個分類目前沒有資料。</p>'));
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-qsort]");
    if (!b) return;
    S.sort = b.dataset.qsort;
    try { localStorage.setItem("eco.qsort", S.sort); } catch (x) {}
    paint();
  });

  ECO.quotes = {
    render: function (ov) {
      S.ov = ov;
      ECO.tiles = {};
      ov.groups.forEach((g) => g.tiles.forEach((t) => (ECO.tiles[t.id] = t)));
      paint();
    },
    assign: assign, codeOf: codeOf,
    place: (id) => S.place[id] || ""   // 這個標的在哪一頁
  };
})();
