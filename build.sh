#!/usr/bin/env bash
# 建置：npm install 後執行 ./build.sh，輸出到 docs/（網站根目錄）
set -e
cd "$(dirname "$0")"
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=docs/app.js --log-level=warning
cp index.html docs/
sed -i.bak "s|src=\"app.js[^\"]*\"|src=\"app.js?v=$(date +%s)\"|" docs/index.html && rm -f docs/index.html.bak
echo "done → docs/"
