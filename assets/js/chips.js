/* 法人買賣超、台指期夜盤、區間預估與成績單（股市 › 法人與夜盤）。資料缺就不顯示。
   顏色沿用台股慣例：紅＝買超／上漲，綠＝賣超／下跌。 */
(function () {
  const F = ECO.fmt, esc = F.esc;
  const nf = (x, d) => (x == null ? "—" : Number(x).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
  const sg = (x, d) => (x == null ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x), d));
  const cls = (x) => (x > 0 ? "up" : x < 0 ? "down" : "flat");
  const mdate = (iso) => (iso ? Number(iso.slice(5, 7)) + "/" + Number(iso.slice(8, 10)) : "");
  const STATUS = { in: ["ok", "在區間內"], below: ["bad", "跌破下緣"], above: ["bad", "突破上緣"], both: ["bad", "上下都突破"] };
  let root = null;

  function bars(series) {
    const vals = series.map((s) => s.foreign), mx = Math.max.apply(null, vals.map(Math.abs).concat([1]));
    const w = 6, gap = 2, h = 56, mid = h / 2, W = series.length * (w + gap);
    const rects = series.map((s, i) => {
      const bh = Math.max(1, Math.abs(s.foreign) / mx * (mid - 2));
      const y = s.foreign >= 0 ? mid - bh : mid;
      return '<rect x="' + (i * (w + gap)) + '" y="' + y.toFixed(1) + '" width="' + w + '" height="' + bh.toFixed(1) + '" rx="1" fill="var(--' + (s.foreign >= 0 ? "up" : "down") + ')">' +
        "<title>" + mdate(s.date) + " 外資 " + sg(s.foreign, 1) + " 億" + (s.twii_pct != null ? "；加權 " + sg(s.twii_pct, 2) + "%" : "") + "</title></rect>";
    }).join("");
    return '<svg class="cbars" viewBox="0 0 ' + W + " " + h + '" preserveAspectRatio="none" role="img" aria-label="近 30 日外資買賣超"><line x1="0" x2="' + W + '" y1="' + mid + '" y2="' + mid + '" stroke="var(--line)"/>' + rects + "</svg>";
  }

  function inst(i) {
    if (!i) return '<div class="mut">三大法人資料尚未取得</div>';
    const L = i.latest, st = i.streak;
    let h = '<div class="crow big"><span class="ck">外資（' + mdate(L.date) + '）</span><b class="' + cls(L.foreign) + '">' + sg(L.foreign, 1) + " 億</b></div>" +
      '<div class="crow"><span class="ck">投信</span><span class="' + cls(L.trust) + '">' + sg(L.trust, 1) + '</span><span class="ck">自營商</span><span class="' + cls(L.dealer) + '">' + sg(L.dealer, 1) +
      '</span><span class="ck">合計</span><span class="' + cls(L.total) + '">' + sg(L.total, 1) + "</span></div>";
    if (st) h += '<div class="csub">外資連 <b>' + Math.abs(st) + "</b> 天" + (st > 0 ? "買超" : "賣超") + "</div>";
    h += '<div class="csums">' + ["d5", "d10", "d20"].map((k) => '<span>近 ' + k.slice(1) + " 日 <b class=\"" + cls(i.sum[k].foreign) + '">' + sg(i.sum[k].foreign, 0) + "</b></span>").join("");
    if (i.since) h += "<span>" + esc(i.since.label) + "（" + i.since.days + " 日）<b class=\"" + cls(i.since.foreign) + '">' + sg(i.since.foreign, 0) + "</b></span>";
    h += "</div>";
    if (i.avg) {
      const a = i.avg;
      const slow = a.last5 < 0 && a.prev5 < 0 ? (Math.abs(a.last5) < Math.abs(a.prev5) ? "賣超在放慢" : "賣超在加快") : "";
      h += '<div class="csub">每日平均：前 5 日 ' + sg(a.prev5, 0) + " → 近 5 日 " + sg(a.last5, 0) + " 億" + (slow ? "（" + slow + "）" : "") + "</div>";
    }
    return h + bars(i.series) + '<div class="cnote">集中市場、單位億元（正＝買超）。證交所公布後（約下午 3:30 起）更新；游標停在柱上看當日數字與加權漲跌。</div>';
  }

  function night(n) {
    if (!n) return '<div class="mut">夜盤資料尚未取得</div>';
    let h = '<div class="crow big"><span class="ck">台指期近月 ' + esc((n.month || "").replace(/^(\d{4})(\d{2})$/, "$1/$2")) + '</span><b>' + nf(n.last, 0) + "</b></div>";
    if (n.change != null) h += '<div class="crow"><span class="ck">漲跌</span><span class="' + cls(n.change) + '">' + sg(n.change, 0) + (n.pct != null ? "（" + sg(n.pct, 2) + "%）" : "") + "</span></div>";
    if (n.vs_close_pct != null) h += '<div class="crow"><span class="ck">相對加權收盤 ' + nf(n.ref_close, 0) + "（" + mdate(n.ref_date) + "）</span><b class=\"" + cls(n.vs_close_pct) + '">' + sg(n.vs_close_pct, 2) + "%</b></div>";
    if (n.high != null && n.low != null) h += '<div class="csub">夜盤高低 ' + nf(n.low, 0) + "～" + nf(n.high, 0) + (n.volume ? "；成交 " + nf(n.volume, 0) + " 口" : "") + "</div>";
    return h + '<div class="cnote">夜盤是 15:00～隔日 05:00 的期貨盤後交易，成交歸屬 ' + mdate(n.date) + ' 交易日；期貨與現貨有基差，只當開盤方向參考，不是預測；結算日當天到期契約沒有夜盤。</div>';
  }

  function range(a, d) { return a ? nf(a[0], d) + "～" + nf(a[1], d) : "—"; }

  function outlookHtml(o) {
    if (!o) return "";
    let h = '<section class="block cblock" id="outlook-block"><h2>區間預估與成績單 <span class="cnote">經理報告摘要，非本系統預測</span></h2>';
    const c = o.current;
    if (c) {
      h += '<div class="csub">' + esc(c.source || "") + "；期間 " + mdate(c.period[0]) + "～" + mdate(c.period[1]) + (c.ended ? "（已結束）" : c.started ? "（進行中）" : "（尚未開始）") + "</div>";
      h += '<div class="ogrid">' + c.items.map((it) => {
        const p = it.progress || {}, s = STATUS[p.status];
        return '<div class="ocard"><div class="otitle">' + esc(it.name || it.id) + "</div>" +
          '<div class="crow"><span class="ck">最可能</span><b>' + range(it.likely, it.dec) + '</b></div>' +
          '<div class="crow"><span class="ck">8 成機率</span><span>' + range(it.p80, it.dec) + "</span>" + (it.median_close != null ? '<span class="ck">收盤中位數</span><span>' + nf(it.median_close, it.dec) + "</span>" : "") + "</div>" +
          (p.actual ? '<div class="crow"><span class="ck">目前實際</span><span>最低 ' + nf(p.actual.low, it.dec) + "、最高 " + nf(p.actual.high, it.dec) + "</span>" + (s ? '<span class="pill ' + s[0] + '">' + s[1] + "</span>" : "") + "</div>" : '<div class="cnote">' + esc(p.text || "") + "</div>") +
          (it.probs && it.probs.length ? '<ul class="oprobs">' + it.probs.map((q) => "<li>" + esc(q.text) + "：約 " + q.p + "%</li>").join("") + "</ul>" : "") + "</div>";
      }).join("") + "</div>";
      if (c.note) h += '<div class="csub">' + esc(c.note) + "</div>";
    }
    if (o.scorecard && o.scorecard.length) {
      h += '<h3 class="oh3">成績單：上次預估 vs 實際</h3>';
      h += o.scorecard.map((sc) => '<div class="osc"><div class="csub"><b>' + mdate(sc.issued) + " 版</b>（期間 " + mdate(sc.period[0]) + "～" + mdate(sc.period[1]) + (sc.partial_to ? "，只比到 " + mdate(sc.partial_to) : "") + ")</div>" +
        '<table class="otbl"><thead><tr><th>標的</th><th>預估 8 成區間</th><th>實際（最低～最高）</th><th>結果</th></tr></thead><tbody>' +
        sc.items.map((it) => {
          const s = STATUS[it.status];
          return "<tr><td>" + esc(it.name) + "</td><td>" + range(it.p80, it.dec) + "</td><td>" + (it.actual ? nf(it.actual.low, it.dec) + "～" + nf(it.actual.high, it.dec) : "—") + "</td><td>" + (s ? '<span class="pill ' + s[0] + '">' + s[1] + "</span> " : "") + esc(it.text || "") + "</td></tr>";
        }).join("") + "</tbody></table>" + (sc.lesson ? '<div class="cnote">估錯原因與修正：' + esc(sc.lesson) + "</div>" : "") + "</div>").join("");
    }
    return h + '<div class="cnote">' + esc(o.note || "") + "</div></section>";
  }

  ECO.chips = {
    render: function (chips, outlook) {
      root = document.getElementById("chips-wrap");
      if (!root) return;
      let h = "";
      if (chips && (chips.inst || chips.night)) {
        h += '<div class="two cblock"><section class="block"><h2>法人買賣超 <span class="cnote">外資、投信、自營商</span></h2>' + inst(chips.inst) + "</section>" +
          '<section class="block"><h2>台指期夜盤 <span class="cnote">盤後交易</span></h2>' + night(chips.night) + "</section></div>";
      }
      h += outlookHtml(outlook);
      root.innerHTML = h || '<p class="mut">法人與夜盤資料尚未取得。</p>';
    },
  };
})();
