# 宏森窗簾專案交接

## 2026-12-17 Weekly SOP 2.0 交付及正式站複核

- 由 [Curtain online SOP UI.cmd](<Weekly SOP/Curtain online SOP UI.cmd>) 按「立即執行」。Web、AI 各 7 與 28 天 Excel 依台灣日期存入根目錄 GSC。[操作手冊](<Weekly SOP/README.md>) · [逐頁決策](<Weekly SOP/2026-12-17-網頁優化內容與執行程序.md>) · [驗收紀錄](<Weekly SOP/Weekly-SOP-2.0-驗收紀錄.md>)。
- 最新批次 `179b7a33` 截至 12/14 PT，四檔對帳 70/70。兩期 GA4 已讀入，業務去重詢價仍未知。0 異常、2 提醒、8 觀察、0 待採用。文章模板原始雜湊及發布後固定期間繼續追蹤，保留 12/10 已驗收的佇列。
- 正式站 63 頁排除建置編號與圖示快取碼後一致，另 24 個資源 SHA-256 相符。無需上傳。未改計價、提交索引或新增排程。
- 待 GSC Final 涵蓋 12/16、12/17，依序驗收 11/18 和 12/10 的指定期間。12/23 台灣時間 17 時後執行 28 天重點巡檢，依新批次決定是否採用。

## 2026-12-06 產品選款、案例與知識問答

- 台北 19:14:43 發布 577 檔，FTP 零失敗。內容涵蓋五種空間比較、三組實景、客廳日夜隱私、多窗施工費、知識文章分類、18 張縮圖及價格指南九題圖示。原始碼與交接涵蓋 SEO 檢查及 Weekly SOP 的 GSC 選檔、匯入分析和來源查核。發布後 GSC 完整窗從 12/07 起算。 [本日變更與發布紀錄](<Weekly SOP/2026-12-06-change-log.md>)

## 2026-12-03 壓縮快取與手機聯絡列

- 壓縮／快取單檔上線，正式首頁及 P001 gzip、304、PHP 快取與 52 條舊址通過。試算、三重、新莊手機聯絡列已上線，27/27 公開檔案 SHA 相符，63/63 sitemap 頁符合預期。發布備份及兩批公開驗收已保存，Safari 實機與兩週 GA4 資料待追蹤。 [發布及驗收紀錄](<Weekly SOP/2026-12-03-change-log.md>)

## 2026-12-02 第三階段前置查核

- 11–16 按 12/08 至 12/30 的原排程複查。產品摘要後窗 final 已齊 3/8、3/14，GEO 排程為台北 12/16 10:45。文章及圖片現況已留基準。 [本日前置查核紀錄](<Weekly SOP/2026-12-02-change-log.md#第三階段前置查核>)

## 2026-12-02 第二階段候選頁與技術準備

- 06–10 已完成審查與本機驗收。手機聯絡列原型在獨立工作樹，適用試算、三重及新莊，待實機及發布驗收。9 筆正式試算和公開區間差異交由業務核對，案例授權和日期、桃園承接範圍及商家檔案待來源確認。GA4 正式報表分流與雙站 GEO 證據已留存。現行佇列 `observation_only`、0 Round。 [本日變更與驗收](<Weekly SOP/2026-12-02-change-log.md>)

## 2026-12-01 搜尋索引與產品規格修正

- 今日已發布 sitemap 與文章日期、產品延伸閱讀的 404 來源修正，以及 P009／P005 規格文案、FAQ 和共用產品卡。正式站再次核對 368 個不重複檔案，HTTP／SHA-256 全數相符。
- P005 的新版已在台北 14:30:39 由 Google 重新檢索，網址審查通過，強化只列導覽標記。11/29 產品摘要總表仍保留舊檢索的待處理項目，後續核對報表更新。現行 SEO／GEO 佇列來源檢查通過，為 `observation_only`、0 Round。
- Google 已讀取更新的 sitemap，確認 63 個網址、0 錯誤、0 警告。P008 於台北 14:50:45 重抓，索引與導覽標記均通過。P008 的 `Service` 與頁面提供的訂製詢價相符，Schema.org 驗證為 0 錯誤、0 警告。Bing sitemap 與索引樣本查核已入本機執行計畫。
- Bing 摘要補強已發布羅馬簾、直立簾及 18 個地區頁。17:14 台北核對 153 個發布檔，HTTP 200、長度與 SHA-256 全數相符。52 個既有產品舊址仍單跳 301。Bing 即時檢查羅馬簾及新莊頁均無 SEO/GEO 問題，Recommendations 等待索引更新。IndexNow 已通知 27 個經公開驗收的網址，回 HTTP 202，等待金鑰驗證與後台收件紀錄。
- 12/02、12/16 的三題 GEO 觀測排程及題組留存本機，GitHub 追蹤執行器與變更摘要。 [本日變更與驗收](Weekly%20SOP/2026-12-01-change-log.md) · [整合 PR](https://github.com/andy5003tw/Curtain-online-price-estimate/pull/1)

### 12/01 T3 GA4 正式發布

- 台北 **22:49:55** 獨立發布，519 檔上傳及公開 SHA-256 回讀通過，已備份 514 個覆寫檔。正式估價頁的 `line_click`、`phone_click`、`calculator_estimate` 在台北 **22:51** 的 DebugView 各有 1 筆。 [T3 發布與收件](<Weekly SOP/2026-12-01-change-log.md#t3-ga4-正式發布>)

### 12/01 補充計畫交接

- GSC Web final 已匯入至 **11/29**，當次 7 天、28 天匯入與產品摘要基準均驗收。產品摘要 8 天／14 天後窗分別有 **2/8、2/14** 天。摘要發布的 20 頁已登記，羅馬簾與直立簾仍冷卻至 12/04。現行本機佇列 `seo-geo-3fd6d682f63ac6e0` 為 `current`、`observation_only`、0 Round，Owner **14/14、93 詞**。
- 標題、首頁／P001 效能與六份候選頁草案依固定窗、冷卻或佇列審查。
- GEO 排程為台北 **12/02、12/16 10:45**。產品摘要安排於 12/08、12/15 查 final 覆蓋，依實際資料判讀。詳細輸出保存在本機補充計畫的執行目錄。 [本日執行摘要](Weekly%20SOP/2026-12-01-change-log.md#補充計畫執行紀錄)

## 2026-11-27 產品摘要修復

- 12 個依尺寸、選樣與丈量報價的訂製款式改用 `Service` 結構化資料，P012 醫院隔簾沿用 `Service`。P001–P013 的舊版 `index.html` 以 301 導向對應正式頁。
- 正式站已發布並回讀驗收。Search Console 報表的唯一受影響項目為 P010 調光簾，11/27 已啟動驗證，等待 Google 重新檢索。 [變更與發布紀錄](Weekly%20SOP/2026-11-27-change-log.md)

## 2026-11-26 正式估價站同步

- 估價站首頁、產品總覽及三款產品的價格說明已更新，板橋、永和、樹林已補區域案例與試算入口。兩站共用正式 GA4 串流、公司實體及對應正文互鏈。電話和 LINE 的點擊仍需配合業務資料核算有效詢價。
- 31 個地區頁的 `Service` 已移除不適用的 `dateModified`。Schema.org 正式網址模式複驗永和、台北市、新北市、板橋均為 0 錯誤、0 警告。
- 正式站已核對 441 個網頁及導覽檔、20 個使用中的資產，461 個 SHA-256 均與發布清單相符，sitemap 仍有 63 個網址。SEO preflight、SEO check、關鍵字 Owner 檢查均通過。GitHub 來源使用 `codex/seo-geo-v3-optimization` 分支。 [既有整合 PR](https://github.com/andy5003tw/Curtain-online-price-estimate/pull/1)

- **11/25 交接待執行（`handoff_pending`）：**下一位 AI 請依 [2026-11-25 補充計畫](<Weekly SOP/2026-11-25-weekly-website-optimization-plan-supplement.md>) 執行，搭配原 [11/25 週計畫](<Weekly SOP/2026-11-25-weekly-website-optimization-plan.md>)。重點：`public/.htaccess` 第 18–20 行的 SPA fallback 造成全站軟 404，建議提前到 11/27–11/29 修正；修正前要備份線上檔，而且只部署 `.htaccess`；同一批要對 `/admin/`、`/api/` 加上 `X-Robots-Tag: noindex`。修正後要回歸驗證 PHP 估價 API、後台登入和估價試算。全域 `~/.claude/agents` 寫的是 168wallpaper 的規則，必須先建立專案層 agent 定義（N9）。sitemap 的 `lastmod` 要改成逐頁日期。分工為 Claude Opus 5.5／High 統籌，搭配 3 位 Sonnet 5.5 與 1 位 Haiku 5.5。本計畫**尚未執行任何項目**；部署、GSC 驗證修正、IndexNow 都要先經使用者確認。

- **11/5 AI 品牌錯配修正（已發布）：**估價頁補宏森窗簾／宏森開發有限公司名稱及品牌估價 FAQ、連到蛇形窗簾頁，蛇形頁加強回估價頁的品牌連結；FAQ 可見內容與 schema 共用資料，WebApplication provider 指向既有 LocalBusiness。build、SEO check、Owner 及匯出內容核對通過。17:29:34 台北時間發布 39 檔（更新 22、相同略過 17、失敗 0），公開 HTTP SHA 39／39 相符，兩頁品牌、FAQ／schema、互連、canonical、sitemap 及 P003 舊網址 301 已核對。獨立 manifest、公開回讀及 AI 輔助逐頁分類已保存；未改歷史 AI 回答或舊 queue，不能保證外部 AI 更新或引用。詳見本週計畫。

> 交接狀態核對：2026-11-04（台灣時間）。本文件是摘要；接手時請重新讀取本機 `plan.md` 與 `Weekly SOP/latest/`，勿把指定日期的數據當成即時狀態。

## 2026-11-04 估價頁與部署進度

- **2026-11-05 上線後 AI 觀測：**以原六題、OpenAI Responses API `gpt-5.4-mini` 執行並匯入獨立 snapshot；2 題字面提及、2 題引用，0 題引用自有網域。兩題品牌題均錯引鴻盛自動門，估價題並提供對方聯絡方式；六題 accuracy 仍 unverified，11/6 逐題審查。最新 summary 已指向 11/5，11/4 原 snapshot 保留；題組 device 僅標籤，非真機模擬。詳見 `Weekly SOP/2026-11-04-weekly-website-optimization-plan.md` 的「11/5 上線後 AI 觀測」。

- **2026-11-05 手動部署與 SEO 流程：**已完成手動 manifest／公開回讀驗證、AI 輔助逐頁分類、共用及監控頁來源指紋、逐頁 28 天冷卻與 final 資料檢查；unknown 阻擋自動動作，僅頁尾發布不重設主內容冷卻。來源未綁當時 source-tree SHA，分類非人工最終裁定。正式 queue `seo-geo-9b576403f8185b7e` 仍為 stale／observation_only／0 Round，本次未覆蓋 queue、state、registry、history 或舊 lifecycle；新流程僅在隔離副本測試。隔離結果首頁、P001、P003 為 11/6～11/12 及 11/6～12/3 觀察窗，14 個 owner 冷卻；到期仍須逐日 final 與 GSC 日界核對。後續正常建立新 queue 前須依流程保全現有紀錄並核對資料。詳見 `Weekly SOP/2026-11-04-weekly-website-optimization-plan.md`「11/5 手動部署與 SEO 流程核對」。
- **2026-11-05 丈量及車資文案已發布：**使用者確認丈量免費、雙北市區施工免車資、雙北偏遠及雙北以外確認施工時師傅施工工資另加車資、未施工不收車資；金額與服務安排依地址先洽詢。16:03:03 台北時間完成手動發布 487 檔（更新 468、相同略過 19、失敗 0），公開回讀 487／487 SHA 相符；63 個 sitemap 頁面均回應 200、canonical 正確、JSON-LD 可解析並顯示新規則，13 個產品 HowTo schema 包含新條件。build、SEO check、preflight、Owner 與 lint 通過（lint 18 則圖片警告）；正式站 390px 桌面模擬 P001 試算及 FAQ schema 一致。使用者回報 iPhone Safari 估價結果下方新版丈量與車資說明「看得到，內容清楚」。未改計價公式、舊 lifecycle 或 queue。新手動發布造成原 11/5～11/11 觀察窗跨版本；完整新窗暫為 11/6～11/12、11/6～12/3，仍待 final 資料及 GSC 日界核對。見[部署清單](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-05-service-fees.json>)、[公開回讀](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-05-service-fees-live-files.json>)。
- **2026-11-05 車資文案核對：**正式 sitemap 63 頁均回應 200，且全站頁尾顯示「雙北免費丈量」；13 個產品頁可見步驟與 HowTo schema 均含「完全免費」，31 個地區頁可見「量尺與報價完全免費」。首頁及關於我們也有全區免費／確認施作才收費等需釐清的文案；使用者確認雙北以外及較偏遠地區酌收車資，**只有確認施工才收車資；只丈量但未施工不收車資**。完整逐項清單、建議方向及待確認事項見[本週計畫](<Weekly SOP/2026-11-04-weekly-website-optimization-plan.md>)的「11/5 車資及免費丈量稽核」。本次只有核對與記錄，網站文案尚未修正或部署；不得推定偏遠區名單、服務承接範圍或車資金額。
- 使用者回報正式估價頁首屏的「開始 1 分鐘試算」及「先看估價重點」無反應；已在正式站桌面手機尺寸模擬重現。兩個按鈕改為原生頁內錨點並調整固定選單的捲動偏移，第二鈕沿用今天先前已修改的「估價前準備」。發布後 320px／390px 模擬確認兩個目標可見，品項與地區參數保留；使用者另回報在 iPhone Safari 複驗兩個按鈕均正常。
- 今日更新已依使用者授權發布，完成於台北時間 **2026-11-04 19:52:32**（`2026-11-04T11:52:32.1812160Z`）。487 檔中 uploaded=469、skipped=18、failed=0；當次 487 檔公開 HTTP 回讀的 SHA-256 與 manifest 一致。13 個產品頁 HTTP／canonical／JSON-LD 通過，58 組 FAQ 問答皆能在頁面找到對應內容。清單包含匯出的 HTML／TXT／XML 及 `_next/static`，不包含 PHP、文件或未改圖片。獨立 [部署 manifest](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-mobile-calculator-release.json>)、[公開檔案回讀](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-mobile-calculator-live-files.json>)不綁舊 queue 或 P001 lifecycle；build、SEO check、preflight、Owner 及 FTP 隔離測試通過。22:06 有後續價格表提示的獨立更新，見下一條。
- 使用者確認 iPhone 價格指南表格可左右滑動，但提示不明顯；依其要求將提示改成暖橘色提示帶與左右箭頭，文字為「左右滑動看完整表格」。**2026-11-04 22:06:02 台北時間**完成獨立增量部署：32 檔中上傳 15、相同略過 17、失敗 0，32 檔公開 HTTP SHA 回讀全部一致；[部署紀錄](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-price-guide-swipe-hint.json>)、[公開回讀](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-price-guide-swipe-hint-live-files.json>)。正式站已模擬手機從「窗簾知識」進入文章並觸控滑動；使用者於新版發布後回報 iPhone 提示「清楚」。
- 本次亦發布 P001／P003 內容修改；P001 的舊 10/30–11/05、10/30–11/26 固定窗跨越新舊版本，不能視為只有 10/29 那次部署的效果。首頁也在 11/4 重新發布，包含 P002 產品卡片的新說明；首頁原至 11/8 的固定窗也須留意可能跨版本。按本次台北部署日，排除部署日的新 7／28 天觀察窗暫為 **11/05–11/11、11/05–12/02**，仍須等完整 final 資料並核對 GSC 日界。P003 先保守觀察至 12/02，最早 12/03 再評估新修改；現行 queue／registry 不含此次手動部署，下一輪須先把這個限制納入判讀，不得偽造標準 receipt 或覆寫舊紀錄。
- 使用者回報發布後 iPhone Safari 兩個首屏按鈕正常；從一般窗簾產品頁進入後預選品項、輸入 150 × 150、閱讀材料費／安裝費／總額，以及查看電話／LINE 入口皆正常。使用者也確認價格指南比較表可以左右滑動，後續加強的提示已上線；電話／LINE 僅確認入口可見，未聲稱已實際撥號或開啟。[本週計畫](Weekly%20SOP/2026-11-04-weekly-website-optimization-plan.md)有目前進度。
- 估價頁車資說明（2026-11-04）：使用者確認台北、新北以外及較偏遠地區需酌收車資。正式主機 API 與計價引擎經唯讀 SHA 比對與本機一致；同一產品尺寸帶入不同地區的正式 API 結果相同，線上金額未計車資。已移除套用地區更接近報價的誤導文字，在準備事項、結果和 FAQ 明示車資另計及需先洽詢費用與服務安排，未修改計價公式。23:23:37 台北時間完成增量發布，26 檔中 uploaded=10、skipped=16、failed=0，公開 SHA 回讀 26／26 相符；[部署紀錄](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-calculator-travel-fee.json>)、[公開回讀](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-calculator-travel-fee-live-files.json>)。正式站 390px 從一般窗簾產品頁帶入並試算正常，FAQ 文字與 schema 一致；使用者另回報 iPhone 估價結果下方的車資提醒清楚。首頁、關於我們、服務區域和產品頁的免費丈量文字仍需區分丈量費與車資，已排入 11/5 核對。
- 估價頁地區金額補充（2026-11-04）：後續加上「線上試算金額不隨地區變動」，於 23:30:23 台北時間增量發布；26 檔中 uploaded=10、skipped=16、failed=0，當次公開 SHA 回讀 26／26 相符。[部署紀錄](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-calculator-region-clarity.json>)、[公開回讀](<Weekly SOP/history/curtain-online/manual-deployments/2026-11-04-calculator-region-clarity-live-files.json>)。重新 build、SEO check、preflight、Owner 14/14 和目標 lint 通過；正式站 320px／390px 模擬試算及 FAQ／schema 一致性通過。使用者另回報 iPhone 上橘色車資提醒清楚，未逐字確認新增句子的內容。

## 專案入口

- 正式網站：[online.hong-sen.com](https://online.hong-sen.com/)。本機開發使用 `npm.cmd run dev`。
- 現行工作分支：`codex/seo-geo-v3-optimization`。GitHub 同步與網站部署是兩件事；實際狀態應分別查核。
- [plan.md](plan.md) 是本機最新控制摘要；[今日變更紀錄](Weekly%20SOP/2026-10-29-change-log.md) 與 [SOP UI 設計交接](curtain-weekly-sop-ui-update-design.md) 記錄本輪實作與驗證。
- `plan.md`、`Weekly SOP/latest/` 與部分操作資料依 `.gitignore` 留在本機，GitHub 不包含它們；不可為交接而擅自公開或強制加入。

## 截至 2026-10-29 的狀態

- P001 [一般窗簾產品頁](https://online.hong-sen.com/products/custom-curtains/)於10/29 02:39部署；11/4已透過歷史接納writer產生 `historical_deployment_accepted`，見 `Weekly SOP/history/curtain-online/historical-deployments/seo-geo-3bbc4c26c0342d93/bfb8beb747ef2f4ef325321b23b561a11d3ed7f211833b7f4ba766365a7ec79b/receipt.json`。既存 validation/lifecycle/deploy 原件與當次公開回讀皆封存；9/9部署檔SHA/長度相符，頁面及轉址當次驗證通過。報表reader僅以此接納採用10/29部署日，觀察窗10/30–11/05、10/30–11/26；缺失的原queue與當時正式live檔有明示限制。標準舊lifecycle仍保留local_validated，當前觀察queue不變，無需重部署補紀錄。
- 本機最新正式 GSC 資料：7 天為 10/20–10/26，28 天為 9/29–10/26；六題 OpenAI 測試已做 AI 輔助審核。GSC 曝光、Bing AI 引用與 OpenAI 測試的計算口徑不同，不能直接相加或互推。
- Bing sitemap 在使用者 10/29 畫面顯示成功、發現 63 個網址，0 錯誤／警告；發現不等於已索引。P001 的 IndexNow 提交回應 HTTP 202，仍待後台確認 key 驗證與抓取狀態。
- FTP 同大小檔案已改為遠端內容 SHA-256 比對；SOP 主按鈕與佇列面板共用 Round receipt gate。本機離線測試已有通過紀錄；Windows HTA 實際點擊及這批 FTP 修正在正式主機的驗收仍未完成。
- 專案清理部分完成：三個未引用元件、`src/index.css` 與 `tmp-calc.json` 已刪除並納入先前 Git 提交。`framer-motion` 仍由 `src/components/FloatingCta.tsx` 使用，必須保留。

## 後續優先事項

1. P001 歷史接納已完成，10/29 實際部署日須保留作歷史依據；11/4 另有手動部署，既有自動 queue／registry 尚未反映，舊窗跨版本及新觀察窗應依上方紀錄判讀並等待完整 final 資料。此接納不解鎖新的修改或部署，舊 `PLEASE IMPLEMENT` 不可重做。
2. 用隔離測試資料實際驗收 Windows HTA；其他流程提示與六區面板若要遷移，先補等價契約及回歸測試。正式 FTP 的遠端讀取能力與耗時留待下次部署觀察。
3. Bing 有資料後建立 Search Performance 基準並檢查 Site Explorer；確認 IndexNow 狀態，勿重複通知未變更頁面。Bing Places 使用者確認正確地址為新北市三重區仁愛街125巷89號1樓；11/5 使用者回報郵遞區號／程式錯誤問題信尚未獲客服回覆，當日後台截圖顯示已驗證、擱置發佈（ETA 7～12 天）且地址仍是 85 號。等待客服解法，11/6 再追蹤後於既有商家修正、儲存並確認地址及刊登狀態；勿另建商家。
4. 捲簾／調光簾固定 7 天的 10/22–10/28 final 資料已完整。P001 舊窗因 11/4 新部署而跨版本；本次暫以 11/05–11/11、11/05–12/02 另行觀察。首頁固定窗至 11/08，也需留意 11/4 卡片說明更新；日期到期不代表 final 資料已完整。
5. 清理尚未結束：2026-10-29 稽核時 `.next/` 約 705.2 MiB、`.tmp/` 為空、`.upload-out-files.txt` 尚在。清理前重新確認 Next dev／build 與手動上傳需求；`src/app/globals.css` 的疑似城市頁籤樣式需先查共用情況及驗證畫面。歷史報表、history、圖片原檔與備份尚未逐項核定可刪。
6. 估價主要路徑已由使用者回報 iPhone 測試正常，電話／LINE 僅確認入口可見，未實際撥號或開啟；其他五頁的完整真機／觸控驗收仍未完成。

## 持續適用的維護規範

- 前端為 Next.js 靜態匯出至 `out/`；只修改 source，不直接編輯生成的 `out/`。正式站 PHP 曾於 2026-09-24 實測為 7.1.33；涉及後台或 API 時先核對現況並維持相容，詳見 [價格後台文件](PRICING_FORMULA_ADMIN.md)。
- 關鍵字遵守一詞一 Owner，以 `Weekly SOP/config/target-registry.json` 為準。使用有效的 decision-ready 資料與現行 queue；不可把舊 action plan、單一畫面或本交接摘要當作新的執行授權。
- 保持 H1、metadata、canonical、JSON-LD、可見 FAQ 與 schema 一致，以及既有內鏈與估價入口。商業承諾或案例沒有可公開證據時，不新增至 schema 或 `data-ai-answer`。
- 服務區口徑為台北 12 區、新北 17 區，加上兩個市級總覽共 31 個地區 URL；`/location/#new-taipei-city` 是頁內錨點。市級 `Service.areaServed` 為 `City`，行政區為 `AdministrativeArea`；共用既有公司實體，不虛構分店或地址。
- 服務區總覽保留台北／新北的錨點、城市專頁與估價入口；版面變更應尊重使用者已選定的城市資訊整合卡與手機可用性。施工案例與客戶素材須真實、可追溯；AI 裝飾圖不可冒充施工實績，圖片應有適當 alt。原始備份和壓縮來源不能視為無用資料逕行刪除。
- 不將 `plan.md`、`Weekly SOP`、`scripts`、`download`、`source`、原始資料或其他本機文件上傳至公開網站。價格規則與 PHP 後台變更需依各自範圍和驗證流程處理。

## 本機檢查與部署

Windows 使用 `npm.cmd`。涉及 SEO／網頁 source 時，依序執行以下檢查，避免 SEO 檢查讀到尚未完成的 build：

```powershell
node .agents/skills/curtain-online-seo-geo/scripts/keyword-owner-check.mjs
npm.cmd run build
npm.cmd run seo:check
npm.cmd run seo:preflight
```

正式部署依 [FTP 驗證與部署指引](.agents/skills/curtain-online-seo-geo/references/validation-deploy.md)及當前 queue 契約進行：先執行 dry-run，再依授權範圍部署並公開驗收。同大小檔案只有遠端 SHA-256 一致才略過；比對失敗則上傳，`-Force` 用於確需強制上傳的情況。

公開驗收後，可用 `node scripts/submit-indexnow.mjs <public-verification.json> <changed-urls.txt> <receipt.json>` 試算本次實際變更的正式網址。通過後以同一收據路徑加 `--submit` 提交。HTTP 202 代表已收到並等待金鑰驗證，抓取與索引狀態由 Bing 後台確認。 [IndexNow 協定](https://www.indexnow.org/documentation)

## 歷史查證

已完成的舊 queue、部署嘗試與頁面改版細節不再放在本交接摘要中。需要查證時，可查看 [2026-09-17 紀錄](Weekly%20SOP/2026-09-17-change-log.md)、[2026-09-24 紀錄](Weekly%20SOP/2026-09-24-change-log.md)、[2026-09-25 紀錄](Weekly%20SOP/2026-09-25-change-log.md) 或 [Phase 8 歷史](All_plan/Phase8.md)；清理前的完整交接可用 `git show 8ee5e32:HANDOVER.md` 讀取。
