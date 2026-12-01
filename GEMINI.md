# 英文閱讀學習器（eng-reader）開發規範

## 1. 溝通與文件語言
- 所有對話回覆、註解說明與專案文件一律使用**繁體中文**。
- 開發進度或重大架構調整時，適時更新 `PROJECT_BRIEF.md` 或相關說明文件。

## 2. 專案技術棧與架構決策
- **前端**：React + Vite + Tailwind CSS（PWA，支援桌機／iPad／手機自適應與「加入主畫面」）。
- **AI 橋接**：**方案 B（純前端直連）**
  - 使用者自行於介面設定輸入 Gemini API Key，僅儲存於瀏覽器本機（`localStorage`），**嚴禁**將任何 API Key 寫死在原始碼或提交至 Git。
  - 遇到 HTTP 429（`RESOURCE_EXHAUSTED`）須實作指數退避重試（2s、4s、8s）與友善提示。
- **帳號與資料庫**：Firebase Authentication（Google 登入）+ Cloud Firestore（Spark 免費方案）。
  - Firestore 安全規則須限制僅登入者本人 `uid` 可讀寫。
- **文章匯入**：支援貼上文字、匯入 `.txt` / `.md` / `.pdf`，以及貼網址自動擷取。
- **語音（TTS）**：單字與單句優先使用瀏覽器內建 `speechSynthesis`（`lang = 'en-US'`）；整段朗讀另提供「AI 朗讀」呼叫 Gemini TTS 並快取。

## 3. 程式碼品質與結構原則
- 採模組化多檔架構（元件、服務層 `services/`、工具函式 `utils/`、型別 `types/` 分離），保持單一職責與簡潔可讀。
- 介面設計注重閱讀舒適度（護眼配色、字體大小與行距可調、支援深色模式與響應式排版）。
- 本專案為獨立專案，與 `d:\GitHub\triratio` 無關，不可混用檔案。
