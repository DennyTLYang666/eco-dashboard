/* 銀行牌告匯率（玉山）：換外幣＝向銀行買外幣＝看「賣出價」（現鈔／即期／網銀優惠）。外匯 › 新台幣・換匯。資料缺就不顯示。 */
(function () {
  const F = ECO.fmt, esc = F.esc;
  let root = null;
  const nf = (x, d) => (x == null ? "—" : Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const gap = (g) => (g == null ? "" : '<span class="bgap">貴 ' + (g > 0 ? "+" : g < 0 ? "−" : "") + Math.abs(g).toFixed(2) + "%</span>");

  function cell(side, d, g, best) {
    if (!side) return '<div class="bc mut">—</div>';
    return '<div class="bc' + (best ? " best" : "") + '"><b>' + nf(side.sell, d) + '</b><span class="bbuy">買 ' + nf(side.buy, d) + "</span>" + gap(g) + "</div>";
  }

  ECO.bankfx = {
    render: function (doc) {
      root = document.getElementById("bankfx-wrap");
      if (!root) return;
      if (!doc || !doc.items || !doc.items.length) { root.hidden = true; root.innerHTML = ""; return; }
      const stamp = doc.quoted_at || doc.updated, old = Date.now() - new Date(stamp).getTime() > 3 * 86400 * 1000;
      const hasOnline = doc.items.some((i) => i.online);
      root.innerHTML = '<section class="block bankfx' + (hasOnline ? " b3" : "") + '"><h2>換外幣要付多少 <span class="mut cnote">玉山牌告・每 1 單位外幣兌台幣</span></h2>' +
        '<div class="bgrid bhead"><div>幣別</div><div class="r">現鈔<br><small>現金賣出</small></div><div class="r">匯款・帳戶<br><small>即期賣出</small></div>' +
        (hasOnline ? '<div class="r">網銀／App<br><small>優惠賣出</small></div>' : "") + "</div>" +
        doc.items.map((i) => {
          const sells = [i.cash, i.spot, i.online].filter(Boolean).map((x) => x.sell), low = Math.min.apply(null, sells);
          return '<div class="bgrid"><div class="bn"><b>' + esc(i.name) + '</b><span class="mut">' + esc(i.code) + "</span></div>" +
            cell(i.cash, i.dec, i.cash_gap, false) + cell(i.spot, i.dec, i.spot_gap, false) + (hasOnline ? cell(i.online, i.dec, i.online_gap, i.online && i.online.sell === low) : "") + "</div>";
        }).join("") +
        '<p class="note">你拿台幣換外幣，銀行是賣方，所以看<b>賣出價</b>（小字「買」是你把外幣賣回銀行的價格）。現鈔要臨櫃或外幣 ATM 領實體外幣；匯款或換到外幣帳戶看即期；用網銀／App 換匯有玉山的優惠加減碼，通常最便宜（粗體綠框），部分時段或幣別沒有。' +
        '「貴」＝賣出價比國際市場中間價（Yahoo）貴多少，也就是換匯的隱含成本。牌告僅供參考，實際以交易當下為準。' + (doc.quoted_at ? "玉山更新 " : "更新 ") +
        esc(F.tpe(new Date(stamp), { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })) + (old ? ' <span class="badge warn">舊資料</span>' : "") + "</p></section>";
      root.hidden = false;
    }
  };
})();
