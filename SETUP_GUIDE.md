# 新手準備指南：申請 Gemini API Key 與 Firebase 專案

這份指南專為第一次接觸 API Key 與 Firebase 的您設計，照著步驟做即可完成（皆使用**免費層，不需綁定信用卡**）。

---

## 第一部分：申請 Gemini API Key（第 1 期即可使用）

1. 開啟瀏覽器前往 **Google AI Studio**：https://aistudio.google.com/apikey
2. 使用您的 **Google 帳號**登入（若首次使用，勾選同意服務條款）。
3. 點擊 **「Create API key」**（建立 API 金鑰）。
4. 若系統詢問要連結哪個專案，選擇 **「Create API key in new project」**（在新專案中建立）。
5. 畫面會出現一串以 `AIzaSy...` 開頭的字串，點擊 **Copy（複製）**。
6. 打開本程式「英文閱讀學習器」，點擊右上角 **「設定 API Key」**，貼上並儲存即可開始使用 AI 分段翻譯與 9 維度單字解析！

> **安全提醒**：這組 Key 只會存在您自己裝置的瀏覽器本機設定裡，請勿將這串文字貼到公開網頁或傳給他人。

---

## 第二部分：建立 Firebase 專案（第 3 期跨裝置同步時使用）

> 第 1～2 期可先在本機瀏覽器直接閱讀與學習；等進入第 3 期要做「電腦／iPad／手機雲端同步」時，再依以下步驟建立 Firebase 即可。

1. 前往 **Firebase 控制台**：https://console.firebase.google.com/
2. 使用同一個 Google 帳號登入，點擊 **「建立專案」（Create a project）**。
3. 輸入專案名稱（例如 `my-eng-reader`），點擊繼續。
4. Google Analytics 可選擇關閉（純自用不需要），點擊 **「建立專案」**，等待約 30 秒完成。
5. **啟用 Google 登入（Authentication）**：
   - 左側選單點 **Build → Authentication** → **Get started**。
   - 在 Sign-in method 選擇 **Google**，打開「啟用」開關，填入您的 Gmail 作為支援電子郵件，按 **儲存**。
6. **建立資料庫（Cloud Firestore）**：
   - 左側選單點 **Build → Firestore Database** → **Create database**。
   - 位置選擇 `asia-east1`（台灣）或預設即可。
   - 安全規則先選 **Start in production mode**（之後我們會幫您貼上「只限本人 `uid` 讀寫」的安全規則）。
7. **取得網頁設定檔（`firebaseConfig`）**：
   - 回到專案總覽（左上角齒輪 → **專案設定**）。
   - 往下滑到「您的應用程式」，點擊網頁圖示 `</>`。
   - 輸入暱稱（例如 `web`），按 **註冊應用程式**（Hosting 可先不勾）。
   - 畫面上會出現一段 `const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };`，到第 3 期開發時將這段設定提供給 AI 助理（或填入 `.env.local`）即可接上雲端同步！
