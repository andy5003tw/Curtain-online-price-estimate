# 2026-12-01 搜尋索引與產品規格修正

## 正式網站

- **11:47** 校正 sitemap 更新日期。價格指南與材料指南的可見更新日、`Article.dateModified` 及 sitemap `lastmod` 使用同一來源，保留文章原發布日。此次發布 18 檔。
- **12:27** 修正產品延伸閱讀的 React key，避免 Next.js 把形似網址的鍵值輸出到 HTML／RSC。既有錯誤尾綴維持 HTTP 404，對應正式網址可讀；52 種舊產品網址仍單跳 301。此次發布 159 檔，並加入 SEO 匯出防回歸檢查。
- **14:27–14:29** 修正風琴簾及捲簾的產品說明、比較表、FAQ 與圖片替代文字。風琴簾的隔音和省電幅度須有指定型號的同條件測試，捲簾的潮濕環境與漏光說明依布料、五金及安裝條件判定。調光簾的相關 FAQ、材質和防霉指南，以及引用這兩款的共用卡片同步更新。此次發布 235 檔。
- **14:42** 按三次發布清單的最後版本重新回讀正式站。**368/368 個不重複檔案**均回 HTTP 200，長度與 SHA-256 相符。P005、P009、P010 的正式頁 canonical、`Service` 及舊址單跳 301 通過。發布時區為台北。

## Search Console 與 SOP

- [P005 捲簾](https://online.hong-sen.com/products/roller-blinds/)的索引要求已獲受理，Google 於 **14:30:39** 重抓。網址審查為已建立索引，Google 與站方 canonical 一致，強化項目只列導覽標記。11/29 更新的產品摘要報表仍列 11/27 舊檢索的 1 筆待處理，失敗 0 筆。
- P005、P009 新版的 Schema.org 驗證各為 0 錯誤、0 警告。sitemap 維持 63 個正式網址。
- SOP 啟動器在佇列來源失效時顯示重建入口，保留 Copy／Advance 防護，並避免重複列出驗證錯誤。佇列重建後來源檢查通過，為 `observation_only`、0 Round。
- 12/02 和 12/16 的三題 GEO 觀測使用既有題組與獨立輸出目錄。排程執行器依實際台北日期與題組雜湊查核，原回答及 AI 輔助審查各自保存。排程、觀測題組及營運證據留存本機。

## 版本與驗收

本機 81 頁建置、SEO check、preflight、Owner 14/14、SOP 控制項回歸以及 AI 觀測腳本測試均通過。GitHub 工作分支為 `codex/seo-geo-v3-optimization`。[既有整合 PR](https://github.com/andy5003tw/Curtain-online-price-estimate/pull/1)
