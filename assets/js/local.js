/* 「在地」頁（給 CRM 跑業務看的在地資料狀態）：
   天氣（weather.json：前一天＋7 天。最上面是選定那天的圖型，下面是趨勢與各區比較；點日期換那一天，點地區換趨勢；完整數字與名詞說明收合）、地圖機能資料狀態（poi/index.json：格數、筆數、最舊／最新抓取日）。
   每份資料都標資料時間；過期標紅。資料缺就顯示「沒有資料」，不影響其他頁。 */
(function () {
  const F = ECO.fmt, esc = F.esc;
  const H = 3600 * 1000, D = 24 * H;
  const WX_STALE = 24 * H;          // 天氣每次更新都抓；超過 1 天沒更新＝過期
  let doc = { weather: null, poi: null, meta: null }, day = null, place = null;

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
  const WET = 60;                   // 降雨機率到這裡就當「要帶傘」
  const TURN = 5;                   // 最高溫一天差幾度以上才算變冷／回暖
  const pct = (v) => v == null ? "—" : v + "%";
  const deg = (v) => v == null ? "—" : Math.round(v);
  const uvTag = (x) => x.uv == null ? "—" : Number(x.uv).toFixed(0) + (x.uv_level ? ' <span class="uvb ' + (UVC[x.uv_level] || "") + '">' + esc(x.uv_level) + "</span>" : "");
  const label = (d, today, yest) => d === today ? "今天" : d === yest ? "昨天" : F.md(d);
  /* 霧的表情符號在 Windows 是一塊白方塊，看不出是霧，改用線條 */
  const FOG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h12M8 12h12M4 16h12"/></svg>';
  /* WMO 天氣代碼 → 圖示；毛毛雨、陣雨在降雨機率不高時用「晴時偶雨」 */
  function icon(x) {
    const c = x.code;
    if (c == null) return "·";
    if (c >= 95) return "⛈️";
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "🌨️";
    if (c >= 51) return (x.pop || 0) >= WET ? "🌧️" : "🌦️";
    if (c >= 45) return FOG;
    return c === 0 ? "☀️" : c === 1 ? "🌤️" : c === 2 ? "⛅" : "☁️";
  }

  function wxDays(w) {
    const today = ymd(new Date()), yest = ymd(new Date(Date.now() - D));
    const all = w.locations[0].days.map((x) => x.date);
    const shown = all.filter((d) => d >= yest);          // 前一天＋今天以後；更早的不顯示
    return { today: today, yest: yest, future: shown.filter((d) => d >= today), list: shown.length ? shown : all };
  }

  /* 一句話重點：哪幾天要帶傘、最近一次明顯變冷或回暖 */
  function say(ds, t) {
    const fut = ds.filter((x) => x.date >= t.today), wet = fut.filter((x) => (x.pop || 0) >= WET), nm = (x) => label(x.date, t.today, t.yest);
    if (!fut.length) return "";
    const out = [!wet.length ? "這幾天少雨" : wet.length === fut.length ? "每天都要帶傘" : wet.length > 3 ? wet.length + " 天要帶傘" : wet.map(nm).join("、") + (nm(wet[wet.length - 1]) === "今天" ? "" : " ") + "要帶傘"];
    for (let i = 1; i < ds.length; i++) {
      const a = ds[i - 1], b = ds[i];
      if (b.date < t.today || a.tmax == null || b.tmax == null) continue;
      const g = deg(b.tmax) - deg(a.tmax);
      if (Math.abs(g) >= TURN) { out.push(nm(b) + (nm(b) === "今天" ? "" : " ") + (g < 0 ? "變冷" : "回暖") + "（最高溫" + (g < 0 ? "降 " : "升 ") + Math.abs(g) + "°）"); break; }
    }
    return out.join("・");
  }

  /* 溫度橘條：最低到最高溫。所有地區、所有日期共用同一個刻度，換地區、換日期才比得出高低 */
  function scale(w, list) {
    const v = w.locations.flatMap((l) => (l.days || []).filter((x) => list.includes(x.date)).flatMap((x) => [x.tmin, x.tmax])).filter((x) => x != null);
    const lo = Math.min(...v);
    return { lo: lo, span: Math.max(Math.max(...v) - lo, 1) };
  }
  function temp(x, sc) {
    if (x.tmin == null || x.tmax == null) return '<span class="wx-temp">—</span>';
    const p = (v) => (v - sc.lo) / sc.span * 100;
    return '<span class="wx-temp"><i style="--a:' + p(x.tmin).toFixed(1) + "%;--b:" + (100 - p(x.tmax)).toFixed(1) + '%"><em>' + deg(x.tmax) + "°</em><em>" + deg(x.tmin) + "°</em></i></span>";
  }
  /* 天氣圖示＋旁邊的降雨機率；到 WET 就加粗上色 */
  const sky = (x) => '<span class="wx-sky"><span class="wx-ic" role="img" aria-label="' + esc(x.text) + '">' + icon(x) + '</span><span class="wx-pop' + ((x.pop || 0) >= WET ? " wet" : "") + '" title="降雨機率">' + pct(x.pop) + "</span></span>";

  /* 趨勢：桌面一天一欄、手機一天一列（同一份 HTML，方向由 CSS 決定） */
  function trend(ds, t, sc) {
    return '<div class="wx-days" role="group" aria-label="選日期">' + ds.map((x) => {
      const past = x.date < t.today, nm = label(x.date, t.today, t.yest);
      const tip = nm + "（" + F.wd(x.date) + "）" + x.text + "，" + deg(x.tmin) + " 到 " + deg(x.tmax) + "°C，降雨機率 " + pct(x.pop) + (past ? "，模式回算" : "");
      return '<button type="button" data-wxday="' + esc(x.date) + '" class="wx-day' + (x.date === day ? " on" : "") + (past ? " past" : "") + '" aria-pressed="' + (x.date === day) + '" aria-label="' + esc(tip) + '" title="' + esc(tip) + '">' +
        "<b>" + esc(nm) + "</b><small>" + esc(F.wd(x.date)) + "</small>" + sky(x) + temp(x, sc) + "</button>";
    }).join("") + "</div>";
  }

  /* 選定那天的圖型：天氣、體感（0–40°）、上午／下午降雨、雨量（滿格＝氣象署大雨標準 80 mm）、紫外線五級、陣風方向 */
  const UVN = ["低量", "中量", "高量", "過量", "危險"], DIRS = ["北", "北北東", "東北", "東北東", "東", "東南東", "東南", "南南東", "南", "南南西", "西南", "西南西", "西", "西北西", "西北", "北北西"];
  const RAIN_FULL = 80, FEEL_MAX = 40;
  const PMN = ["良好", "普通", "敏感族群不健康", "不健康", "非常不健康", "危害"];   /* 環境部 AQI 分級，由 eco-data 換算 */
  function today(x, t) {
    if (!x) return "";
    const cap = (v, m) => (Math.max(0, Math.min(m, v || 0)) / m * 100).toFixed(1) + "%";
    const tile = (k, g, v, tip) => '<div class="wx-tile"' + (tip ? ' title="' + esc(tip) + '"' : "") + "><dt>" + k + '</dt><dd><span class="wx-g" aria-hidden="true">' + g + "</span>" + v + "</dd></div>";
    const half = (k, v) => '<span class="wx-half"><span class="wx-rain" aria-hidden="true"><i style="--p:' + (v || 0) + '%"></i></span><b>' + pct(v) + "</b><small>" + k + "</small></span>";
    const di = DIRS.indexOf(x.wind_dir), uvi = UVN.indexOf(x.uv_level), pmi = PMN.indexOf(x.pm25_level);
    const steps = (n, pre, on) => '<span class="wx-uv">' + Array.from({ length: n }, (_, i) => '<i class="' + pre + i + (i === on ? " on" : "") + '"></i>').join("") + "</span>";
    /* 箭頭指向風吹去的方向（北風往南吹） */
    const dial = '<svg viewBox="0 0 36 36" width="36" height="36"><circle cx="18" cy="18" r="16.5" fill="none" stroke="currentColor" stroke-opacity=".35"/>' +
      (di < 0 ? "" : '<path d="M18 6v22M12 21l6 7 6-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" transform="rotate(' + di * 22.5 + ' 18 18)"/>') + "</svg>";
    const nm = label(x.date, t.today, t.yest), past = x.date < t.today;
    return '<dl class="wx-today">' +
      tile(esc(nm) + "（" + esc(F.wd(x.date)) + "）", '<span class="wx-big">' + icon(x) + "</span>", "<b>" + esc(x.text) + "</b><small>" + deg(x.tmin) + "–" + deg(x.tmax) + "°</small>") +
      tile("體感", x.feel_min == null || x.feel_max == null ? "" : '<span class="wx-feel"><i style="left:' + cap(x.feel_min, FEEL_MAX) + ";right:calc(100% - " + cap(x.feel_max, FEEL_MAX) + ')"></i></span>',
        "<b>" + deg(x.feel_min) + "–" + deg(x.feel_max) + "°</b>", "刻度 0–40°C") +
      '<div class="wx-tile"><dt>降雨機率</dt><dd class="wx-halves">' + half("上午", x.am_pop) + half("下午", x.pm_pop) + "</dd></div>" +
      tile("雨量", '<span class="wx-meter"><i style="width:' + cap(x.rain_mm, RAIN_FULL) + '"></i></span>', "<b>" + (x.rain_mm == null ? "—" : x.rain_mm + " mm") + "</b>", "滿格＝80 mm（氣象署大雨標準）") +
      tile("紫外線", steps(5, "uv", uvi),
        "<b>" + (x.uv == null ? "—" : Number(x.uv).toFixed(0)) + "</b><small>" + esc(x.uv_level || "") + "</small>") +
      (x.pm25 === undefined ? "" : tile("PM2.5", steps(6, "pm", pmi), x.pm25 == null ? '<b>—</b><small>還沒有預報</small>' : "<b>" + Math.round(x.pm25) + "</b><small>" + esc(x.pm25_level || "") + "</small>", "日平均 μg/m³，模式預報，不是測站實測")) +
      tile("陣風", '<span class="wx-dial">' + dial + "</span>", "<b>" + (x.gust_max == null ? "—" : Math.round(x.gust_max)) + "</b><small>km/h " + esc(x.wind_dir || "") + "</small>", "箭頭＝風吹去的方向") + "</dl>" +
      (past ? '<p class="note">昨天是模式回算值，不是測站實測。</p>' : "");
  }

  function area(loc, x, sc) {
    const on = loc.id === place;
    return '<button type="button" data-wxset="' + esc(loc.id) + '" class="wx-area' + (on ? " on" : "") + '" aria-pressed="' + on + '">' +
      "<b>" + esc(loc.id) + "</b>" + (x ? sky(x) + temp(x, sc) : '<span class="mut">沒有資料</span>') + "</button>";
  }

  function numbers(ds, t) {
    const cls = (x) => x.date < t.today ? ' class="past"' : "";
    const row = (k, fn) => "<tr><th>" + k + "</th>" + ds.map((x) => "<td" + cls(x) + ">" + fn(x) + "</td>").join("") + "</tr>";
    return '<div class="lc-tablewrap"><table class="lc-trend"><thead><tr><th></th>' +
      ds.map((x) => "<th" + cls(x) + ">" + esc(label(x.date, t.today, t.yest)) + "<small>" + esc(F.wd(x.date)) + "</small></th>").join("") + "</tr></thead><tbody>" +
      row("天氣", (x) => esc(x.text)) +
      row("溫度", (x) => deg(x.tmin) + "–" + deg(x.tmax) + "°") +
      row("體感", (x) => deg(x.feel_min) + "–" + deg(x.feel_max) + "°") +
      row("降雨", (x) => pct(x.pop) + (x.rain_mm ? "<small>" + x.rain_mm + " mm" + (x.rain_h ? "・" + x.rain_h + " 時" : "") + "</small>" : "")) +
      row("紫外線", uvTag) +
      (ds.some((x) => x.pm25 != null) ? row("PM2.5", (x) => x.pm25 == null ? "—" : x.pm25 + "<small>" + esc(x.pm25_level || "") + "</small>") + row("PM10", (x) => x.pm10 == null ? "—" : x.pm10) : "") +
      row("風", (x) => esc(x.wind_dir || "—") + (x.gust_max == null ? "" : "<small>陣風 " + x.gust_max + "</small>")) +
      row("濕度", (x) => pct(x.rh)) +
      row("日照", (x) => x.sun_h == null ? "—" : x.sun_h + " 時") + "</tbody></table></div>";
  }

  function weather(w) {
    if (!w || !w.locations || !w.locations.length) return '<h2>天氣預報</h2>' + empty("沒有天氣資料（eco-data 的 weather.json 還沒產生或讀不到）。");
    const t = wxDays(w), src = w.source || {};
    if (!t.list.includes(day)) day = t.future[0] || t.list[0];
    if (!w.locations.some((l) => l.id === place)) place = w.locations[0].id;
    const loc = w.locations.find((l) => l.id === place), ds = (loc.days || []).filter((x) => t.list.includes(x.date));
    let h = '<div class="wx-head"><h2>天氣預報</h2><select data-wxplace aria-label="地區">' +
      w.locations.map((l) => '<option value="' + esc(l.id) + '"' + (l.id === place ? " selected" : "") + ">" + esc(l.id) + "</option>").join("") + "</select></div>" +
      stamp("資料時間", w.updated, WX_STALE);
    h += t.future.length ? '<p class="wx-say">' + esc(say(ds, t)) + "</p>" : '<p class="lc-time stale">預報日期都已經過去，資料已過期，不可當成今天的預報。</p>';
    const sc = scale(w, t.list);
    h += today(ds.find((x) => x.date === day), t) +
      '<div class="wx-main"><div><h3 class="wx-h3">' + esc(place) + '趨勢 <span class="mut">最低–最高溫；圖示旁是降雨機率</span></h3>' + trend(ds, t, sc) + "</div>" +
      '<div><h3 class="wx-h3">各區比較 <span class="mut">' + esc(label(day, t.today, t.yest)) + "（" + esc(F.wd(day)) + "）</span></h3>" +
      '<div class="wx-areas' + (day < t.today ? " past" : "") + '">' + w.locations.map((l) => area(l, (l.days || []).find((k) => k.date === day), sc)).join("") + "</div></div></div>";
    h += '<details class="wx-more"><summary>' + esc(place) + "每天完整數字</summary>" + numbers(ds, t) + "</details>" +
      '<details class="wx-more"><summary>名詞說明</summary><p class="note">降雨機率＝當天最高；上午＝08–12 時、下午＝12–18 時。紫外線：低量 0–2、中量 3–5、高量 6–7、過量 8–10、危險 11 以上。雨量圖滿格＝80 mm（氣象署大雨標準），體感圖刻度 0–40°C。PM2.5＝日平均（μg/m³），依環境部分級：良好 12.4 以下、普通 30.4 以下、敏感族群不健康 50.4 以下；是大範圍模式預報（約 5 天），相鄰幾區會相同，不是測站實測。' +
      "風＝盛行風向與最大陣風（km/h）；濕度＝當天平均。昨天的數字是模式回算，不是測站實測。</p></details>" +
      '<p class="note">來源 ' + (src.url ? '<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.name || "Open-Meteo") + "</a>" : esc(src.name || "")) +
      (src.license ? "（" + esc(src.license) + "）" : "") + "。" + esc(src.note || "") + "</p>";
    return h;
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
    const box = document.getElementById("local-wx"), open = [...box.querySelectorAll("details")].map((d) => d.open);
    box.innerHTML = weather(doc.weather);
    box.querySelectorAll("details").forEach((d, i) => (d.open = !!open[i]));   /* 每分鐘重畫一次，展開的不要收起來 */
    document.getElementById("local-map").innerHTML = poi(doc.poi, doc.meta);
  }
  /* 重畫後焦點放回剛才按的按鈕，鍵盤操作才不會跳回頁首 */
  function redraw(attr, v) {
    draw();
    const el = [...document.querySelectorAll("#local-wx [" + attr + "]")].find((b) => b.getAttribute(attr) === v);
    if (el) el.focus({ preventScroll: true });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-wxday]"), a = e.target.closest("[data-wxset]");
    if (b) { day = b.dataset.wxday; redraw("data-wxday", day); }
    if (a) { place = a.dataset.wxset; redraw("data-wxset", place); document.querySelector("#local-wx .wx-head").scrollIntoView({ block: "nearest", behavior: "smooth" }); }   /* 手機上趨勢在畫面外，捲回去看 */
  });
  document.addEventListener("change", (e) => {
    const s2 = e.target.closest("[data-wxplace]");
    if (s2) { place = s2.value; draw(); document.querySelector("[data-wxplace]").focus({ preventScroll: true }); }
  });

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
