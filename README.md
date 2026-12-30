# VICE NAV VI (v2.0) — iPhone 全螢幕 PWA 版

完全同步 Android `v2.0` 所有功能嘅 **iPhone 全螢幕 GTA 6 Google Maps GPS 導航 App**，免 Xcode、唔使每 7 日重簽，喺 iPhone Safari 按「加入主畫面」即變原生全螢幕 App！

## 1. Google Cloud API 設定（重要！）
請確認你嘅 Google Cloud API Key 已開啟：
1. **Maps JavaScript API**（iOS PWA 地圖與 360° 街景必開）
2. **Places API (New)**
3. **Routes API**
4. **Geocoding API**
*(選開：Street View Static API 用於詳情頁細街景預覽縮圖，唔開一樣可以點擊開啟完整 360° 互動街景。)*

## 2. 點樣 10 秒免費上架比 iPhone 裝落主畫面？（必須 HTTPS）
因為 iOS Safari 規定 **GPS 實時定位、羅盤、螢幕長亮同 PWA 安裝都需要 HTTPS 網址**，最快免費方法（任揀一種）：
- **方法 A — Netlify Drop（最簡單，免寫設定）**：
  1. 打開 https://app.netlify.com/drop
  2. 直接將成個 `ViceNavGTA6-iOS-PWA-v2.0` 資料夾拖入網頁，10 秒自動產生一條免費 `https://xxxx.netlify.app` 專屬網址。
- **方法 B — Cloudflare Pages / GitHub Pages**：
  直接上傳呢個資料夾即可獲得永久免費 HTTPS 網址。

## 3. iPhone 安裝步驟
1. 用 **iPhone Safari** 打開上面條 HTTPS 網址。
2. 撳底部分享掣（方格向上箭嘴）→ 揀 **「加入主畫面」** → 撳 **「新增」**。
3. 桌面就會出現你張 **Vice City 日落 Icon**，點擊即以全螢幕模式打開，撳右側指南針掣即可開啟 iPhone 真實羅盤方向！
