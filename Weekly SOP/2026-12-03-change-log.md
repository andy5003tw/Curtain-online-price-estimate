# 2026-12-03 正式發布與驗收

## 第 03 項｜壓縮與快取

- 台北 **00:37:47** 單獨上傳 `.htaccess`，1 檔上傳，0 失敗。原檔已備份，發布後 FTP 下載的 SHA-256 與候選一致。
- 正式站 gzip 的首頁 HTML 由 **171,474 B 降為 29,053 B**，P001 由 **197,975 B 降為 32,086 B**。解壓後內容與 identity 回應一致。驗收涵蓋 `Vary`、條件請求 304、HTML／RSC／robots／sitemap 的 revalidation、雜湊 JS／CSS 的長期快取、圖片一日快取及 PHP `no-store`。
- **52/52** 舊產品網址單跳 301 通過，HTTP／www／試算尾斜線及預期 404 抽查通過。若需回滾，從本機正式原檔備份按單檔清單回復，再重跑公開檢查。 [FTP 發布](execution/2026-12-03-release/compression-deploy.json) · [FTP 回讀](execution/2026-12-03-release/compression-readback.json) · [公開驗收](execution/2026-12-03-release/compression-public-verification.json)

## 第 09 項｜手機聯絡列

- 台北 **00:42:13** 完成試算、三重、新莊頁發布，依序上傳 5 個靜態資產、19 個 RSC、3 個 HTML，合計 27 檔、0 失敗。已備份覆蓋前的 22 個 RSC／HTML；若需回滾，先回復對應 RSC 及 HTML，再驗證公開 SHA。新雜湊資產可保留讓既有快取頁取用。 [發布清單](history/curtain-online/manual-deployments/2026-12-03-mobile-contact.json) · [備份摘要](execution/2026-12-03-release/mobile-backup.json)
- 公開 **27/27** 檔回讀 SHA-256 相符，**63/63** sitemap 頁面均符合預期版本。三頁新增手機聯絡導覽，主內容、canonical、SEO 標籤與 JSON-LD 比對相符。build、SEO check、preflight、Owner 檢查與隔離 FTP 檢查均通過。 [公開驗收](execution/2026-12-03-release/mobile-public-verification.json) · [逐頁分類](history/curtain-online/manual-deployments/2026-12-03-mobile-contact.page-classification.json)
- 手機寬度 360／390／412 px、24 px 安全區、表單聚焦與單次電話／LINE 事件在隔離 Chromium 驗收通過。三重與新莊的估價按鈕帶入各自地區。正式站混合導覽驗收 9 次到頁，未出現頁面錯誤或缺少靜態資產。實機 Safari 與上線後兩週 GA4 事件列入追蹤。 [候選版驗收](execution/2026-12-03-release/phase2-mobile-validation.json) · [正式瀏覽器驗收](execution/2026-12-03-release/mobile-public-browser.json)

發布來源為原本的 `bc21ba1` 與兩個精準提交 `471b6cf`、`14b3c97`。發布檔與原檔備份存於本機 Weekly SOP。已用原有 final 快照重建報告並驗證來源。新佇列 `seo-geo-c98cd53b81516318` 為 `current`、`observation_only`、0 Round。
