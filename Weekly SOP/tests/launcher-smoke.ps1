#requires -Version 7
# Runs a private HTA instance against a disposable workspace, with no browser or Google calls.
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$id = [Guid]::NewGuid().ToString('N')
$parent = [IO.Path]::GetFullPath((Join-Path $source 'state'))
$fixture = [IO.Path]::GetFullPath((Join-Path $parent "curtain-hta-$id"))
$homeDir = Join-Path $fixture 'Weekly SOP'
$check = Join-Path $fixture 'Weekly SOP/state/hta-check.json'
$old = $env:WEEKLY_HTA_TEST
try {
    [void][IO.Directory]::CreateDirectory($homeDir)
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $check))
    foreach ($name in 'lib','config','run-weekly-seo.ps1','weekly-seo.mjs') {
        Copy-Item -LiteralPath (Join-Path $source $name) -Destination $homeDir -Recurse
    }
    # Resolve dependencies from the installed package, without copying any runtime or OAuth data.
    $hta = Join-Path $homeDir 'test.hta'
    $content = [IO.File]::ReadAllText((Join-Path $source 'Curtain Weekly 2.0.hta'))
    $content = $content.Replace('applicationname="CurtainWeeklyV2"', ('applicationname="WeeklyTest' + $id + '"'))
    [IO.File]::WriteAllText($hta,$content)
    $env:WEEKLY_HTA_TEST = '1'
    $proc = Start-Process -FilePath "$env:SystemRoot\System32\mshta.exe" -ArgumentList ('"' + $hta + '"') -PassThru -WindowStyle Hidden
    if (!$proc.WaitForExit(45000)) {
        $proc.Kill()
        throw '隔離 HTA 測試逾時。'
    }
    $result = Get-Content -Raw -Encoding Unicode -LiteralPath $check | ConvertFrom-Json
    $invalid = @($result.checks | Where-Object { $_.overflow -or !$_.reachable -or $_.width -lt 1 })
    if ($result.error -or $result.level -ne 'ok' -or $result.operation -ne 'AutoRun' -or !$result.downloadButton -or
        !$result.progress -or $result.checks.Count -ne 20 -or $invalid.Count) {
        throw ($result | ConvertTo-Json -Depth 4 -Compress)
    }
    [pscustomobject]@{ Mode = $result.version; Primary = $result.operation; Passed = $result.checks.Count; Overflow = $invalid.Count }
} finally {
    $env:WEEKLY_HTA_TEST = $old
    if ((Test-Path -LiteralPath $fixture) -and (Split-Path -Leaf $fixture) -eq "curtain-hta-$id" -and
        [IO.Path]::GetRelativePath($parent, (Resolve-Path -LiteralPath $fixture).Path) -eq "curtain-hta-$id") {
        Remove-Item -LiteralPath $fixture -Recurse -Force
    }
}
