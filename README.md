# AROMAKER LONDON · 倫敦世界

AROMAKER LONDON 的互動 3D 品牌世界：倫敦街區、購物中心、8F AI 總部，結合遊戲任務、購物、會員與私人訂製。

## 資料夾
- `docs/` — 已建置好的網站（直接部署這個資料夾即可，裡面有 `CNAME` = world.aromaker.com）
- `src/` — 原始碼（Three.js r170）
- `index.html` — 頁面樣板
- `build.sh` — 重新建置到 `docs/`

## 重新建置
```bash
npm install
./build.sh
```

## 部署方式一：Cloudflare Pages（建議）
1. Cloudflare → Workers & Pages → Create → Pages → Connect to Git → 選這個 repo
2. Build command 留空；Build output directory 填 `docs`
3. 部署完成後 → Custom domains → 加入 `world.aromaker.com`
   （網域若在 Cloudflare 管理，DNS 會自動設定）

## 部署方式二：GitHub Pages
1. repo → Settings → Pages → Source：Deploy from a branch → `main` / `/docs`
2. Custom domain 填 `world.aromaker.com`，勾選 Enforce HTTPS
3. 在網域 DNS 新增：`CNAME  www  →  aromaker.github.io`
