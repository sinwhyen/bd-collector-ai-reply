#!/bin/zsh
set -eu
root="/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复"
loaded="/Users/yunfankuajing/Downloads/bd-collector 11"
backup="$root/outputs/backups/已安装插件_更新0.9.52前_$(date +%Y%m%d_%H%M%S)"
[[ -f "$loaded/manifest.json" ]] || { echo "原加载目录不存在，未修改。"; exit 1; }
mkdir -p "$root/outputs/backups"
cp -R "$loaded" "$backup"
cp -R "$root/outputs/bd-collector-step1-0.9.52/." "$loaded/"
echo "已备份：$backup"
echo "已更新原目录到0.9.52，Chrome本机存储及原服务配置未修改。"
echo "请到chrome://extensions重新加载现有BD插件，再关闭并重开设置页。0.9.51服务无需重启。"
