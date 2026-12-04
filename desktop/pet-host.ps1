# Windows 没有单独的 Electron 时，用系统 Edge / Chrome 的应用窗口打开桌宠页面。
param(
  [Parameter(Mandatory = $true)][string]$Url
)

$candidates = @(
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) {
  Write-Error "没有找到 Edge 或 Chrome，无法打开桌宠窗口"
  exit 1
}

$profileDir = Join-Path $env:USERPROFILE ".dsh\workbench\pet-browser"
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$proc = Start-Process -FilePath $browser -PassThru -ArgumentList @(
  "--app=$Url",
  "--new-window",
  "--window-size=230,320",
  "--user-data-dir=$profileDir"
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class PetTop {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
}
"@

Start-Sleep -Milliseconds 800
$proc.Refresh()
if ($proc.MainWindowHandle -ne [IntPtr]::Zero) {
  [PetTop]::SetWindowPos($proc.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x0003) | Out-Null
}
Wait-Process -Id $proc.Id
