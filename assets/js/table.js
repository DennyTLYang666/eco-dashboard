/* 「全部報價」頁：把資料站的所有標的放進一張表，可排序、篩選、下載 CSV。
   控制列只建一次（重新整理資料時只重畫表身，所以輸入中的文字不會被洗掉）。 */
(function () {
  const F = ECO.fmt, esc = F.esc;
  const COLS = [["grp", "分類", false], ["name", "名稱", false], ["value", "最新", true], ["chg", "日", true], ["w1", "週", true], ["m1", "月", true], ["m6", "半年", true], ["y1", "一年", true], ["y3", "三年", true], ["from_high", "距一年高", true], ["date", "資料日", true]];
  const S = { rows: [], groups: [], sel: new Set(), q: "", dir: "all", move: null, dd: null, sort: { key: null, asc: false }, perf: "chg", more: false, built: false, box: null };
  const PERF = [["chg", "日"], ["w1", "週"], ["m1", "月"], ["m6", "半年"], ["y1", "一年"], ["y3", "三年"], ["from_high", "高點"]];  // 手機版「績效」欄可切換的期間
  const HEAT = { chg: [0.5, 1.5, 3], w1: [1, 3, 6], m1: [2, 6, 12], m6: [5, 15, 30], y1: [8, 20, 40], y3: [15, 40, 80], from_high: [5, 10, 20] };  // 手機版底色深淺的門檻（%；利率類改用 pp）
  const HEAT_RATE = { chg: [0.03, 0.08, 0.15], w1: [0.08, 0.2, 0.4], m1: [0.15, 0.4, 0.8], m6: [0.25, 0.6, 1.2], y1: [0.4, 1, 2], y3: [0.5, 1.5, 3], from_high: [5, 10, 20] };

  const brief = (n) => String(n).replace(/（[^）]*）/g, "");  // 分類名稱去掉括號說明，按鈕與欄位才不會太長
  function flatten(ov) {
    const rows = [];
    ov.groups.forEach((g, gi) => g.tiles.forEach((t, ti) => rows.push({ t: t, gid: g.id, gname: g.name, gi: gi, ti: ti })));
    return rows;
  }

  function build() {
    S.box.innerHTML =
      '<div class="tmob">' +
        '<div class="seg" role="group" aria-label="績效期間" data-t="perf">' + PERF.map((x) => '<button type="button" data-p="' + x[0] + '"' + (x[0] === S.perf ? ' class="on"' : "") + ">" + x[1] + "</button>").join("") + "</div>" +
        '<select data-t="msort" aria-label="排序"><option value="def">預設順序</option><option value="perf-desc">績效 高→低</option><option value="perf-asc">績效 低→高</option><option value="name">名稱</option><option value="x" hidden>依欄位</option></select>' +
        '<button type="button" data-t="more" aria-expanded="false">篩選</button>' +
      '</div>' +
      '<div class="ffilters tfilters">' +
        '<input type="search" data-t="q" placeholder="搜尋名稱或代號" aria-label="搜尋">' +
        '<div class="tmore"><div class="seg" role="group" aria-label="漲跌" data-t="dir"><button type="button" data-v="all" class="on">全部</button><button type="button" data-v="up">上漲</button><button type="button" data-v="down">下跌</button></div>' +
        '<label class="tnumlb">日漲跌 ≥ <input type="number" class="tnum" data-t="move" min="0" step="any" inputmode="decimal" placeholder="0"> <span class="mut">%</span></label>' +
        '<label class="tnumlb">距高點跌 ≥ <input type="number" class="tnum" data-t="dd" min="0" step="any" inputmode="decimal" placeholder="0"> <span class="mut">%</span></label>' +
        '<button type="button" data-t="clear">清除條件</button><button type="button" data-t="csv">下載 CSV</button></div>' +
      '</div>' +
      '<div class="tchips" data-t="chips" role="group" aria-label="分類"></div>' +
      '<p class="hint" data-t="count"></p>' +
      '<div class="tablewrap"><table class="mtable otable" data-t="table" data-perf="chg"></table></div>' +
      '<p class="note"><span class="only-d">點欄位標題排序（再點一次反向）；</span><span class="only-m">手機版：上方切換「績效」期間（日、週、月、半年、一年、三年、離高點），底色越深漲跌越大；</span>漲跌：利率類以 pp 計、其他以 %。半年、一年、三年是和當時同一天的收盤價比，三年是累計、不是年化；ETF 與股票不含配息。「—」表示歷史還不夠長。「日漲跌」用絕對值，漲跌都算。點名稱看新聞，點分類到該頁。</p>';
    const q = (k) => S.box.querySelector('[data-t="' + k + '"]');
    q("q").addEventListener("input", (e) => { S.q = e.target.value.trim().toLowerCase(); body(); });
    q("move").addEventListener("input", (e) => { const v = parseFloat(e.target.value); S.move = isNaN(v) ? null : Math.abs(v); body(); });
    q("dd").addEventListener("input", (e) => { const v = parseFloat(e.target.value); S.dd = isNaN(v) ? null : Math.abs(v); body(); });
    q("dir").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]");
      if (!b) return;
      S.dir = b.dataset.v;
      q("dir").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      body();
    });
    q("chips").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-g]");
      if (!b) return;
      if (b.dataset.g === "*") S.sel.clear();
      else if (S.sel.has(b.dataset.g)) S.sel.delete(b.dataset.g); else S.sel.add(b.dataset.g);
      chips(); body();
    });
    q("clear").addEventListener("click", () => {
      S.q = ""; S.dir = "all"; S.move = null; S.dd = null; S.sel.clear(); S.sort = { key: null, asc: false };
      q("q").value = ""; q("move").value = ""; q("dd").value = "";
      q("dir").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.v === "all"));
      chips(); body();
    });
    q("csv").addEventListener("click", csv);
    q("perf").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-p]");
      if (!b) return;
      const was = S.sort.key === S.perf ? S.sort.asc : null;
      S.perf = b.dataset.p;
      if (was !== null) S.sort = { key: S.perf, asc: was };  // 原本就依績效排序的，換期間後跟著換
      body();
    });
    q("msort").addEventListener("change", (e) => {
      const v = e.target.value;
      S.sort = v === "def" ? { key: null, asc: false } : v === "name" ? { key: "name", asc: true } : { key: S.perf, asc: v === "perf-asc" };
      body();
    });
    q("more").addEventListener("click", () => { S.more = !S.more; q("more").setAttribute("aria-expanded", S.more); S.box.classList.toggle("tshow", S.more); });
    q("table").addEventListener("click", (e) => {
      const b = e.target.closest("th button[data-k]");
      if (!b) return;
      const k = b.dataset.k;
      S.sort = { key: k, asc: S.sort.key === k ? !S.sort.asc : (k === "name" || k === "grp") };
      body();
    });
    S.built = true;
  }

  function chips() {
    const el = S.box.querySelector('[data-t="chips"]');
    el.innerHTML = '<button type="button" data-g="*"' + (S.sel.size === 0 ? ' class="on"' : "") + ">全部分類</button>" +
      S.groups.map((g) => '<button type="button" data-g="' + esc(g.id) + '"' + (S.sel.has(g.id) ? ' class="on"' : "") + ' title="' + esc(g.name) + '">' + esc(brief(g.name)) + "</button>").join("");
  }

  function visible() {
    let rows = S.rows.filter((r) => {
      const t = r.t;
      if (S.sel.size && !S.sel.has(r.gid)) return false;
      if (S.q && (t.name + " " + t.id + " " + (t.short || "")).toLowerCase().indexOf(S.q) < 0) return false;
      if (S.dir === "up" && !(t.chg > 0)) return false;
      if (S.dir === "down" && !(t.chg < 0)) return false;
      if (S.move != null && !(t.chg != null && Math.abs(t.chg) >= S.move)) return false;
      if (S.dd != null && !(t.from_high != null && t.from_high <= -S.dd)) return false;
      return true;
    });
    const k = S.sort.key;
    if (k) {
      const sg = S.sort.asc ? 1 : -1;
      const val = (r) => k === "grp" ? r.gi : k === "name" ? r.t.name : k === "date" ? (r.t.date || "") : r.t[k];
      rows = rows.slice().sort((a, b) => {
        const x = val(a), y = val(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;            // 沒有值的永遠排最後
        if (y == null) return -1;
        const c = typeof x === "string" ? x.localeCompare(y, "zh-Hant") : x - y;
        return c ? sg * c : (a.gi - b.gi) || (a.ti - b.ti);
      });
    }
    return rows;
  }

  function heat(t, k, v) {  // 手機版績效底色：只看大小（0 = 不上色，1～3 = 淺到深）；距高點只有下跌才上色
    if (v == null) return 0;
    if (k === "from_high" && v >= 0) return 0;
    const th = (t.kind === "rate" && k !== "from_high" ? HEAT_RATE : HEAT)[k], a = Math.abs(v);
    return a >= th[2] ? 3 : a >= th[1] ? 2 : a >= th[0] ? 1 : 0;
  }
  const hc = (t, k, v) => " c-" + k + " hv" + heat(t, k, v) + (v == null ? "" : v > 0 ? " hup" : v < 0 ? " hdn" : "");
  const pf = (t, k, v) => t.kind !== "rate" && /^(m6|y1|y3)$/.test(k) ? F.sign(v, 1, "%") : F.chg(t, v);  // 長期間只留一位小數
  const cell = (t, k) => { const v = t[k]; return v == null ? '<td class="r' + hc(t, k, v) + '">—</td>' : '<td class="r ' + F.dir(v) + hc(t, k, v) + '">' + pf(t, k, v) + "</td>"; };

  function body() {
    const rows = visible();
    const th = COLS.map((c) => '<th class="' + (c[2] ? "r " : "") + (S.sort.key === c[0] ? "sorted" : "") + '"><button type="button" data-k="' + c[0] + '">' + c[1] +
      (S.sort.key === c[0] ? (S.sort.asc ? " ▲" : " ▼") : "") + "</button></th>").join("") + '<th class="r c-spk">走勢</th>';
    let lastG = null;
    const trs = rows.map((r) => {
      const t = r.t, link = ECO.quotes.place(t.id);
      const gh = !S.sort.key && r.gid !== lastG ? '<tr class="tgrp"><td colspan="' + (COLS.length + 1) + '">' + esc(brief(r.gname)) + "</td></tr>" : "";  // 手機版：未排序時依分類加標題列
      lastG = r.gid;
      const fh = t.from_high == null ? '<td class="r c-from_high hv0">—</td>' : '<td class="r ' + F.dir(t.from_high) + hc(t, "from_high", t.from_high) + '">' + F.sign(t.from_high, 1, "%") + (t.from_high <= -20 ? ' <span class="pill bad" title="自近一年高點下跌 20% 以上，一般稱為熊市">熊市</span>' : t.from_high <= -10 ? ' <span class="pill warn" title="自近一年高點下跌 10% 以上，一般稱為修正">修正</span>' : "") + "</td>";
      return gh + "<tr" + (t.stale ? ' class="stale"' : "") + '><td class="mut c-grp">' + (link ? '<a class="ext" href="' + esc(link) + '" title="' + esc(r.gname) + '">' + esc(brief(r.gname)) + "</a>" : esc(brief(r.gname))) + '</td>' +
        '<td class="nm c-nm"><button type="button" class="linkish" data-news="' + esc(t.id) + '" data-title="' + esc(t.name) + '" data-yq="' + esc(t.yq || "") + '" title="看新聞">' + esc(t.name) + "</button>" + (t.stale ? ' <span class="badge warn">舊資料</span>' : "") + (S.sort.key ? '<span class="tsub">' + esc(brief(r.gname)) + "</span>" : "") + "</td>" +
        '<td class="r c-val">' + F.num(t.value, t.dec) + (t.kind === "rate" ? "%" : "") + "</td>" + cell(t, "chg") + cell(t, "w1") + cell(t, "m1") + cell(t, "m6") + cell(t, "y1") + cell(t, "y3") + fh +
        '<td class="r mut c-date">' + (t.date ? F.md(t.date) : "—") + '</td><td class="r c-spk">' + F.spark(t.spark, 64, 22) + "</td></tr>";
    }).join("");
    S.box.querySelector('[data-t="table"]').innerHTML = "<thead><tr>" + th + "</tr></thead><tbody>" + (trs || '<tr><td colspan="' + (COLS.length + 1) + '" class="mut">沒有符合條件的項目。</td></tr>') + "</tbody>";
    const tb = S.box.querySelector('[data-t="table"]');
    tb.dataset.perf = S.perf;
    S.box.querySelectorAll('[data-t="perf"] button').forEach((x) => x.classList.toggle("on", x.dataset.p === S.perf));
    S.box.querySelector('[data-t="msort"]').value = !S.sort.key ? "def" : S.sort.key === "name" && S.sort.asc ? "name" : S.sort.key === S.perf ? (S.sort.asc ? "perf-asc" : "perf-desc") : "x";
    S.box.querySelector('[data-t="count"]').textContent = "顯示 " + rows.length + " / 共 " + S.rows.length + " 項";
  }

  function csv() {
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const n = (v, d) => v == null ? "" : (+v).toFixed(d);
    const lines = [["分類", "名稱", "代號", "最新", "日", "週", "月", "半年", "一年", "三年", "距近一年高點", "資料日"].map(q).join(",")];
    visible().forEach((r) => { const t = r.t; lines.push([r.gname, t.name, t.id, n(t.value, t.dec == null ? 2 : t.dec), n(t.chg, 2), n(t.w1, 2), n(t.m1, 2), n(t.m6, 2), n(t.y1, 2), n(t.y3, 2), n(t.from_high, 1), t.date || ""].map(q).join(",")); });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "eco-overview.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  ECO.table = {
    render: function (ov) {
      S.box = document.getElementById("ov-table");
      if (!S.box || !ov) return;
      S.rows = flatten(ov);
      const ids = ov.groups.map((g) => g.id).join();
      const changed = ids !== S.groups.map((g) => g.id).join();
      S.groups = ov.groups.map((g) => ({ id: g.id, name: g.name }));
      S.sel.forEach((id) => { if (!S.groups.some((g) => g.id === id)) S.sel.delete(id); });
      if (!S.built) build();
      if (changed || !S.box.querySelector('[data-t="chips"]').children.length) chips();
      body();
    }
  };
})();
