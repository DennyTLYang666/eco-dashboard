/* 主程式：載入資料、大分頁＋小分頁（#頁/小頁）、深色模式、狀態列、自動重新整理。 */
(function () {
  const F = ECO.fmt, esc = F.esc, $ = (id) => document.getElementById(id);
  const NAMES = ["meta", "overview", "trends", "macro", "lights", "calendar"];
  /* 頁籤 → 小分頁（第一個是預設）。內容區塊寫在 index.html 的 page-<頁>／data-sub */
  const NAV = [
    ["overview", "概覽", []],
    ["stocks", "股市", [["quote", "行情"], ["chips", "法人與夜盤"], ["charts", "走勢圖"], ["ta", "技術指標"]]],
    ["fx", "外匯", [["quote", "XAUUSD・貨幣對"], ["twd", "新台幣・換匯"], ["crypto", "加密貨幣"], ["charts", "走勢圖"]]],
    ["rates", "利率", [["quote", "殖利率與聯準會"], ["risk", "市場風險"], ["charts", "走勢圖"]]],
    ["cmd", "商品", [["quote", "行情"], ["charts", "走勢圖"]]],
    ["macro", "總經", [["data", "各國數據"], ["cal", "財經日曆"], ["env", "宏觀環境"]]],
    ["funds", "基金", [["cat", "類別行情"], ["common", "分類比較"], ["nanshan", "南山基金"], ["ta", "南山技術指標"], ["tlife", "台壽基金"], ["tta", "台壽技術指標"]]],
    ["news", "新聞", [["feed", "最新新聞"], ["impact", "重大事件"]]],
    ["estate", "不動產", [["fnp", "國產署標售"], ["br", "經紀業"], ["stat", "經紀業統計"]]],
    ["local", "在地", [["wx", "天氣"], ["map", "地圖資料"]]],
    ["table", "全部報價", []]
  ];
  const PAGES = {};
  NAV.forEach((p) => (PAGES[p[0]] = p[2].length ? p[2].map((s) => s[0]) : [""]));
  /* 改版前的網址（書籤、資料站 highlights 的連結）→ 新位置 */
  const OLD = { "overview/stocks": "stocks/quote", "overview/fx": "fx/quote", "overview/rates": "rates/quote", "overview/cmd": "cmd/quote", "overview/funds": "funds/cat",
    "trends": "stocks/charts", "trends/stocks": "stocks/charts", "trends/fx": "fx/charts", "trends/rates": "rates/charts", "trends/risk": "rates/charts", "trends/cmd": "cmd/charts", "trends/macro": "macro/data", "trends/cal": "macro/cal", "cal": "macro/cal", "local/re": "estate/fnp" };
  let data = null, genKey = null, cur = { tab: "overview", sub: "" };

  async function loadAll() {
    const parts = await Promise.all(NAMES.map((n) => ECO.load("data/site/" + n + ".json")));
    const d = {};
    NAMES.forEach((n, i) => (d[n] = parts[i]));
    /* 新聞與基金是選配：抓不到就當作沒有，不影響其他頁 */
    const opt = (n) => ECO.load("data/site/" + n + ".json").catch(() => null);
    const more = await Promise.all([opt("news"), opt("funds"), opt("newsfeed"), opt("rates"), opt("chips"), opt("outlook"), opt("bankfx"), opt("weather"), opt("poi/index"), opt("impact"), opt("major")]);
    d.news = more[0];
    d.funds = more[1];
    d.newsfeed = more[2];
    d.rates = more[3];
    d.chips = more[4];
    d.outlook = more[5];
    d.bankfx = more[6];
    d.weather = more[7];
    d.poi = more[8];
    d.impact = more[9];
    d.major = more[10];
    return d;
  }

  function rel(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return "剛剛";
    if (m < 60) return m + " 分鐘前";
    if (m < 48 * 60) return Math.round(m / 60) + " 小時前";
    return Math.round(m / 1440) + " 天前";
  }

  function status() {
    if (!data) return;
    const meta = data.meta, gen = new Date(meta.generated_at), age = Date.now() - gen.getTime();
    const el = $("status");
    const probs = meta.problems || [];
    const old = age > 36 * 3600 * 1000;
    el.className = "status " + (old ? "old" : probs.length ? "warn" : "ok");
    const when = F.tpe(gen, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const d = data.overview.dates || {};
    let html = "<b>資料更新於 " + when + "（台灣時間，" + rel(age) + "）</b>";
    if (d.us || d.tw) html += '<span class="sep">・</span>' + (d.us ? "美股 " + F.md(d.us) + " 收" : "") + (d.us && d.tw ? "、" : "") + (d.tw ? "台股 " + F.md(d.tw) + " 收" : "");
    if (old) html += '<span class="sep">・</span>資料已超過 1 天沒有更新';
    if (probs.length) html += '<details><summary>' + probs.length + " 項資料來源暫時失敗（已沿用舊資料）</summary><ul>" + probs.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ul></details>";
    el.innerHTML = html;
  }

  function render(d) {
    data = d;
    genKey = d.meta.generated_at;
    ECO.news.set(d.news);
    ECO.quotes.render(d.overview);
    ECO.table.render(d.overview);
    ECO.renderTrends(d);
    ECO.funds.render(d.funds);
    ECO.fundta.reset(d.funds);
    ECO.newsfeed.render(d.newsfeed);
    ECO.impact.render(d.impact, d.major);
    ECO.rates.render(d.rates);
    ECO.chips.render(d.chips, d.outlook);
    ECO.bankfx.render(d.bankfx);
    ECO.local.render(d.weather, d.poi, d.meta);
    ECO.realestate.reset();
    ECO.brokers.reset();
    ECO.renderOverview(d);  // 摘要要用到上面各區塊的資料，放最後
    status();
    apply();
  }

  /* ---------- 分頁 ---------- */
  function parse(hash) {
    const h = hash.replace(/^#/, ""), p = (OLD[h] || h).split("/");
    const tab = PAGES[p[0]] ? p[0] : "overview";
    const sub = PAGES[tab].includes(p[1]) ? p[1] : PAGES[tab][0];
    return { tab: tab, sub: sub };
  }

  function buildNav() {
    const link = (href, name, attr) => '<a href="#' + href + '" ' + attr + ">" + name + "</a>";
    $("tabs").innerHTML = NAV.map((p) => link(p[0], p[1], 'data-tab="' + p[0] + '"')).join("");
    NAV.filter((p) => p[2].length).forEach((p) => $("page-" + p[0]).insertAdjacentHTML("afterbegin",
      '<nav class="subtabs" aria-label="' + p[1] + '分類">' + p[2].map((s) => link(p[0] + "/" + s[0], s[1], 'data-sub="' + s[0] + '"')).join("") + "</nav>"));
  }
  /* 頁籤在手機上要左右滑，把目前的那一個捲進畫面 */
  function mark(bar, on) {
    bar.querySelectorAll("a").forEach((a) => {
      const hit = on(a);
      a.classList.toggle("on", hit);
      if (hit) { a.setAttribute("aria-current", "page"); bar.scrollLeft = a.offsetLeft - bar.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2; } else a.removeAttribute("aria-current");
    });
  }

  function apply() {
    const tab = cur.tab, sub = cur.sub, page = $("page-" + tab);
    Object.keys(PAGES).forEach((t) => ($("page-" + t).hidden = t !== tab));
    mark($("tabs"), (a) => a.dataset.tab === tab);
    /* 頁尾：「不動產」「在地」頁沒有漲跌，不放紅綠說明與投資警語；概覽兩種資料都有，兩段都放 */
    document.querySelectorAll("[data-foot]").forEach((p) => (p.hidden = tab !== "overview" && (p.dataset.foot === "local") !== (tab === "local" || tab === "estate")));
    const bar = page.querySelector(".subtabs");
    if (bar) mark(bar, (a) => a.dataset.sub === sub);
    page.querySelectorAll(".sub-panel").forEach((p) => (p.hidden = p.dataset.sub !== sub));
    if (!data) return;
    const panel = page.querySelector('.sub-panel[data-sub="' + sub + '"]');
    if (panel && panel.dataset.charts) ECO.showCharts(panel);  // 圖表打開才畫
    if (tab === "funds" && sub !== "cat") ECO.funds.show(sub);
    if (tab === "funds" && sub === "ta") ECO.fundta.show("nanshan");
    if (tab === "funds" && sub === "tta") ECO.fundta.show("tlife");
    if (tab === "stocks" && sub === "ta") ECO.fundta.show("stocks");
    if (tab === "estate") (sub === "fnp" ? ECO.realestate : ECO.brokers).show();
    if (tab === "local" && sub === "wx") ECO.local.refresh();
    if (tab === "news" && sub === "impact") ECO.impact.aim();
    document.querySelectorAll("[data-days]").forEach((b) => b.classList.toggle("on", +b.dataset.days === ECO.charts.days()));
    requestAnimationFrame(() => ECO.charts.resize());
  }

  function route() {
    const next = parse(location.hash);
    const moved = next.tab !== cur.tab || next.sub !== cur.sub;
    cur = next;
    apply();
    if (moved) window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  /* ---------- 從彈窗跳到某張趨勢圖 ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]");
    if (!a) return;
    e.preventDefault();
    ECO.dialog.close();
    const go = () => {
      const el = document.getElementById("chart-" + a.dataset.chart);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 2000); }
    };
    if (location.hash === a.dataset.go) go(); else { location.hash = a.dataset.go; setTimeout(go, 400); }
  });

  /* ---------- 主題與區間 ---------- */
  $("theme").addEventListener("click", () => {
    const now = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = now === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("eco.theme", next); } catch (e) {}
    ECO.charts.refresh();
    ECO.fundta.redraw();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-days]");
    if (b) ECO.charts.setRange(+b.dataset.days);
  });

  /* ---------- 啟動與自動更新 ---------- */
  async function boot() {
    buildNav();
    cur = parse(location.hash);
    apply();
    try {
      render(await loadAll());
      $("fatal").hidden = true;
    } catch (e) {
      const f = $("fatal");
      f.hidden = false;
      f.innerHTML = "<b>資料載入失敗。</b>" + esc(e.message) + "<br>如果是直接雙擊 index.html 開啟，請先執行一次 <code>python -m pipeline.run --offline</code> 產生資料檔。";
      $("status").textContent = "尚無資料";
    }
  }

  async function poll() {
    if (document.hidden || !data) return;
    try {
      const meta = await ECO.load("data/site/meta.json");
      if (meta.generated_at !== genKey) render(await loadAll());
      else status();
    } catch (e) { /* 網路暫時不通就維持現狀 */ }
  }
  setInterval(poll, 5 * 60 * 1000);
  setInterval(() => { status(); if (data && cur.tab === "local") ECO.local.refresh(); }, 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

  boot();
})();
