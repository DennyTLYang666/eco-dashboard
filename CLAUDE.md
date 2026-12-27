# eco-dashboard（市場觀察）

純靜態網頁，只負責顯示；資料由 `eco-data`（repo `economic`）產生。頁面與規則說明見 `README.md`。

- 部署：推上 `main` → `.github/workflows/deploy-eco-dashboard.yml` → Cloudflare Worker `eco-dashboard`。需要 repo secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
- 資料網址只寫在 `assets/config.js`；要新增標的、事件、分類，去 `economic` 改。
- 不放客戶資料、不放 token。
- 原始檔另有一份在 `twlife/code/util/eco-dashboard`，改了兩邊都要同步。
- 測試：`node --test tests/ta.test.mjs tests/quotes.test.mjs tests/brokers.test.mjs tests/impact.test.mjs`
