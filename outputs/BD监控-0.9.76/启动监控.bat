@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo 没有找到 Node.js，请先安装：https://nodejs.org & pause & exit /b)
node bd-monitor-server.js
pause
