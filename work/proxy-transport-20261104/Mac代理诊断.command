#!/bin/zsh
# Only diagnose and prepare. Never invoke generation here.
bd_diag_node="/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node"
bd_diag_dir="/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/proxy-transport-20261104"
"$bd_diag_node" "$bd_diag_dir/diagnose-proxy.cjs" --diagnose &&
"$bd_diag_node" "$bd_diag_dir/prepare-generation.cjs"
