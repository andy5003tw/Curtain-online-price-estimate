# 2026-11-27 產品摘要修復與發布紀錄

## Search Console 問題

- 報表顯示 1 個受影響項目，為 [P010 調光簾](https://online.hong-sen.com/products/zebra-blinds/)。Google 上次檢索日期為 2026-11-26，當時的 `Product` 缺少 `offers`、`review` 或 `aggregateRating`。
- 目前的款式頁提供預算試算與個案報價，正式價格依尺寸、選樣及丈量條件確認。12 個款式改用 `Service`，P012 沿用原有 `Service`。13 頁的服務實體均連結共用公司實體。
- P001–P013 的舊網址及 `index.html` 以單跳 301 導向對應正式頁。SEO 檢查加入服務實體關聯與舊網址導向規則的驗證。

## 發布與驗收

- 2026-11-27 台北時間 18:07 完成正式 FTP 增量發布，共上傳 95 檔、0 失敗。94 檔以公開 HTTP 回讀 SHA-256，Apache 設定以 FTP 回讀 SHA-256，全部相符。
- 同日 18:29 再與正式主機同步。95 檔的 SHA-256 全數相符，略過 95 檔、補傳 0 檔、失敗 0 檔。公開回讀 94 檔、13 個訂製頁及 52 個舊址導向再次通過。
- 建置 81 頁、SEO check、preflight 與關鍵字 Owner 14/14 通過。正式 63 個 sitemap 網址均回傳 HTTP 200 且 canonical 指向自身。13 款的服務標記、可見 HTML 與 FAQ 比對及 52 個舊網址測試通過。
- GSC 在 11/27 顯示「驗證已開始」。P010 正式頁回讀為 HTTP 200、`Service` 與正確 canonical，舊版 `index.html` 直接 301。Google 複驗進行中。
