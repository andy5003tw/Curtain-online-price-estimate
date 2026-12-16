@echo off
setlocal
set "ROOT=%~dp0"
set "MSHTA_EXE=%SystemRoot%\System32\mshta.exe"
set "SOP_HTA_TARGET=%ROOT%Curtain Weekly 2.0.hta"
if not exist "%MSHTA_EXE%" goto :missing
if not exist "%SOP_HTA_TARGET%" goto :missing
where pwsh.exe >nul 2>nul || goto :missing
where node.exe >nul 2>nul || goto :missing
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" || goto :missing
if not exist "%ROOT%node_modules\read-excel-file\package.json" goto :deps
start "" "%MSHTA_EXE%" "%SOP_HTA_TARGET%"
exit /b 0
:missing
echo [ERROR] Weekly SOP needs Windows HTA, PowerShell 7 and Node.js 22+.
pause
exit /b 1
:deps
echo [ERROR] Run npm.cmd ci in "%ROOT%" and start Weekly SOP again.
pause
exit /b 1
