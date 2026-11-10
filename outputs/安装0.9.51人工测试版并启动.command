#!/bin/zsh
set -eu
root="/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复"
source_dir="$root/outputs/bd-collector-step1-0.9.51"
loaded_dir="/Users/yunfankuajing/Downloads/bd-collector 11"
backup="$root/outputs/backups/已安装插件_更新0.9.51前_$(date +%Y%m%d_%H%M%S)"
[[ -f "$loaded_dir/manifest.json" ]] || { echo "原安装目录不存在，未修改。请查看测试说明。"; exit 1; }
[[ -f "$source_dir/manifest.json" ]] || { echo "测试版目录不存在。"; exit 1; }
mkdir -p "$root/outputs/backups"
cp -R "$loaded_dir" "$backup"
cp -R "$source_dir/." "$loaded_dir/"
echo "原文件已完整备份：$backup"
echo "测试版0.9.51已复制到原加载目录，扩展ID和Chrome本地数据保持不变。"
echo "现在请在chrome://extensions点BD插件的重新加载，再刷新TikTok聊天页，关闭并重新打开侧边栏。不要删除插件重装。"
echo "下面启动独立8788人工测试服务；保留此终端窗口。8787旧监控服务不变。"
exec /bin/zsh "$root/outputs/BD监控-0.9.51/启动人工回复测试.command"
