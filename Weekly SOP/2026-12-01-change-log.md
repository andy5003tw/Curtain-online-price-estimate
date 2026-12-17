# 2026-12-01 搜尋索引與產品規格修正

## 正式網站

- **11:47** 校正 sitemap 更新日期。價格指南與材料指南的可見更新日、`Article.dateModified` 及 sitemap `lastmod` 使用同一來源，保留文章原發布日。此次發布 18 檔。
- **12:27** 修正產品延伸閱讀的 React key，避免 Next.js 把形似網址的鍵值輸出到 HTML／RSC。既有錯誤尾綴維持 HTTP 404，對應正式網址可讀；52 種舊產品網址仍單跳 301。此次發布 159 檔，並加入 SEO 匯出防回歸檢查。
- **14:27–14:29** 修正風琴簾及捲簾的產品說明、比較表、FAQ 與圖片替代文字。風琴簾的隔音和省電幅度須有指定型號的同條件測試，捲簾的潮濕環境與漏光說明依布料、五金及安裝條件判定。調光簾的相關 FAQ、材質和防霉指南，以及引用這兩款的共用卡片同步更新。此次發布 235 檔。
- **14:42、15:42** 按三次發布清單的最後版本重新回讀正式站。兩次核對的 **368/368 個不重複檔案**均回 HTTP 200，長度與 SHA-256 相符。第二次複核 P005、P008、P009、P010 的正式頁 canonical、`Service` 及舊址單跳 301。發布時區為台北。

- **16:52** 完成 Bing 摘要修正發布，羅馬簾、直立簾及 18 個地區頁採用更具體的搜尋摘要。153 檔公開回讀的 HTTP、長度與 SHA-256 均相符。抽驗範圍為 CSV 所列 48 個網址，含 2 個單跳 301；更新的 20 頁 JSON-LD 均與發布前相同，sitemap 63 個網址。
- **17:14** 依本輪五份發布清單再驗正式主機。153 檔 HTTP 200、長度與 SHA-256 全數相符，補傳 0 檔。20 個更新頁的摘要、自指 canonical、JSON-LD 與試算入口通過，sitemap 仍為 63 個正式網址，52 個既有產品舊址單跳 301。

## Search Console 與 SOP

- [P005 捲簾](https://online.hong-sen.com/products/roller-blinds/)的索引要求已獲受理，Google 於 **14:30:39** 重抓。網址審查為已建立索引，Google 與站方 canonical 一致，強化項目只列導覽標記。11/29 更新的產品摘要報表仍列 11/27 舊檢索的 1 筆待處理，失敗 0 筆。
- Google 於台北 **14:46:58** 成功讀取更新後的 sitemap，辨識 63 個正式網址、0 錯誤、0 警告。已補查 Bing 的 sitemap、P005 索引與搜尋成效基準。
- [P008 竹簾](https://online.hong-sen.com/products/bamboo-blinds/)於台北 **14:50:45** 重新檢索。網址已收錄，canonical 一致，導覽標記通過。該頁採 `Service` 描述選樣、丈量與報價，頁上金額為估價參考。Google 強化項目列導覽標記符合此頁現行標記。 [P008 結構化資料驗證](https://validator.schema.org/#url=https%3A%2F%2Fonline.hong-sen.com%2Fproducts%2Fbamboo-blinds%2F) · [Google 商品摘要規則](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)
- P005、P008、P009 正式頁的 Schema.org 驗證各為 0 錯誤、0 警告。13 款正式商品頁的 59 題 FAQ 均與可見內容相符。
- SOP 啟動器在佇列來源失效時顯示重建入口，保留 Copy／Advance 防護，並避免重複列出驗證錯誤。佇列重建後來源檢查通過，為 `observation_only`、0 Round。
- 12/02 和 12/16 的三題 GEO 觀測使用既有題組與獨立輸出目錄。排程執行器依實際台北日期與題組雜湊查核，原回答及 AI 輔助審查各自保存。排程、觀測題組及營運證據留存本機。
- **16:54** 沿用公開 IndexNow 金鑰，提交 27 個已公開驗收的正式網址，涵蓋本次 20 個摘要更新和較早發布的 7 個內容頁。端點回 HTTP 202，等待金鑰驗證及 Bing 後台更新。發布後的試算、提交與收據流程已記入 SOP。
- **17:04–17:08** Bing 即時檢查確認羅馬簾與新莊頁可編入索引，兩頁均無 SEO/GEO 問題。網站掃描剩餘配額 0 頁，Recommendations 等待索引更新。公開查證宏森品牌網站 7 個型錄連結和相應目的頁；Bing 反向連結網域報表仍無資料。

## 版本與驗收

本機 81 頁建置、SEO check、preflight、Owner 14/14、SOP 控制項回歸以及 AI 觀測腳本測試均通過。GitHub 工作分支為 `codex/seo-geo-v3-optimization`。[既有整合 PR](https://github.com/andy5003tw/Curtain-online-price-estimate/pull/1)

## 補充計畫執行紀錄

- **T1、T2**。GSC Web final 7 天 **11/23–11/29**、28 天 **11/02–11/29**，已匯入並與 Excel 對帳。產品摘要基準保存 29 天逐日資料；截至 11/29，11/27 改版後的 8 天窗有 **2/8** 天，14 天窗有 **2/14** 天。
- **T3、T4**。台北 **20:25:29** 的估價頁 `page_view` 回 HTTP 204 且在 GA4 DebugView 出現。T3 的三個自訂事件於 **22:49:55** 獨立發布，正式收件詳見下節。T4 的 44 頁標題已在本機移除重複品牌尾綴，發布依各頁觀察窗與佇列判定。
- **T5、T6、T7**。16:52 的摘要發布已逐頁登記，20 頁分類為 `main_content_unchanged`。羅馬簾、直立簾仍冷卻至 **12/04**。部落格標籤網址及估價頁轉址複查通過。新增六個已核對的搜尋詞變體，Owner **14/14、93 詞**通過。最新本機佇列 `seo-geo-3fd6d682f63ac6e0` 驗證為 `current`、`observation_only`、0 Round。
- **T8、T9**。六頁草案完成，依 final 與冷卻結果進入後續審查。手機效能候選已在隔離工作樹完成 12 次 Lighthouse 量測；P001 LCP 中位數 **8.11 → 6.39 秒**，為本機結果，候選待固定窗判讀。

## T3 GA4 正式發布

- 以 `8927cc3` 與四個 T3 來源檔獨立匯出。浮動 LINE 選單會停止點擊冒泡，因此在捕獲階段記錄點擊。隔離瀏覽器驗收浮動 LINE、電話及成功試算各觸發一次。Build、SEO check、preflight、Owner 14/14 均通過。
- 依 dry-run 名單備份 **514 檔**，再上傳 5 個 JS、448 個 RSC、66 個 HTML。台北 **22:49:55** 完成，**519 檔上傳、0 失敗**。回讀 **519/519** HTTP 200 且 SHA-256 相符，63 個正式頁的標題、摘要、canonical、正文、JSON-LD 比對通過。sitemap 63 個網址與 52 個產品舊址轉址通過。
- 以正式估價頁的範例測試，估價 API 回 HTTP 200。兩次標記測試的 `line_click`、`phone_click`、`calculator_estimate` 均回 HTTP 204。台北 **22:51** 的 GA4 DebugView 顯示三事件各 1 筆，對應該次有視窗瀏覽器的測試。另用 Tag Assistant 核對一次有效試算。測試中已阻止撥號及 LINE 聯繫動作。
- 來源雜湊、備份、上傳清單、公開回讀與 DebugView 原始證據保存在本機 `Weekly SOP/execution/2026-12-01-t3-ga4-release/`。
