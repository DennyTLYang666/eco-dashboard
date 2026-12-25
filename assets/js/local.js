/* 「在地」頁（給 CRM 跑業務看的在地資料狀態）：
   天氣（weather.json：前一天＋各區 7 天，選日期看各區；選一區看趨勢圖與明細：溫度、體感、降雨、紫外線、風、濕度、日照；前一天較暗）、地圖機能資料狀態（poi/index.json：格數、筆數、最舊／最新抓取日）。
   每份資料都標資料時間；過期標紅。資料缺就顯示「沒有資料」，不影響其他頁。 */
(function () {
  const F = ECO.fmt, esc = F.esc;
  const H = 3600 * 1000, D = 24 * H;
  const WX_STALE = 24 * H;          // 天氣每次更新都抓；超過 1 天沒更新＝過期
  let doc = { weather: null, poi: null, meta: null }, day = null, place = null, chart = null;

  const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const when = (iso) => iso ? F.tpe(new Date(iso), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
  const date = (iso) => iso ? F.tpe(new Date(iso), { year: "numeric", month: "numeric", day: "numeric" }) : "—";
  const age = (iso) => iso ? Date.now() - new Date(iso).getTime() : Infinity;
  const n = (v) => v == null ? "—" : Number(v).toLocaleString("en-US");
  function ago(ms) {
    if (!isFinite(ms)) return "";
    const h = Math.round(ms / H);
    return h < 1 ? "剛剛" : h < 48 ? h + " 小時前" : Math.round(ms / D) + " 天前";
  }
  function stamp(label, iso, limit) {
    const a = age(iso), old = a > limit;
    return '<p class="lc-time' + (old ? " stale" : "") + '">' + esc(label) + " " + esc(when(iso)) + "（" + esc(ago(a)) + "）" +
      (old ? ' <span class="badge bad">過期</span>' : "") + "</p>";
  }
  const empty = (msg) => '<p class="note">' + esc(msg) + "</p>";

  /* ---------- 天氣 ---------- */
  const UVC = { "低量": "uv0", "中量": "uv1", "高量": "uv2", "過量": "uv3", "危險": "uv4" };
  const pct = (v) => v == null ? "—" : v + "%";
  const deg = (v) => v == null ? "—" : Math.round(v);
  const uvTag = (x) => x.uv == null ? "—" : Number(x.uv).toFixed(0) + (x.uv_level ? ' <span class="uvb ' + (UVC[x.uv_level] || "") + '">' + esc(x.uv_level) + "</span>" : "");
  const label = (d, today, yest) => d === today ? "今天" : d === yest ? "前一天" : F.md(d);

  function wxDays(w) {
    const today = ymd(new Date()), yest = ymd(new Date(Date.now() - D));
    const all = w.locations[0].days.map((x) => x.date);
    const shown = all.filter((d) => d >= yest);          // 前一天＋今天以後；更早的不顯示
    return { today: today, yest: yest, future: shown.filter((d) => d >= today), list: shown.length ? shown : all };
  }

  function card(loc, x, past) {
    if (!x) return '<div class="lc-card"><b>' + esc(loc.id) + '</b><span class="mut">沒有這天的資料</span></div>';
    const wet = !past && (x.pop || 0) >= 60;
    const row = (a, b2, cls) => '<div class="lc-row' + (cls ? " " + cls : "") + '"><span>' + a + "</span><span>" + b2 + "</span></div>";
    return '<div class="lc-card' + (wet ? " wet" : "") + (past ? " past" : "") + '">' +
      row("<b>" + esc(loc.id) + "</b>", esc(x.text)) +
      row('<span class="lc-t">' + deg(x.tmin) + "–" + deg(x.tmax) + "°C</span>", '<span class="lc-pop">☂ ' + pct(x.pop) + "</span>") +
      row("上午 " + pct(x.am_pop), "下午 " + pct(x.pm_pop), "mut") +
      row("體感 " + deg(x.feel_min) + "–" + deg(x.feel_max) + "°", "UV " + uvTag(x), "mut") +
      row("風 " + esc(x.wind_dir || "—") + (x.gust_max == null ? "" : " " + x.gust_max), "濕 " + pct(x.rh), "mut") +
      (x.rain_mm ? row("雨 " + x.rain_mm + " mm", x.rain_h ? "約 " + x.rain_h + " 小時" : "", "mut") : "") +
      "</div>";
  }

  function weather(w) {
    if (!w || !w.locations || !w.locations.length) return '<h2>天氣預報</h2>' + empty("沒有天氣資料（eco-data 的 weather.json 還沒產生或讀不到）。");
    const t = wxDays(w), src = w.source || {};
    if (!t.list.includes(day)) day = t.future[0] || t.list[0];
    if (!w.locations.some((l) => l.id === place)) place = w.locations[0].id;
    const isPast = (d) => d < t.today;
    let h = "<h2>天氣預報 <span class=\"mut sm\">" + esc(w.area || "") + "・" + (t.list.some(isPast) ? "前一天＋" : "") + t.future.length + " 天</span></h2>" +
      stamp("資料時間", w.updated, WX_STALE);
    if (!t.future.length) h += '<p class="lc-time stale">預報日期都已經過去，資料已過期，不可當成今天的預報。</p>';
    h += '<div class="seg lc-days" role="group" aria-label="選日期">' + t.list.map((d) =>
      '<button type="button" data-wxday="' + esc(d) + '" class="' + (d === day ? "on" : "") + (isPast(d) ? " past" : "") + '" aria-pressed="' + (d === day) + '">' +
      esc(label(d, t.today, t.yest)) + "<small>（" + esc(F.wd(d)) + "）</small></button>").join("") + "</div>";
    if (isPast(day)) h += '<p class="lc-pastnote">前一天：Open-Meteo 模式回算值，不是測站實測，只供參考。</p>';
    h += '<div class="lc-wx">' + w.locations.map((loc) => card(loc, (loc.days || []).find((k) => k.date === day), isPast(day))).join("") + "</div>";

    /* 趨勢：選一區，看前一天＋未來幾天的溫度與降雨機率，下方表格列天氣、體感、紫外線、風 */
    const loc = w.locations.find((l) => l.id === place), ds = (loc.days || []).filter((x) => t.list.includes(x.date));
    h += '<div class="lc-trendhead"><h3>天氣趨勢</h3><label>地區 <select data-wxplace>' +
      w.locations.map((l) => '<option value="' + esc(l.id) + '"' + (l.id === place ? " selected" : "") + ">" + esc(l.id) + "</option>").join("") + "</select></label></div>";
    h += '<div class="lc-chart"><canvas id="lc-trend" aria-label="' + esc(place) + ' 溫度與降雨機率趨勢" role="img"></canvas></div>';
    const cell = (x, v) => "<td" + (isPast(x.date) ? ' class="past"' : "") + ">" + v + "</td>";
    h += '<div class="lc-tablewrap"><table class="lc-trend"><thead><tr><th></th>' +
      ds.map((x) => "<th" + (isPast(x.date) ? ' class="past"' : "") + ">" + esc(label(x.date, t.today, t.yest)) + "<small>" + esc(F.wd(x.date)) + "</small></th>").join("") + "</tr></thead><tbody>" +
      "<tr><th>天氣</th>" + ds.map((x) => cell(x, esc(x.text))).join("") + "</tr>" +
      "<tr><th>溫度</th>" + ds.map((x) => cell(x, deg(x.tmin) + "–" + deg(x.tmax) + "°")).join("") + "</tr>" +
      "<tr><th>體感</th>" + ds.map((x) => cell(x, deg(x.feel_min) + "–" + deg(x.feel_max) + "°")).join("") + "</tr>" +
      "<tr><th>降雨</th>" + ds.map((x) => cell(x, pct(x.pop) + (x.rain_mm ? "<small>" + x.rain_mm + " mm</small>" : ""))).join("") + "</tr>" +
      "<tr><th>紫外線</th>" + ds.map((x) => cell(x, uvTag(x))).join("") + "</tr>" +
      "<tr><th>風</th>" + ds.map((x) => cell(x, esc(x.wind_dir || "—") + (x.gust_max == null ? "" : "<small>陣風 " + x.gust_max + "</small>"))).join("") + "</tr>" +
      "<tr><th>濕度</th>" + ds.map((x) => cell(x, pct(x.rh))).join("") + "</tr>" +
      "<tr><th>日照</th>" + ds.map((x) => cell(x, x.sun_h == null ? "—" : x.sun_h + " 時")).join("") + "</tr>" +
      "</tbody></table></div>";
    h += '<p class="note">☂＝當天最高降雨機率（卡片 60% 以上藍框）；上午＝08–12 時、下午＝12–18 時。紫外線分級：低量 0–2、中量 3–5、高量 6–7、過量 8–10、危險 11 以上。' +
      "風＝盛行風向＋最大陣風（km/h）；濕＝平均相對濕度。圖表「今」＝今天、「前」＝前一天，其餘是日期。較暗的是前一天（模式回算，不是實測）。來源 " +
      (src.url ? '<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.name || "Open-Meteo") + "</a>" : esc(src.name || "")) +
      (src.license ? "（" + esc(src.license) + "）" : "") + "。" + esc(src.note || "") + "</p>";
    return h;
  }

  function drawTrend() {
    if (chart) { chart.destroy(); chart = null; }
    const cv = document.getElementById("lc-trend"), w = doc.weather;
    if (!cv || !window.Chart || !w || !w.locations) return;
    const t = wxDays(w), loc = w.locations.find((l) => l.id === place);
    if (!loc) return;
    const ds = (loc.days || []).filter((x) => t.list.includes(x.date)), past = ds.map((x) => x.date < t.today);
    const css = getComputedStyle(document.documentElement), v = (k, d) => (css.getPropertyValue(k) || "").trim() || d;
    const hot = v("--c2", "#e8913a"), cold = v("--c1", "#2a6ce0"), ink = v("--muted", "#6b7380"), line = v("--line", "#e3e7ee");
    const dim = (c, i) => past[i] ? c + "66" : c;   /* 前一天：同色但半透明 */
    const pastSeg = { borderDash: (ctx) => past[ctx.p0DataIndex] ? [4, 4] : undefined };
    chart = new Chart(cv, {
      data: {
        labels: ds.map((x) => x.date === t.today ? "今" : x.date === t.yest ? "前" : String(+x.date.slice(8))),   /* 短標籤，手機上每天都放得下 */
        datasets: [
          { type: "bar", label: "降雨機率 %", data: ds.map((x) => x.pop), yAxisID: "p", order: 3,
            backgroundColor: ds.map((x, i) => past[i] ? "rgba(94,200,242,.18)" : "rgba(94,200,242,.45)"), borderWidth: 0 },
          { type: "line", label: "最高溫", data: ds.map((x) => x.tmax), yAxisID: "t", borderColor: hot, backgroundColor: hot, segment: pastSeg,
            pointBackgroundColor: ds.map((x, i) => dim(hot, i)), pointBorderColor: ds.map((x, i) => dim(hot, i)), tension: .3, order: 1 },
          { type: "line", label: "最低溫", data: ds.map((x) => x.tmin), yAxisID: "t", borderColor: cold, backgroundColor: cold, segment: pastSeg,
            pointBackgroundColor: ds.map((x, i) => dim(cold, i)), pointBorderColor: ds.map((x, i) => dim(cold, i)), tension: .3, order: 2 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { labels: { color: ink, boxWidth: 12 } },
          tooltip: { callbacks: { title: (it) => { const x = ds[it[0].dataIndex]; return label(x.date, t.today, t.yest) + "（" + F.wd(x.date) + "）" + (past[it[0].dataIndex] ? "・模式回算" : ""); }, label: (c) => c.dataset.label + "：" + (c.raw == null ? "—" : c.raw) + (c.dataset.yAxisID === "t" ? "°C" : "") } } },
        scales: {
          x: { ticks: { color: ink, maxRotation: 0, autoSkip: false }, grid: { display: false } },
          t: { position: "left", ticks: { color: ink, callback: (x) => x + "°" }, grid: { color: line } },
          p: { position: "right", min: 0, max: 100, ticks: { color: ink, callback: (x) => x + "%" }, grid: { display: false } }
        }
      }
    });
  }

  /* ---------- 地圖機能 ---------- */
  function poi(idx, meta) {
    const ms = meta && meta.sources && meta.sources.poi;
    const s = (idx && idx.summary) || (ms && ms.summary);
    let h = "<h2>地圖機能資料 <span class=\"mut sm\">OpenStreetMap，依格子每天補抓</span></h2>";
    if (!s) return h + empty("還沒有機能資料（eco-data 的 data/site/poi/ 還沒產生或讀不到）。");
    const maxAge = (idx && idx.max_age_days) || 30;
    h += stamp("索引更新", (idx && idx.updated) || (ms && ms.updated), (maxAge + 2) * D);
    const regs = s.regions && s.regions.length ? s.regions : [Object.assign({ name: "全部" }, s)];
    h += '<div class="lc-stats">' + regs.map((r) => {
      const oldNewest = age(r.newest) > maxAge * D;
      return '<div class="lc-card"><div class="lc-row"><b>' + esc(r.name) + '</b><span class="mut">' + n(r.tiles) + " 格</span></div>" +
        '<dl class="lc-dl">' +
        "<dt>機能點</dt><dd><b>" + n(r.pois) + "</b> 筆</dd>" +
        (r.extra ? "<dt>其中補充餐飲</dt><dd>" + n(r.extra) + " 筆</dd>" : "") +
        "<dt>已抓格子</dt><dd>" + n(r.done) + "（有資料 " + n(r.with_data) + "）</dd>" +
        "<dt>還沒抓過</dt><dd" + (r.pending ? ' class="warn"' : "") + ">" + n(r.pending) + " 格</dd>" +
        "<dt>過期（>" + maxAge + " 天）</dt><dd" + (r.expired ? ' class="stale"' : "") + ">" + n(r.expired) + " 格</dd>" +
        "<dt>最舊抓取</dt><dd" + (age(r.oldest) > maxAge * D ? ' class="stale"' : "") + ">" + esc(date(r.oldest)) + "</dd>" +
        "<dt>最新抓取</dt><dd" + (oldNewest ? ' class="stale"' : "") + ">" + esc(date(r.newest)) + "</dd></dl></div>";
    }).join("") + "</div>";
    if (ms && ms.ok === false) h += '<p class="lc-time stale">上次補抓有失敗：' + esc(ms.error || "") + "（失敗的格子沿用舊資料，下次再補）</p>";
    h += '<p class="note">每格 ' + maxAge + " 天內抓過就不重抓，每次日更最多補 20 格；還沒抓過的地方顯示「沒有機能資料」。" +
      "OSM 在台灣的小店收錄不完整：<b>沒有資料是「未收錄」，不是「附近沒有」</b>。" +
      "補充餐飲來自交通部觀光署觀光資訊資料庫與衛福部食藥署食品業者登錄（政府資料開放授權，每月重做，已和 OSM 去重）。" +
      '地圖資料 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>（ODbL）。</p>';
    return h;
  }

  function draw() {
    document.getElementById("local-wx").innerHTML = weather(doc.weather);
    document.getElementById("local-map").innerHTML = poi(doc.poi, doc.meta);
    drawTrend();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-wxday]");
    if (b) { day = b.dataset.wxday; draw(); return; }
    if (e.target.closest("#theme")) setTimeout(drawTrend, 0);   /* 換深淺色：圖表顏色跟著換 */
  });
  document.addEventListener("change", (e) => {
    const s2 = e.target.closest("[data-wxplace]");
    if (s2) { place = s2.value; draw(); }
  });
  window.addEventListener("hashchange", () => { if (chart && /^#local/.test(location.hash)) requestAnimationFrame(() => chart.resize()); });

  /* 概覽的天氣卡：今天起 4 天，各區的氣溫範圍與「幾區降雨機率 60% 以上」 */
  function summary(w) {
    if (!w || !w.locations || !w.locations.length || age(w.updated) > WX_STALE) return null;
    const t = wxDays(w), tot = w.locations.length;
    const rows = t.future.slice(0, 4).map((d) => {
      const xs = w.locations.map((l) => l.days.find((x) => x.date === d)).filter(Boolean), wet = xs.filter((x) => (x.pop || 0) >= 60).length;
      return { wet: wet, r: [label(d, t.today, t.yest) + "（" + F.wd(d) + "）", deg(Math.min(...xs.map((x) => x.tmin))) + "–" + deg(Math.max(...xs.map((x) => x.tmax))) + "°", '<span class="' + (wet ? "rainc" : "mut") + '">' + (wet === tot ? "都會下雨" : wet ? wet + " 區有雨" : "少雨") + "</span>"] };
    });
    const first = rows.find((x) => x.wet);
    return { rows: rows.map((x) => x.r), say: first ? first.r[0].replace(/（.*/, "") + "要帶傘" : "這幾天少雨" };
  }

  ECO.local = {
    summary: summary,
    render: function (weatherDoc, poiIndex, meta) {
      doc = { weather: weatherDoc, poi: poiIndex, meta: meta };
      draw();
    },
    refresh: draw  // 只重算「幾小時前」與過期標示
  };
})();
