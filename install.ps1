# Claude Code Task Watch — 一键安装
# 用法（管理员 PowerShell）：
#   irm https://raw.githubusercontent.com/YOUR_USER/claude-task-watch/main/install.ps1 | iex

$ErrorActionPreference = "Stop"

$repo = "claude-task-watch"
$installDir = "$env:USERPROFILE\Desktop\$repo"

Write-Host ""
Write-Host "  Claude Code Task Watch - Installer" -ForegroundColor Cyan
Write-Host ""

# 检查 Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "  [ERROR] Node.js not found. Install from https://nodejs.org" -ForegroundColor Red
    exit 1
}

# 下载（如果还没有）
if (-not (Test-Path $installDir)) {
    Write-Host "  Downloading..." -ForegroundColor Yellow
    # 这里替换为实际的 GitHub 仓库地址
    # git clone https://github.com/YOUR_USER/claude-task-watch.git $installDir
    Write-Host "  Please clone the repo to $installDir first" -ForegroundColor Red
    exit 1
}

# 运行安装
Set-Location $installDir
Write-Host "  Installing hooks..." -ForegroundColor Yellow
node setup.js

Write-Host ""
Write-Host "  Done! Restart Claude Code to activate." -ForegroundColor Green
Write-Host ""
