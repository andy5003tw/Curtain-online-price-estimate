# 宏森窗簾線上估價｜Weekly SOP 2.0

從 [Curtain online SOP UI.cmd](./Curtain%20online%20SOP%20UI.cmd) 啟動。開啟時只讀取狀態，按 **立即執行** 才會連線及巡檢。

[本次驗收紀錄](./Weekly-SOP-2.0-驗收紀錄.md)　·　[設計與驗收條件](./2026-12-17-Weekly-SOP-2.0-GSC與SEO-GEO-Schema優化規劃.md)　·　[本機報告歷史](./history/v2/index.html)

[逐頁決策與執行程序](./2026-12-17-網頁優化內容與執行程序.md) · [12/17 交付紀錄](./2026-12-17-change-log.md)

本機報告與證據連結須在產生資料的電腦上開啟。最近成功批次請以介面或 `state/good.json` 為準。GA4 事件匯入成功後仍需另查業務去重詢價欄位，未知值不視為零。

## 每週操作

1. 建議週三台灣時間 17 時後執行。首頁顯示模式、上次完成時間、最後成功批次、Google 結算日與歸檔日。
2. 按 **立即執行**。程式依序核對環境與舊工作、下載或沿用 GSC、檢查網站與估價互動、分析搜尋、對帳與追蹤、執行測試、保存綜合報告。同一時間只跑一批，重開視窗可接回進度。
3. 點 **查看完整報告與歷史**。先看異常、待補及觀察項目。一般搜尋已包含生成式 AI 資料，請分開閱讀兩者。未知數值顯示「—」或「未知」。Google 索引抽查、正式 HTTP 與本機輸出分別判讀。
4. 有符合條件的建議才顯示 **採用為待辦** 與 **暫緩處理**。採用前重查版本、雜湊、對帳及現有工作。單頁建議另需在進階視窗核准。複製指令、驗收、發布及提交索引各自獨立。
5. 字級與其餘功能在 **設定與維護**。支援 90%、100%、110%、125%、140%，預設 110%。清除畫面明細保留磁碟上的報告。

每次都取得 Web 與生成式 AI 各 7、28 天。平時為 7 天巡檢。自 2026-12-23 起每 28 天執行一次重點優化，包含當週巡檢。漏跑可補做，同日重跑沿用模式，下一個基準日為 2027-01-20。沒有新增背景排程。三題、每月六題與 GSC AI 功能分開解讀。例行巡檢讀取既有觀測，付費 AI 測試需另外操作。

## 首次安裝或換機

使用 Windows、PowerShell 7、Node.js 22 以上及 Edge 或 Chrome。保留專案原有的網站相依套件與 `out/` 供回讀。若缺少 Weekly SOP 套件，請在 PowerShell 執行下列命令。

```powershell
Set-Location -LiteralPath 'D:\projects\Curtain-online-price-estimate\Weekly SOP'
npm.cmd ci --no-audit --no-fund --ignore-scripts
node.exe weekly-seo.mjs Status
```

已有設定可選 **重新檢查授權**。首次連線或授權失效時，從 **設定與維護** 啟用 Search Console API，選取桌面應用程式 OAuth 用戶端 JSON，用具有 `https://online.hong-sen.com/` 權限的 Google 帳號完成瀏覽器授權。只使用 `webmasters.readonly`。支援預設用戶端 `credentials/gsc-oauth-client.json`。有效的舊設定可遷移至目前 Windows 使用者的 DPAPI 儲存區 `%LOCALAPPDATA%\CurtainOnline\WeeklySOP\`。換電腦或 Windows 使用者須重新授權。

## 日期和資料位置

Excel 存在 `D:\projects\Curtain-online-price-estimate\GSC\YYYY-MM-DD\`。目錄依按下執行時的台灣日期固定，跨午夜仍屬同一批。每批四份 `CurtainOnline-{Web或AI}-{7或28}day-{八碼下載批次}.xlsx`。

Google 期間採太平洋時間（PT），分查兩種報表的 Final 日列與未完整日訊號。共同截止日取可核實的較早日期。前期各自向前平移完整 7、28 天。相同截止日會先核對原四檔雜湊，同日沿用，跨日複製到新目錄。**重新抓取** 建立新下載碼並保留舊檔。每次巡檢都有獨立巡檢碼。

| Weekly SOP 內的路徑 | 用途 |
|---|---|
| `state/downloads/`、`state/archives/` | API 原始資料、下載收據與 SHA-256 |
| `reports/auto-<巡檢碼>/index.html` | 綜合報告。子目錄 `workflow/` 為該次隔離分析 |
| `history/v2/index.html` | 每次完成、中斷、接續、檔案異動及逐日對帳 |
| `state/auto.json`、`state/good.json` | 分別記錄最近一次巡檢與最後成功報告 |
| `state/legacy/`、`state/adoptions/`、`state/observations/` | 舊工作封存、採用交易與發布觀察帳本 |
| `latest/`、`history/curtain-online/` | 既有正式基準與已採用工作。日常分析保持原件 |

## 官方四檔與備援

從 Search Console 的本站資源選擇全球、全部裝置、網頁文字搜尋。分別匯出一般搜尋與生成式 AI 功能的 7 天及 28 天 Excel。以圖表日期確認相同的完整截止日。可在原檔名補上天數，保持活頁簿內容不變。

- **四檔對帳** 一次選四份，逐日核對點擊、曝光及重算 CTR。兩種報表分別核對 7、28 天，合計 70 筆。程式會排除自產匯出或其改名副本。
- **自動收件** 只將已確認的官方原件放入 `inbox/gsc/confirmed/<PT 截止日>/`，各日期一組。根層亦可單放一組。未確認的檔案放 `inbox/gsc/`。同日多組資料相異時請分開複核。缺件會提醒，數值矛盾會擋下採用。
- **歷史四檔對帳** 以選取檔案的日期重查 API。舊 AI 報表只有曝光時只核對曝光。對帳結果綁定原來源及期間，不能抵用新批次。
- **匯入官方 Excel** 與 **匯入成效 ZIP** 在 `reports/manual-<巡檢碼>/` 隔離檢視。ZIP 須含查詢、網頁、篩選器 CSV，檔內或檔名標明起訖日期。缺查詢 × 網頁時，無法核實搜尋落點。原有 `run-weekly-window.ps1` 與 `run-seo-geo-cycle.ps1` 仍供專用工作使用，試算應指定隔離的 `-RuntimeRoot`。

## 詢價與發布收件匣

每個檔案使用 UTF-8 JSON。以下只示範格式，請使用實際數字與證據。不要放入姓名、電話、住址、對話或憑證。

`inbox/leads/*.json` 只收與 GSC 本期 7 或 28 天相同期別的彙總。試算、LINE 和電話分列事件數與使用者數。業務去重後的有效詢價未知時填 `null`。

```json
{
  "site": "https://online.hong-sen.com/",
  "start": "2026-12-08",
  "end": "2026-12-14",
  "source": "格式示例，請填寫彙總來源",
  "ga4": {
    "all_sources": {
      "calculator_estimate": {"events": 12, "users": 7},
      "line_click": {"events": 3, "users": 2},
      "phone_click": {"events": 2, "users": 2}
    },
    "google_organic": {
      "calculator_estimate": {"events": 6, "users": 4},
      "line_click": {"events": 1, "users": 1},
      "phone_click": {"events": 1, "users": 1}
    }
  },
  "business_confirmed_deduplicated_inquiries": null
}
```

`inbox/releases/*.json` 使用含時區的時間。新發布換算 PT 並排除發布當日，既有發布沿用原始收據門檻。`changeType` 支援 `material`、`asset-only`、`schema`、`image-metadata`。逐頁處理實質變更，純資產重建不重設全站冷卻。只有具備對應版本的擷取證據才填 `googleCrawlEvidence`，逐筆使用 `url`、`version`、`crawledAt`、`source`。

```json
{
  "site": "https://online.hong-sen.com/",
  "publishedAt": "2026-12-17T19:00:00+08:00",
  "pages": ["/products/roller-blinds/"],
  "changedPages": ["/products/roller-blinds/"],
  "changeType": "material",
  "source": "格式示例，請填發布收據位置",
  "version": "請填實際版本",
  "googleCrawlEvidence": []
}
```

## 故障排除

| 情況 | 處理 |
|---|---|
| 已在執行 | 等待或重開視窗接回進度，保留工作鎖及收據 |
| 401、授權失效或 403 | 核對帳號、本站資源及 API 啟用狀態，必要時重新連線 |
| 429、伺服器暫時失敗或斷線 | 等候自動退避重試，仍失敗時稍後補查。已完成的獨立項目繼續保留 |
| Excel 使用中、單窗失敗或下載中斷 | 關閉占用檔案後選 **補查分析與網站**，核對來源後接續 |
| 檔案雜湊異動 | 保留異常原件並核對收據。需要新四檔時選 **重新抓取** 並重新對帳 |
| 採用途中斷電 | 選 **補查分析與網站** 依交易紀錄復原，若有人工作業則先核對差異 |
| 未涵蓋上週日、前期不足或待 Final | 暫列觀察，等候資料或補查。最後成功報告從歷史紀錄開啟 |
| 文章模板舊雜湊不符 | 保留待複核，取得當時原件後再核對，勿用現有檔案改寫舊收據 |

## 維護與交接

從專案根目錄執行。`Status` 僅讀取，`AutoRun` 會實際連線。

```powershell
pwsh.exe -NoProfile -File 'Weekly SOP/run-weekly-seo.ps1' -Action Status
pwsh.exe -NoProfile -File 'Weekly SOP/run-weekly-seo.ps1' -Action AutoRun
npm.cmd --prefix 'Weekly SOP' test
npm.cmd --prefix 'Weekly SOP' run test:hta
```

| 其他操作 | 用途 |
|---|---|
| `Setup`、`SetupFile`、`Check` | Google 唯讀授權及試查 |
| `Report`、`Force`、`Retry` | 更新四檔與巡檢、強制下載、補查或復原 |
| `Import`、`Zip`、`Compare`、`Historical`、`Audit` | 手動匯入、對帳與單獨網站檢查 |
| `Overview`、`Latest`、`History`、`Proof`、`Queue`、`Tracking` | 綜合報告、成功行動報告、歷史、對帳、工作、發布與詢價追蹤 |
| `Adopt`、`Defer` | 使用最新畫面的 `-RunId` 與 `-PlanHash`。只處理同一版本 |
| `Advance` | `-QueueId` 搭配 `-Round` 驗收實作，或搭配 `-RunId` 核對發布觀察。一次推進一個階段 |

完整 7 天前後窗通過後才能登記發布觀察。28 天人工審查要指定 `-Decision` 為 `keep`、`refine`、`expand` 或 `replace`，再以 `-Summary` 記錄判讀。另一次明確推進才結案。

從 **分輪指令、驗收、部署與 AI 觀測** 開啟進階視窗。內容每輪集中 2 至 5 頁，最多 6 頁，預排至多三輪。每份共用模板只指派一人修改，由獨立 QA 以同一工作與版本複驗。網站有變更才執行關鍵字歸屬、建置、SEO 與部署前檢查。FTP 先預演、確認目標、檔案及雜湊，增量發布後回讀。例行巡檢不執行發布或索引提交。

## 正式發布後通知 IndexNow

完成 FTP 與 HTTPS 公開回讀後，在當次執行目錄保存 `public-verification.json`。其 `files` 項目使用 `path`、`status`、`matches`、`local_sha256` 與 `response_sha256`。在 `changed-urls.txt` 逐行填入本次實際更新的正式 canonical 網址。資產、重新導向、重複網址和單純重建的頁面不列入。

```powershell
$release = 'Weekly SOP/execution/<本次執行目錄>'
node scripts/submit-indexnow.mjs "$release/public-verification.json" "$release/changed-urls.txt" "$release/indexnow-receipt.json"
node scripts/submit-indexnow.mjs "$release/public-verification.json" "$release/changed-urls.txt" "$release/indexnow-receipt.json" --submit
```

從專案根目錄執行。先試算，再用同一收據路徑提交。腳本會核對公開金鑰、頁面 SHA-256、HTTP 狀態、canonical 與索引指令。同一批次保留一份收據。若回應未知，先在 Bing 查核再判斷是否重送。HTTP 200 表示收到，HTTP 202 表示收到且等待金鑰驗證。爬取與編入索引另以 Bing 後台為準。 [IndexNow 協定](https://www.indexnow.org/documentation)

## 歷史部署證據接納

若舊 queue 原始檔或當時正式 live manifest 遺失，但仍有相互綁定的 validation、lifecycle 與成功部署 manifest，可使用獨立的歷史接納流程。它會保存三份既存原件，重新抓取清單中所有公開檔案核對 SHA-256／長度，並驗證目前產品頁、FAQ、canonical、robots、sitemap、CTA 與舊網址轉址。只有全部通過才產生 `historical_deployment_accepted` 紀錄。

```powershell
node scripts/seo-geo-historical-deployment.mjs --runtime-root "Weekly SOP" --deployment latest/p001-focused-deploy-manifest.json --validation latest/seo-geo-validation-receipt.json --lifecycle latest/seo-geo-lifecycle-receipt.json --reason "使用者要求接納可驗證的歷史部署證據，僅供觀察日期並明示缺失原件。"
node scripts/seo-geo-historical-deployment.mjs --runtime-root "Weekly SOP" --read-dates
```

以上從專案根目錄執行。接納紀錄、原件與當次公開回讀 bytes 保存於 `history/curtain-online/historical-deployments/<queue>/<receipt-sha>/`。讀取時重新驗證內容與雜湊，損毀則停止，不能悄悄退回 source 變更日。原始 manifests 是本機既存操作證據，雜湊驗證不等同外部數位簽章或獨立歷史認證。

此接納僅供報告的部署後觀察日期，不提升目前 queue 的權限、不補造舊 queue 或標準 `deployed`／`live_verified` stage。`deployed_at` 採原部署清單時間。`public_reverification.verified_at` 是重新檢查時刻，不能宣稱部署當下已驗收、曾連續在線或目前 source 與舊部署相同。報表仍須等完整 final GSC 資料才判讀成效。
