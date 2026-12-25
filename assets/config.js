/* 資料來源設定：網頁只負責顯示，資料由 eco-data（DennyTLYang666/economic）的 GitHub Actions 更新並發布。
   dataBase：資料站網址，以 / 結尾。
   dataPath：資料在資料站的哪個資料夾。Cloudflare 站的根目錄就是資料（/weather.json），所以是空字串；
             GitHub Pages 或本機 eco-data 資料夾要用 "data/site/"。
   臨時改用別處：在網址後面加 ?data=<網址>（一律當成下面有 data/site/ 的資料夾），例如本機 ?data=../eco-data/ 。 */
window.ECO_CONFIG = {
  dataBase: "https://eco-data.yangswealth.workers.dev/",
  dataPath: ""
};
