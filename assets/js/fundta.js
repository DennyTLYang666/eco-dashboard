/* 技術指標：南山基金、台壽基金（指標表可篩選、排序）與股市頁（各指數、個股），共用同一套表格與線圖。
   基金淨值來自 eco-data 的 funds_nanshan_nav.json、funds_tlife_nav.json，股市日線來自 stocks_ta.json；指標由 ta.js 在瀏覽器計算。
   只陳述指標狀態，不給買賣建議。 */
window.ECO = window.ECO || {};
(function () {
  const F = ECO.fmt, esc = F.esc, $ = (id) => document.getElementById(id);
  const TREND = { bull: ["多頭排列", "up"], bear: ["空頭排列", "down"], mix: ["交錯", "flat"] };
  /* 訊號：[名稱, 說明] */
  const SIG = {
    gold: ["月線上穿季線", "近 5 個淨值日內，20 日線由下往上穿過 60 日線（黃金交叉）"],
    dead: ["月線下穿季線", "近 5 個淨值日內，20 日線由上往下穿過 60 日線（死亡交叉）"],
    macdup: ["MACD 翻正", "近 5 個淨值日內，MACD 柱由負轉正"],
    macddn: ["MACD 翻負", "近 5 個淨值日內，MACD 柱由正轉負"],
    hot: ["RSI ≥ 70", "14 日 RSI 在 70 以上（一般稱過熱）"],
    cold: ["RSI ≤ 30", "14 日 RSI 在 30 以下（一般稱超賣）"],
    bbup: ["突破布林上軌", "淨值高於 20 日布林通道上軌"],
    bbdn: ["跌破布林下軌", "淨值低於 20 日布林通道下軌"],
    high: ["一年新高", "淨值是最近一年最高"],
    low: ["一年新低", "淨值是最近一年最低"]
  };
  const COLS = [["n", "名稱", 0], ["nav", "淨值", 1, "hide-s"], ["d1", "日", 1, "hide-s"], ["m1", "近 21 日", 1, "hide-s"], ["trend", "均線", 0], ["b20", "月線乖離", 1, "hide-s"],
    ["b60", "季線乖離", 1, "hide-s"], ["rsi", "RSI", 1], ["k", "K / D", 1, "hide-s"], ["oscp", "MACD 柱", 1, "hide-s"], ["pb", "布林位置", 1, "hide-s"], ["pos", "一年位置", 1, "hide-s"], ["dd", "距一年高", 1]];
  const STALE = 14;  // 比最新資料日落後幾天，視為停更、不判斷
  const def = () => ({ q: "", grp: "", trend: "", sig: "", nodiv: false, sort: "b20", asc: false, limit: 60 });
  const S = { doc: null, days: 120, charts: [], cur: null };
  /* 三個來源各自一份狀態；px＝這個來源的價格叫什麼 */
  const mkV = (o) => Object.assign({ uni: null, nav: null, rows: null, skip: null, flt: def(), state: "", px: "淨值" }, o);
  const VS = {
    nanshan: mkV({ id: "nanshan", box: "fund-ta", title: "南山基金技術指標", src: "南山人壽官網", files: ["funds_nanshan", "funds_nanshan_nav"], none: "多為委託投資帳戶" }),
    tlife: mkV({ id: "tlife", box: "fund-tta", title: "台壽基金技術指標", src: "台灣人壽官網", files: ["funds_tlife", "funds_tlife_nav"], none: "多為 ETF、委託投資帳戶；會從每天的清單慢慢累積，滿 60 筆才列" }),
    stocks: mkV({ id: "stocks", box: "stock-ta", title: "股市技術指標", px: "收盤", files: ["stocks_ta"] })
  };
  const word = (V, t) => V.px === "淨值" ? t : t.replace(/淨值/g, V.px);
  const viewOf = (el) => { const b = el.closest(".ta-box"); return Object.values(VS).find((v) => b && v.box === b.id); };

  /* ---------- 計算 ---------- */
  function series(V, base) {
    if (V.id === "stocks") { const x = V.nav.items.find((i) => i.id === base); return { dates: x.dates, v: x.c, h: x.h, l: x.l }; }
    const d = V.nav.dates, v = V.nav.nav[base] || [], ds = [], vs = [];
    v.forEach((x, i) => { if (x != null) { ds.push(d[i]); vs.push(x); } });
    return { dates: ds, v: vs };
  }

  /* 歷史淨值的代碼：同代碼的不同級別共用；台壽 CFG 開頭的單位淨值不同，自己一份 */
  const baseOf = (key) => key.includes("-CFG") ? key : key.split("-")[0];

  function computeStocks(V) {
    const gn = {};
    V.nav.groups.forEach((g) => (gn[g.id] = g.name));
    V.rows = V.nav.items.map((x) => {
      const o = ECO.ta.summary(x.dates, x.c, x.h, x.l);
      /* 報價時間離產生資料不到 30 分鐘＝多半還在盤中，最後一筆不是收盤價 */
      return o && Object.assign(o, { key: x.id, base: x.id, n: x.name, tag: (gn[x.group] || "") + "・" + F.md(o.date), live: !!x.time && Date.parse(V.nav.updated) - Date.parse(x.time) < 30 * 6e4 });
    }).filter(Boolean);
  }

  function compute(V) {
    if (V.id === "stocks") return computeStocks(V);
    const ix = {}, seen = {}, rows = [], skip = { cash: 0, none: [], old: [], wait: 0 };
    V.uni.cols.forEach((c, i) => (ix[c] = i));
    const newest = Date.parse(V.nav.dates[V.nav.dates.length - 1]);
    V.uni.rows.forEach((r) => {
      const base = baseOf(r[ix.k]);
      if (seen[base]) { seen[base].find += " " + r[ix.n] + " " + r[ix.k]; return; }  // 同代碼的不同級別淨值相同，只列一次（用哪個名稱、代碼都搜尋得到）
      const it = seen[base] = { find: r[ix.n] + " " + r[ix.k] };
      if (r[ix.grp] === "cash") { skip.cash++; return; }  // 貨幣型天天小漲，指標沒有意義
      const s = series(V, base), o = ECO.ta.summary(s.dates, s.v);
      if (!o) { if (!V.nav.sync[base] && "AB".includes(r[ix.ty]) && base !== r[ix.k]) skip.wait++; else skip.none.push(r[ix.n]); return; }
      if ((newest - Date.parse(o.date)) / 864e5 > STALE) { skip.old.push(r[ix.n]); return; }
      rows.push(Object.assign(it, o, { key: r[ix.k], base: base, n: r[ix.n], grp: r[ix.grp], theme: r[ix.theme], cc: r[ix.cc], tag: themeName(r[ix.theme]) + "・" + r[ix.cc], div: !!V.nav.div[base] }));
    });
    V.rows = rows;
    V.skip = skip;
  }

  /* ---------- 頁面 ---------- */
  const grpName = (id) => ((S.doc.groups || []).find((g) => g.id === id) || {}).name || id;
  const themeName = (id) => ((S.doc.themes || []).find((t) => t.id === id) || {}).label || id;
  const divTag = '<span class="chip ta-div" title="淨值沒有還原配息：除息日淨值會下跌，均線、RSI、MACD 會偏空">配息未還原</span>';

  const liveTag = '<span class="chip ta-div" title="資料產生時還在交易，最後一筆是盤中價，收盤後指標會變">盤中</span>';
  const tags = (r) => (r.div ? " " + divTag : "") + (r.live ? " " + liveTag : "");

  function pageStocks(V, box) {
    if (V.state === "err") { box.innerHTML = '<section class="block"><h2>股市技術指標</h2><p class="mut">日線還沒有產生或載入失敗，資料站下次更新後就會有。</p></section>'; return; }
    if (!V.rows) { box.innerHTML = '<section class="block"><p class="mut">技術指標載入中…</p></section>'; return; }
    const cnt = (t) => V.rows.filter((r) => r.trend === t).length;
    box.innerHTML = '<section class="block"><h2>股市技術指標</h2><p class="mut">均線：' + Object.keys(TREND).map((t) => TREND[t][0] + " " + cnt(t)).join("、") + "・來源：Yahoo Finance 日線・" + esc(ECO.news.when(V.nav.updated)) + ' 更新</p><div class="ta-res"></div>' +
      '<p class="note">指標只描述過去走勢，不是買賣建議。各市場休市日不同，日期列在名稱下方；標「盤中」的最後一筆還不是收盤價。股價沒有還原股利。</p></section>';
    table(V);
  }

  function page(V) {
    const box = $(V.box);
    if (!box) return;
    if (V.id === "stocks") return pageStocks(V, box);
    if (V.state === "err") { box.innerHTML = '<section class="block"><h2>' + V.title + '</h2><p class="mut">歷史淨值還沒有產生或載入失敗。資料站每日更新後就會有，請稍後重新整理。</p></section>'; return; }
    if (!V.rows) { box.innerHTML = '<section class="block"><p class="mut">載入中…</p></section>'; return; }
    const cnt = (f) => V.rows.filter(f).length, last = V.nav.dates[V.nav.dates.length - 1];
    const tile = (attr, v, name, tip, n) => '<button type="button" class="ta-tile" ' + attr + '="' + v + '" title="' + esc(tip) + '"><b>' + n + "</b><span>" + esc(name) + "</span></button>";
    const sk = V.skip;
    box.innerHTML = '<section class="block"><h2>' + V.title + '</h2><p class="mut">淨值到 ' + esc(F.md(last)) + "・" + V.rows.length + " 檔・來源：" + V.src + "歷史淨值（最近約一年，之後每天累積）・" + esc(ECO.news.when(V.nav.updated)) + " 更新</p>" +
      (sk.wait ? '<p class="note">還有 ' + sk.wait + " 檔的歷史淨值在分批補抓，每次每日更新補 400 檔，補完才會列出。</p>" : "") +
      '<p class="note">指標只描述過去淨值的走勢，不是買賣建議。基金以淨值計算、沒有盤中高低價，KD 用淨值的 9 日高低點代替。境外基金淨值通常晚一到兩天。</p></section>' +
      '<section class="block"><h2>目前狀態</h2><p class="mut">數字是檔數，點一下只看那些基金，再點一次取消。</p><div class="ta-tiles">' +
      Object.keys(TREND).map((t) => tile("data-tat", t, "均線" + TREND[t][0], t === "bull" ? "淨值 > 5 日 > 20 日 > 60 日線" : t === "bear" ? "淨值 < 5 日 < 20 日 < 60 日線" : "均線沒有依序排列", cnt((r) => r.trend === t))).join("") +
      Object.keys(SIG).map((s) => tile("data-tas", s, SIG[s][0], SIG[s][1], cnt((r) => r.sig.includes(s)))).join("") + "</div></section>" +
      '<section class="block"><h2>指標表</h2><div class="ffilters ta-f"><input type="search" data-ta="q" placeholder="搜尋名稱、代碼" aria-label="搜尋基金"><select data-ta="grp" aria-label="大分類"><option value="">全部大分類</option>' +
      S.doc.groups.filter((g) => cnt((r) => r.grp === g.id)).map((g) => '<option value="' + esc(g.id) + '">' + esc(g.name) + "（" + cnt((r) => r.grp === g.id) + "）</option>").join("") +
      '</select><label class="chk"><input type="checkbox" data-ta="nodiv">不看配息基金</label><button type="button" data-tareset>清除條件</button></div><div class="ta-res"></div>' +
      '<p class="mut">沒有列入：貨幣型 ' + sk.cash + " 檔（天天小漲，指標沒有意義）" + (sk.none.length ? "、官網沒有足夠歷史淨值 " + sk.none.length + " 檔（" + V.none + "）" : "") + (sk.old.length ? "、淨值停更 " + sk.old.length + " 檔" : "") + "。</p></section>";
    table(V);
  }

  function table(V) {
    const f = V.flt, root = $(V.box), box = root && root.querySelector(".ta-res"), st = V.id === "stocks";
    if (!box) return;
    const q = f.q.trim().toLowerCase();
    const rows = V.rows.filter((r) => (!f.grp || r.grp === f.grp) && (!f.trend || r.trend === f.trend) && (!f.sig || r.sig.includes(f.sig)) && (!f.nodiv || !r.div) && (!q || r.find.toLowerCase().includes(q)));
    const sg = f.asc ? 1 : -1, ord = { bull: 2, mix: 1, bear: 0 };
    rows.sort((a, b) => {
      const x = f.sort === "trend" ? ord[a.trend] : a[f.sort], y = f.sort === "trend" ? ord[b.trend] : b[f.sort];
      if (x == null || y == null) return (x == null) - (y == null);
      return typeof x === "string" ? sg * x.localeCompare(y, "zh-Hant") : sg * (x - y);
    });
    root.querySelectorAll(".ta-tile").forEach((b) => { const on = b.dataset.tat ? b.dataset.tat === f.trend : b.dataset.tas === f.sig; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    const p = (v, d, hide) => '<td class="r ' + (hide ? "hide-s " : "") + F.dir(v) + '">' + F.sign(v, d, "%") + "</td>";
    const n = (t, hide) => '<td class="r' + (hide ? " hide-s" : "") + '">' + t + "</td>";
    const shown = rows.slice(0, f.limit);
    box.innerHTML = '<p class="mut">' + (st ? "" : "符合 " + rows.length + " 檔・") + '點名稱看線圖</p><div class="tablewrap"><table class="mtable ftable"><thead><tr>' +
      COLS.map((c) => '<th class="' + (c[2] ? "r " : "") + (c[3] || "") + '"><button type="button" data-tasort="' + c[0] + '">' + word(V, c[1]) + (f.sort === c[0] ? (f.asc ? " ▲" : " ▼") : "") + "</button></th>").join("") + "</tr></thead><tbody>" +
      (shown.map((r) => '<tr><td class="nm"><button type="button" class="linkish" data-tafund="' + esc(V.id + "|" + r.key) + '">' + esc(r.n) + '</button><div class="mut">' + esc(r.tag) + tags(r) + "</div>" +
        (r.sig.length ? '<div class="ta-sigs">' + r.sig.map((s) => '<span class="chip" title="' + esc(word(V, SIG[s][1])) + '">' + esc(SIG[s][0]) + "</span>").join("") + "</div>" : "") + "</td>" +
        n(F.num(r.nav, 2) + '<div class="mut">' + esc(F.md(r.date)) + "</div>", 1) + p(r.d1, 2, 1) + p(r.m1, 1, 1) + '<td class="' + TREND[r.trend][1] + '">' + TREND[r.trend][0] + "</td>" + p(r.b20, 1, 1) + p(r.b60, 1, 1) +
        n(F.num(r.rsi, 1)) + n(F.num(r.k, 0) + " / " + F.num(r.d, 0), 1) + p(r.oscp, 2, 1) + n(r.pb == null ? "—" : F.num(r.pb, 0) + "%", 1) + n(r.pos == null ? "—" : F.num(r.pos, 0) + "%", 1) + p(r.dd, 1) + "</tr>").join("") ||
        '<tr><td colspan="13" class="mut">沒有符合的基金。</td></tr>') + "</tbody></table></div>" +
      (rows.length > shown.length ? '<button type="button" class="more-btn" data-tamore>再顯示 60 筆（還有 ' + (rows.length - shown.length) + " 筆）</button>" : "") +
      '<p class="mut">MACD 柱以占' + V.px + "的 % 表示，才能互相比較。布林位置：0%＝下軌、100%＝上軌。一年位置：0%＝一年最低、100%＝一年最高。</p>";
  }

  /* ---------- 單檔線圖 ---------- */
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function kill() { S.charts.forEach((c) => c.destroy()); S.charts = []; }

  function open(id) {
    const V = VS[id.split("|")[0]], key = id.slice(id.indexOf("|") + 1);
    if (!V.rows && V.state !== "err") { load(V).then(() => open(id)); return; }  // 從基金明細、股市方塊點進來，資料可能還沒載
    const r = V.rows && V.rows.find((x) => x.base === (V.id === "stocks" ? key : baseOf(key)));
    if (!r) { ECO.dialog.open("技術線圖", '<p class="mut">' + (!V.rows ? "歷史資料載入失敗，稍後再試。" : V.id === "stocks" ? "這一項的日線不足 60 筆，還不能算指標。" : "這檔沒有技術線圖：貨幣型不適用，或官網沒有足夠的歷史淨值（例如 ETF、委託投資帳戶），也可能還在分批補抓。") + "</p>"); return; }
    kill();
    S.cur = { V: V, r: r };
    const st = V.id === "stocks";
    const line = (k, v) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>";
    const pc = (v, d) => '<b class="' + F.dir(v) + '">' + F.sign(v, d, "%") + "</b>";
    const pane = (id, title, lg, h) => '<div class="ta-pane"><p class="ta-h"><b>' + title + "</b>" + lg.map((l) => '<span><i class="' + (l[2] || "") + '" style="--k:var(' + l[1] + ')"></i>' + l[0] + "</span>").join("") + '</p><div class="ta-cv" style="height:' + h + 'px"><canvas id="' + id + '" role="img" aria-label="' + esc(r.n + " " + title) + '"></canvas></div></div>';
    ECO.dialog.open(r.n, '<p class="mut">' + esc(r.tag) + "・" + V.px + " " + F.num(r.nav, st || r.nav >= 100 ? 2 : 4) + (st ? "" : "（" + esc(F.md(r.date)) + "）") + tags(r) + "</p>" +
      '<div class="seg ta-seg" role="group" aria-label="圖表區間">' + [[60, "3 個月"], [120, "半年"], [260, "1 年"]].map((d) => '<button type="button" data-tadays="' + d[0] + '">' + d[1] + "</button>").join("") + "</div>" +
      pane("ta-c1", V.px + "與均線", [[V.px, "--ta1"], ["20 日", "--ta2"], ["60 日", "--ta3"], ["120 日", "--ta4"], ["布林通道", "--muted", "band"]], 230) +
      pane("ta-c2", "RSI 14", [["RSI", "--ta1"]], 90) + pane("ta-c3", st ? "KD 9" : "KD 9（以淨值計）", [["K", "--ta1"], ["D", "--ta2"]], 90) + pane("ta-c4", "MACD 12-26-9", [["DIF", "--ta1"], ["訊號線", "--ta2"], ["柱", "--muted", "band"]], 100) +
      '<dl class="dgrid">' + line("均線", '<span class="' + TREND[r.trend][1] + '">' + TREND[r.trend][0] + "</span>") + line("月線乖離", pc(r.b20, 1)) + line("季線乖離", pc(r.b60, 1)) + line("RSI", F.num(r.rsi, 1)) + line("K / D", F.num(r.k, 1) + " / " + F.num(r.d, 1)) +
      line("MACD 柱", pc(r.oscp, 2)) + line("布林位置", r.pb == null ? "—" : F.num(r.pb, 0) + "%") + line("一年高／低", F.num(r.hi, 2) + " / " + F.num(r.lo, 2)) + line("距一年高", pc(r.dd, 1)) + "</dl>" +
      (r.sig.length ? "<ul>" + r.sig.map((s) => "<li>" + esc(word(V, SIG[s][1])) + "</li>").join("") + "</ul>" : "") +
      (r.div ? '<p class="note">這檔有配息，淨值沒有把配息加回去：除息會讓淨值往下掉，指標會比實際含息表現偏空。</p>' : "") +
      '<p class="mut">指標描述過去走勢，不代表未來，不是買賣建議。</p>');
    draw();
  }

  function draw() {
    if (!S.cur || !$("ta-c1")) return;
    const V = S.cur.V, r = S.cur.r;
    kill();
    document.querySelectorAll("[data-tadays]").forEach((b) => b.classList.toggle("on", +b.dataset.tadays === S.days));
    const s = series(V, r.base), a = ECO.ta.all(s.v, s.h, s.l), st = Math.max(0, s.v.length - S.days), cut = (x) => x.slice(st), labels = cut(s.dates);
    const grid = css("--line"), ink = css("--muted"), c = [1, 2, 3, 4].map((i) => css("--ta" + i));
    const L = (label, data, color, o) => Object.assign({ type: "line", label: label, data: cut(data), borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0 }, o);
    /* 參考線（RSI 30／70、KD 20／80）：畫成淡實線，不進圖例與提示框 */
    const ref = (y) => ({ type: "line", label: "", ref: true, data: labels.map(() => y), borderColor: ink + "66", borderWidth: 1, pointRadius: 0, pointHoverRadius: 0 });
    const mk = (id, sets, y, xt, dec) => S.charts.push(new Chart($(id).getContext("2d"), {
      data: { labels: labels, datasets: sets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { filter: (i) => !i.dataset.ref, callbacks: { title: (i) => i.length ? i[0].label : "", label: (i) => " " + i.dataset.label + "：" + F.num(i.parsed.y, dec) } } },
        scales: {
          x: { grid: { display: false }, ticks: { display: xt, color: ink, maxTicksLimit: 6, maxRotation: 0, callback: function (v) { return F.md(this.getLabelForValue(v)); } } },
          y: Object.assign({ grid: { color: grid }, afterFit: (ax) => { ax.width = r.hi >= 1e4 ? 54 : 46; }, ticks: { color: ink, maxTicksLimit: 5 } }, y)
        }
      }
    }));
    const nd = r.nav >= 100 || V.id === "stocks" ? 2 : r.nav >= 10 ? 3 : 4, band = { borderColor: ink, borderWidth: 1 };
    const pct = { min: 0, max: 100 };
    mk("ta-c1", [L(V.px, s.v, c[0]), L("20 日線", a.ma20, c[1]), L("60 日線", a.ma60, c[2]), L("120 日線", a.ma120, c[3]), L("布林上軌", a.boll.up, ink, Object.assign({ fill: "+1", backgroundColor: ink + "1f" }, band)), L("布林下軌", a.boll.lo, ink, band)], { grace: "3%" }, true, nd);
    mk("ta-c2", [L("RSI", a.rsi, c[0]), ref(70), ref(30)], Object.assign({ afterBuildTicks: (x) => { x.ticks = [0, 30, 70, 100].map((v) => ({ value: v })); } }, pct), false, 1);
    mk("ta-c3", [L("K", a.kd.k, c[0]), L("D", a.kd.d, c[1]), ref(80), ref(20)], Object.assign({ afterBuildTicks: (x) => { x.ticks = [0, 20, 80, 100].map((v) => ({ value: v })); } }, pct), false, 1);
    const osc = cut(a.macd.osc), up = css("--up"), dn = css("--down");
    mk("ta-c4", [L("DIF", a.macd.dif, c[0]), L("訊號線", a.macd.sig, c[1]), { type: "bar", label: "柱", data: osc, backgroundColor: osc.map((v) => v >= 0 ? up : dn), borderRadius: 2, categoryPercentage: 0.9, barPercentage: 0.8 }], {}, true, 4);
  }

  /* ---------- 載入與事件 ---------- */
  function load(V) {
    if (V.state === "run" || V.state === "ok") return V.job;
    V.state = "run";
    page(V);
    const job = V.job = Promise.all(V.files.map((n) => ECO.load("data/site/" + n + ".json"))).then((r) => {
      if (V.job !== job) return;  // 載入途中資料又更新，用新的那次
      V.uni = r[0];
      V.nav = r[r.length - 1];
      compute(V);
      V.state = "ok";
      page(V);
    }).catch(() => { if (V.job === job) { V.state = "err"; page(V); } });
    return job;
  }

  ECO.fundta = {
    /* 資料更新：下次打開重新載入；正在看就立刻重載，篩選條件會回到預設 */
    reset: (doc) => { S.doc = doc; Object.values(VS).forEach((V) => { V.state = ""; V.rows = null; V.flt = def(); }); },
    show: (id) => { if (S.doc || id === "stocks") load(VS[id]); },
    /* 股市方塊的新聞視窗用：這一項有沒有技術線圖 */
    link: (id) => { const t = ECO.tiles && ECO.tiles[id]; return t && ["us", "ai", "asia"].includes(t.group) ? '<button type="button" class="linkish" data-tafund="stocks|' + esc(id) + '">技術線圖 ›</button>' : ""; },
    redraw: draw
  };

  document.addEventListener("click", (e) => {
    const t = e.target;
    let b;
    if ((b = t.closest("[data-tafund]"))) return open(b.dataset.tafund);
    if ((b = t.closest("[data-tadays]"))) { S.days = +b.dataset.tadays; return draw(); }
    const V = viewOf(t), f = V && V.flt;
    if (!V) return;
    if ((b = t.closest("[data-tat]"))) { f.trend = f.trend === b.dataset.tat ? "" : b.dataset.tat; f.limit = 60; table(V); }
    else if ((b = t.closest("[data-tas]"))) { f.sig = f.sig === b.dataset.tas ? "" : b.dataset.tas; f.limit = 60; table(V); }
    else if ((b = t.closest("[data-tasort]"))) { const k = b.dataset.tasort; f.asc = f.sort === k ? !f.asc : k === "n"; f.sort = k; table(V); }
    else if (t.closest("[data-tamore]")) { f.limit += 60; table(V); }
    else if (t.closest("[data-tareset]")) { V.flt = def(); page(V); }
  });
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-ta]"), V = el && viewOf(el);
    if (!V) return;
    V.flt[el.dataset.ta] = el.type === "checkbox" ? el.checked : el.value;
    V.flt.limit = 60;
    table(V);
  });
  const dlg = $("dlg");
  if (dlg) dlg.addEventListener("close", () => { kill(); S.cur = null; });
})();
