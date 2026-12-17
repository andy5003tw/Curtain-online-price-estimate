#requires -Version 7.0
[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('Status','AutoRun','Adopt','Defer','Overview','Latest','Inbox','GscInbox','Setup','Check','Report','Force','Import','Compare','Historical','History','Audit','Retry','Queue','Advance','Tracking','SetupFile','Proof','Zip','Observation')][string]$Action,
  [ValidatePattern('^seo-geo-[a-f0-9]+$')][string]$QueueId,
  [ValidateRange(1,999)][int]$Round,
  [ValidateSet('keep','refine','expand','replace')][string]$Decision,
  [ValidateLength(1,2000)][string]$Summary,
  [ValidatePattern('^[a-f0-9]{8}$')][string]$RunId,
  [ValidatePattern('^[a-f0-9]{64}$')][string]$PlanHash,
  [ValidatePattern('^\d{13}-\d{1,8}$')][string]$Ticket
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$root=Split-Path -Parent $PSScriptRoot
$operation=switch ($Action) { 'SetupFile' {'Setup'} default {$Action} }
$nodeArgs=@((Join-Path $PSScriptRoot 'weekly-seo.mjs'),$operation)
function Confirm-WeeklyAction([string]$Question){
  return [Windows.Forms.MessageBox]::Show($Question,'窗簾估價 Weekly SOP','YesNo','Question','Button2') -eq 'Yes'
}
function Invoke-WeeklyOperation {
  if($Action -eq 'Advance'){
    if(!$QueueId -or (!$Round -and !$RunId) -or ($Round -and $RunId)){throw '請先核對已採用的工作與輪次或發布觀察批次。'}
    $script:nodeArgs += @("--queue=$QueueId",'--confirm')
    if($Round){$script:nodeArgs += "--round=$Round"}
    else{
      $script:nodeArgs += "--run=$RunId"
      if($Decision){$script:nodeArgs += "--decision=$Decision"}
      if($Summary){$script:nodeArgs += "--summary=$Summary"}
    }
  }
  if($Action -in 'Adopt','Defer'){
    if(!$RunId -or !$PlanHash){throw '請先讀取最新巡檢結果。'}
    $script:nodeArgs += @("--run=$RunId","--plan=$PlanHash",'--confirm')
  }
  if($Action -in 'SetupFile','Import','Compare','Historical','Zip','Force'){
    Add-Type -AssemblyName System.Windows.Forms
  }
  if($Action -in 'SetupFile','Import','Compare','Historical','Zip'){
    $dialog=[Windows.Forms.OpenFileDialog]::new()
    try {
      $dialog.RestoreDirectory=$true
      $dialog.Multiselect=$Action -in 'Import','Compare','Historical'
      $dialog.Filter=if($Action -eq 'Zip'){'GSC ZIP (*.zip)|*.zip'}elseif($dialog.Multiselect){'GSC Excel (*.xlsx)|*.xlsx'}else{'JSON (*.json)|*.json'}
      $dialog.Title= switch ($Action) {
        'Zip' {'選取 GSC Web 成效 ZIP，僅供隔離分析'}
        'SetupFile' {'選取 Google Cloud 桌面應用程式 OAuth JSON'}
        default {'請同時選取本站 Web 與 AI 各 7、28 天的四份 Excel'}
      }
      if($dialog.ShowDialog() -ne 'OK'){return @{level='warning';message='已取消選取。'}}
      $selectedFiles=$dialog.FileNames
      $script:nodeArgs += $selectedFiles
    } finally {$dialog.Dispose()}
    if($Action -in 'Import','Compare','Historical'){
      if(Confirm-WeeklyAction '是否已確認四檔均從 Google Search Console 介面獨立匯出，資源為 https://online.hong-sen.com/、全球全部裝置、網頁文字搜尋，且日期均已完整結算？'){
        $script:nodeArgs+='--confirm'
      } elseif($Action -ne 'Import'){return @{level='warning';message='未確認資料來源，已取消對帳。'}}
    }
  }
  if($Action -eq 'Force' -and !(Confirm-WeeklyAction '要建立新的下載批次嗎？現有四檔仍會保留。')){
    return @{level='warning';message='已取消重新抓取。'}
  }
  $binary=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
  $oldUi=$env:WEEKLY_UI
  try{
    $env:WEEKLY_UI='1'
    $reply=& $binary @nodeArgs
  }finally{$env:WEEKLY_UI=$oldUi}
  if(!$reply){throw '無法啟動，請用命令列檢查 Node.js 和相依套件。'}
  $response=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($reply)) | ConvertFrom-Json -AsHashtable
  return $response
}
try { $result=Invoke-WeeklyOperation }
catch {
  $detail = switch -Regex ($_.Exception.Message) {
    '^請先|^無法啟動' { $_; break }
    'node.exe' { '找不到 Node.js，請安裝 22 以上版本並確認 PATH。'; break }
    'base64|JSON' { '未收到可讀取的回覆。請在同目錄執行 node weekly-seo.mjs Status 查看狀態。'; break }
    default { '請核對檔案、套件與本機設定。' }
  }
  $result=@{level='error';message="操作 $Action 未完成。$detail"}
}
$body=$result | ConvertTo-Json -Depth 8 -Compress
if($Ticket){
  $folder=Join-Path $root 'Weekly SOP\state\ui'
  [void][IO.Directory]::CreateDirectory($folder)
  $dest = Join-Path $folder "$Ticket.json"
  [IO.File]::WriteAllText("$dest.tmp",$body,[Text.UTF8Encoding]::new($false))
  [IO.File]::Move("$dest.tmp",$dest)
} else {Write-Output $body}
if($result.level -eq 'error' -or ($Action -in 'Compare','Historical' -and $result.level -eq 'warning' -and $result.ContainsKey('open'))){exit 1}
