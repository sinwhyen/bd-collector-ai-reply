#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js，请安装 Node.js 20 或更新版本后再运行。"
  read -r "?按回车退出"
  exit 1
fi
node bd-monitor-server.js
read -r "?服务已退出，按回车关闭窗口"
