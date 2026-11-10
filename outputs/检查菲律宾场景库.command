#!/bin/zsh
set -eu
"/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/scenario-library/update-scenarios.cjs" --check "$@"
echo
echo "（只检查，没有改动任何文件。按任意键关闭）"; read -k1
