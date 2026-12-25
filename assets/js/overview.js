/* 概覽：一個畫面看完今天。只放摘要，細節都在各頁：
   ①氣氛＋今天動得比平常大的標的 ②八張摘要卡（每張對應一個頁面，整張可點）③接下來的大事、重點新聞。 */
(function () {
  const F = ECO.fmt, esc = F.esc, $ = (id) => document.getElementById(id);
  const LEVELS = 5;

  /* ---------- 今天動得比平常大：今天的漲跌 ≥ 前面約 1 個月每日漲跌標準差的 2 倍 ---------- */
  const SKIP = /^(cross|twd|twd_c)$/;   // 由別的標的換算出來的，不重複列（美元／台幣另外保留）
  const MIN_DAYS = 15;                  // 樣本太少不判斷
  const SPOT = { xauusd: "xau_spot", silver: "xag_spot", platinum: "xpt_spot", palladium: "xpd_spot" };  // 現貨累積夠了就不再列期貨
  function unusual(today) {
    const T = ECO.tiles, lim = Date.parse(today) - 4 * 864e5, long = (t) => t && t.spark.length > MIN_DAYS + 1;
    return Object.values(T).filter((t) => (!SKIP.test(t.group) || t.id === "usdtwd") && !long(T[SPOT[t.id]]) && !t.stale && t.chg != null && Date.parse(t.date) >= lim).map((t) => {
      const v = t.spark || [], r = [];
      for (let i = 1; i < v.length - 1; i++) if (v[i - 1]) r.push(t.kind === "rate" ? v[i] - v[i - 1] : (v[i] / v[i - 1] - 1) * 100);  // 不含今天
      if (r.length < MIN_DAYS) return null;
      const m = r.reduce((a, b) => a + b, 0) / r.length, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) * (b - m), 0) / r.length);
      return sd > 0 ? { t: t, sd: sd, z: Math.abs(t.chg) / sd } : null;
    }).filter((x) => x && x.z >= 2).sort((a, b) => b.z - a.z).slice(0, 6);
  }

  function top(m, today) {
    const list = unusual(today);
    const gauge = Array.from({ length: LEVELS }, (_, i) => '<i class="seg' + (i <= m.level ? " on" : "") + '"></i>').join("");
    return '<div class="mood lv' + m.level + '"><div class="mood-k">今日氣氛</div><div class="mood-v">' + esc(m.label) + '</div><div class="gauge" aria-hidden="true">' + gauge + "</div>" +
      '<div class="mood-w">' + (m.why || []).map((w) => "<span>" + esc(w) + "</span>").join("") + '<details><summary>怎麼算</summary><p>' + esc(m.rule) + "</p></details></div></div>" +
      '<div class="odd"><h2>今天動得比平常大</h2>' + (list.length ? '<div class="odds">' + list.map((x) =>
        '<button type="button" class="oddb" data-news="' + esc(x.t.id) + '" data-title="' + esc(x.t.name) + '" data-yq="' + esc(x.t.yq || "") + '"><b>' + esc(x.t.name.replace(/（.*/, "")) + '</b><span class="' + F.dir(x.t.chg) + '">' + F.chg(x.t, x.t.chg) + '</span><small class="mut">平常約 ±' + F.num(x.sd, x.t.kind === "rate" ? 2 : 1) + (x.t.kind === "rate" ? " pp" : "%") + "</small></button>").join("") + "</div>"
        : '<p class="mut">沒有，所有標的的波動都在平常範圍內。</p>') + "</div>";
  }

  /* ---------- 摘要卡 ---------- */
  const row = (name, val, chg) => '<span class="or"><span class="on">' + esc(name) + '</span><span class="ov">' + val + '</span><span class="oc">' + (chg || "") + "</span></span>";
  const chgHtml = (t) => '<span class="' + F.dir(t.chg) + '">' + F.chg(t, t.chg) + "</span>";
  const tr = (id, name) => { const t = ECO.tiles[id]; return t ? row(name, F.num(t.value, t.dec) + (t.kind === "rate" ? "%" : ""), chgHtml(t)) : ""; };
  function card(href, title, say, rows) {
    const b = rows.filter(Boolean).join("");
    return b ? '<a class="ocard2" href="' + href + '"><span class="oh"><b>' + title + "</b><em>" + esc(say || "") + "</em></span>" + b + "</a>" : "";
  }
  const inGroup = (re) => Object.values(ECO.tiles).filter((t) => re.test(t.group) && t.chg != null);
  const ud = (list) => list.length ? list.filter((t) => t.chg > 0.005).length + " 漲・" + list.filter((t) => t.chg < -0.005).length + " 跌" : "";
  const yi = (v) => '<span class="' + F.dir(v) + '">' + F.sign(v, 0, " 億") + "</span>";
  const mut = (s) => '<span class="mut">' + s + "</span>";

  function cards(d) {
    const T = ECO.tiles, u = T.usdtwd, y = T.us10y, vix = T.vix, out = [];
    out.push(card("#stocks/quote", "股市", ud(inGroup(/^(us|asia)$/)), [tr("twii", "台股加權"), tr("spx", "標普 500"), tr("ixic", "那斯達克"), tr("sox", "費城半導體")]));
    /* 現貨要滿 2 天才有漲跌，還沒有就先顯示期貨並標明 */
    out.push(card("#fx/quote", "外匯・黃金", u ? (u.chg > 0.05 ? "台幣貶" : u.chg < -0.05 ? "台幣升" : "台幣持平") : "",
      [T.xau_spot ? tr("xau_spot", "黃金 XAUUSD") : tr("xauusd", "黃金期貨"), tr("usdtwd", "美元／台幣"), tr("twd_jpy", "日圓／台幣"), tr("eurusd", "歐元／美元")]));
    const sp = d.trends.curve && d.trends.curve.spreads && d.trends.curve.spreads["10 年減 2 年"];
    out.push(card("#rates/quote", "利率與風險", y ? (y.chg > 0.005 ? "殖利率上升" : y.chg < -0.005 ? "殖利率下降" : "殖利率持平") : "", [tr("us10y", "美債 10 年"), tr("us2y", "美債 2 年"),
      sp == null ? "" : row("10 年減 2 年", F.sign(sp, 2, " pp"), mut(sp < 0 ? "倒掛" : "正常")),
      vix ? row("VIX 恐慌指數", F.num(vix.value, 1), vix.value >= 20 ? '<span class="warnc">' + (vix.value >= 30 ? "恐慌" : "偏緊張") + "</span>" : mut("平穩")) : ""]));
    out.push(card("#cmd/quote", "商品・加密", ud(inGroup(/^(cmd|agri)$/)), [tr("brent", "布蘭特原油"), tr("natgas", "天然氣") || tr("wti", "WTI 原油"), tr("copper", "銅"), tr("twd_btc", "比特幣（台幣）")]));

    const i = d.chips && d.chips.inst, n = d.chips && d.chips.night;
    out.push(card("#stocks/chips", "台股籌碼", i && i.streak ? "外資連" + (i.streak > 0 ? "買 " : "賣 ") + Math.abs(i.streak) + " 天" : "", [
      i && row("外資 " + F.md(i.latest.date), "", yi(i.latest.foreign)), i && row("三大法人合計", "", yi(i.latest.total)), i && i.sum && row("外資近 20 日", "", yi(i.sum.d20.foreign)),
      n && row("台指期夜盤", F.num(n.last, 0), '<span class="' + F.dir(n.pct) + '">' + F.sign(n.pct, 2, "%") + "</span>")]));

    const mac = (id, name) => { const m = d.macro.find((x) => x.id === id); return m && !m.empty ? row(name, F.num(m.value, m.dec) + (m.unit === "%" ? "%" : ""), mut("前 " + F.num(m.prev, m.dec))) : ""; };
    const us = d.macro.filter((m) => m.country === "us" && !m.empty), k = (v) => us.filter((m) => m.verdict === v).length;
    out.push(card("#macro/data", "總經", us.length ? "美國 " + k("好") + " 好・" + k("壞") + " 壞" : "", [mac("us_ff", "聯準會利率"), mac("us_cpi", "美國 CPI 年增"), mac("us_unrate", "美國失業率"), mac("tw_signal", "台灣景氣燈號分數")]));

    const fs = inGroup(/^f_/).sort((a, b) => b.chg - a.chg), fr = (t) => row(t.name.replace(/ [A-Z]+$/, ""), "", chgHtml(t));
    out.push(card("#funds/cat", "基金類別", ud(fs), (fs.length > 4 ? fs.slice(0, 2).concat(fs.slice(-2)) : fs).map(fr)));

    const w = ECO.local.summary(d.weather);
    if (w) out.push(card("#local/wx", "桃園天氣", w.say, w.rows.map((r) => row(r[0], r[1], r[2]))));
    return out.join("");
  }

  /* ---------- 接下來的大事：重要的優先，不足 4 個用次要的補 ---------- */
  function events(d) {
    const at = (e) => e.date + (e.time || "99"), alive = d.calendar.filter((e) => e.scope !== "other" && !["past", "done", "old"].includes(ECO.evStatus(e).k));
    const l = alive.filter((e) => e.importance === "H").concat(alive.filter((e) => e.importance !== "H")).slice(0, 4).sort((a, b) => at(a).localeCompare(at(b)));
    const fed = ECO.rates.brief(d.rates), num = (e) => [e.forecast ? "預期 " + esc(e.forecast) : "", e.previous ? "前值 " + esc(e.previous) : ""].filter(Boolean).join("・");
    return (fed ? '<a class="fedline" href="#rates/quote">' + fed + "</a>" : "") + (l.length ? '<ul class="oev">' + l.map((e) =>
      '<li><span class="when2">' + F.md(e.date) + "（" + F.wd(e.date) + "）" + esc(e.time || "") + "</span><span>" + (e.importance === "H" ? '<span class="imp" title="重要事件">★</span> ' : "") + (e.event.startsWith(e.country) ? "" : esc(e.country) + " ") + esc(e.event) + " " + mut(num(e)) + "</span></li>").join("") + "</ul>"
      : '<p class="mut">目前沒有排定的財經事件。</p>');
  }

  ECO.renderOverview = function (d) {
    const today = F.tpe(new Date(), { year: "numeric", month: "2-digit", day: "2-digit" }).replace(/\//g, "-");
    $("ov-top").innerHTML = top(d.overview.mood, today);
    $("ov-cards").innerHTML = cards(d);
    $("ov-events").innerHTML = events(d);
    $("news-block").hidden = !ECO.newsfeed.hasDigest();
  };
})();
