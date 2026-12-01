import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import {
  CloudUser,
  FirebaseWebConfig,
  SyncStatus,
  UserProfile,
  UserSettings,
} from '../types';
import { listAvailableModels, testGeminiConnection } from '../services/geminiService';
import {
  MAX_VOCAB_LEVEL,
  MIN_VOCAB_LEVEL,
  getVocabLevelMeta,
} from '../utils/vocabLevel';
import { resolveFirebaseConfig } from '../services/firebaseService';

interface Props {
  settings: UserSettings;
  profile: UserProfile;
  cloudUser: CloudUser | null;
  syncStatus: SyncStatus;
  syncError: string;
  onSave: (nextSettings: UserSettings, nextProfile: UserProfile) => void;
  onGoogleSignIn: (config: FirebaseWebConfig) => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onClose: () => void;
}

type SettingsTab = 'ai' | 'level' | 'cloud';

export const SettingsModal: React.FC<Props> = ({
  settings,
  profile,
  cloudUser,
  syncStatus,
  syncError,
  onSave,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncNow,
  onExportBackup,
  onImportBackup,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('ai');
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [model, setModel] = useState(settings.geminiModel);
  const [autoFallback, setAutoFallback] = useState(settings.autoFallbackModel !== false);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  // Phase 2: vocab level
  const [vocabLevel, setVocabLevel] = useState(profile.vocabLevel);
  const levelMeta = getVocabLevelMeta(vocabLevel);

  // Phase 3: Firebase config
  const [firebaseJson, setFirebaseJson] = useState(() =>
    settings.firebaseConfig ? JSON.stringify(settings.firebaseConfig, null, 2) : ''
  );
  const [cloudMsg, setCloudMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseFirebaseConfigInput = (): FirebaseWebConfig | null => {
    const trimmed = firebaseJson.trim();
    if (!trimmed) {
      return resolveFirebaseConfig(null);
    }
    const parsed = JSON.parse(trimmed) as Partial<FirebaseWebConfig>;
    if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) {
      throw new Error('Firebase JSON 缺少必要欄位（apiKey、authDomain、projectId、appId）。');
    }
    return {
      apiKey: parsed.apiKey,
      authDomain: parsed.authDomain,
      projectId: parsed.projectId,
      storageBucket: parsed.storageBucket,
      messagingSenderId: parsed.messagingSenderId,
      appId: parsed.appId,
    };
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setTestResult(null);
    try {
      const models = await listAvailableModels(apiKey);
      setAvailableModels(models);
      if (models.length > 0 && !models.includes(model)) {
        setModel(models[0]);
      }
      setTestResult({
        ok: true,
        msg: `已載入 ${models.length} 個可用模型，建議優先選用 flash 或 flash-lite 系列。`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '無法取得模型清單',
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await testGeminiConnection(apiKey, model);
      setTestResult({ ok: true, msg });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '連線測試失敗',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSignInClick = async () => {
    setCloudMsg(null);
    setAuthBusy(true);
    try {
      const cfg = parseFirebaseConfigInput();
      if (!cfg) {
        throw new Error('請先貼上您的 Firebase Web App 設定 JSON。');
      }
      await onGoogleSignIn(cfg);
      setCloudMsg({ ok: true, msg: 'Google 登入成功，已開始同步雲端資料！' });
    } catch (err) {
      setCloudMsg({
        ok: false,
        msg: err instanceof Error ? err.message : 'Google 登入失敗',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let parsedFirebase: FirebaseWebConfig | null = settings.firebaseConfig ?? null;
    if (firebaseJson.trim()) {
      try {
        parsedFirebase = parseFirebaseConfigInput();
      } catch (err) {
        setTab('cloud');
        setCloudMsg({
          ok: false,
          msg: err instanceof Error ? err.message : 'Firebase JSON 格式錯誤',
        });
        return;
      }
    } else {
      parsedFirebase = null;
    }

    onSave(
      {
        ...settings,
        geminiApiKey: apiKey.trim(),
        geminiModel: model,
        autoFallbackModel: autoFallback,
        firebaseConfig: parsedFirebase,
      },
      {
        ...profile,
        vocabLevel,
        updatedAt: Date.now(),
      }
    );
    onClose();
  };

  const cardBg = settings.darkMode
    ? 'bg-slate-900 text-slate-100 border-slate-700'
    : 'bg-white text-stone-900 border-stone-200';
  const inputCls = settings.darkMode
    ? 'bg-slate-800 border-slate-700 text-slate-100'
    : 'bg-stone-50 border-stone-300 text-stone-900';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className={`w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border shadow-xl ${cardBg}`}>
        <div className="flex items-center justify-between border-b border-inherit px-5 py-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-indigo-500" />
            設定與同步中心
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-black/10 dark:hover:bg-white/10"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex gap-1 px-5 pt-3 border-b border-inherit text-xs">
          {[
            { id: 'ai' as const, label: 'AI 金鑰與模型', icon: KeyRound },
            { id: 'level' as const, label: '詞彙水位', icon: Gauge },
            { id: 'cloud' as const, label: '雲端同步與備份', icon: Cloud },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition ${
                  active
                    ? 'border-indigo-500 text-indigo-600 dark:text-indigo-300'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm overflow-y-auto flex-1">
          {tab === 'ai' && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1 opacity-80">
                  Gemini API Key（僅儲存於本機瀏覽器）
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className={`w-full rounded-xl border pl-3 pr-10 py-2.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 opacity-60 hover:opacity-100"
                    aria-label="顯示或隱藏金鑰"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-xs opacity-65">
                  採純前端直連（方案 B），金鑰僅存於本機瀏覽器，絕不寫入程式碼或同步至公開位置。
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 opacity-80">Gemini 模型選擇</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
                >
                  {availableModels.length > 0 ? (
                    availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="gemini-3.8-flash">gemini-3.8-flash（最新預設）</option>
                      <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite（省額度推薦）</option>
                      <option value="gemini-2.5-flash">gemini-2.5-flash（穩定主力）</option>
                      <option value="gemini-2.0-flash-lite">gemini-2.0-flash-lite（輕量備用）</option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro（高階深度模型）</option>
                    </>
                  )}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoFallback}
                  onChange={(e) => setAutoFallback(e.target.checked)}
                  className="rounded border-stone-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>當目前模型達到每日免費上限時，自動切換其他 flash / flash-lite 備用模型</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing || !apiKey.trim()}
                  className="rounded-xl border border-indigo-300 dark:border-indigo-700 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                  {testing ? '測試中...' : '測試 API 連線'}
                </button>
                <button
                  type="button"
                  onClick={handleLoadModels}
                  disabled={loadingModels || !apiKey.trim()}
                  className="rounded-xl border border-stone-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  {loadingModels && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  偵測可用模型（含 lite）
                </button>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    testResult.ok
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
                  }`}
                >
                  {testResult.msg}
                </div>
              )}

              <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-indigo-800 dark:text-indigo-200">
                  還沒有 Gemini API Key 嗎？
                </div>
                <ol className="list-decimal list-inside space-y-1 opacity-85">
                  <li>前往 Google AI Studio（用 Google 帳號登入）</li>
                  <li>點擊「Get API key」→「Create API key」</li>
                  <li>選擇免費層（免綁信用卡）並複製貼上即可</li>
                </ol>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 font-medium hover:underline pt-1"
                >
                  開啟 Google AI Studio <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </>
          )}

          {tab === 'level' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-inherit p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs opacity-65">目前個人詞彙水位</div>
                    <div className="text-2xl font-bold mt-0.5">
                      約 {vocabLevel.toLocaleString()} 字
                    </div>
                  </div>
                  <span className="rounded-xl bg-indigo-100 dark:bg-indigo-950 px-3 py-1.5 text-sm font-bold text-indigo-700 dark:text-indigo-300">
                    {levelMeta.label}
                  </span>
                </div>
                <p className="text-xs opacity-75">{levelMeta.description}</p>

                <input
                  type="range"
                  min={MIN_VOCAB_LEVEL}
                  max={MAX_VOCAB_LEVEL}
                  step={100}
                  value={vocabLevel}
                  onChange={(e) => setVocabLevel(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
                <div className="flex justify-between text-[11px] opacity-60">
                  <span>1,000 (基礎)</span>
                  <span>3,500 (B2)</span>
                  <span>7,000 (C1)</span>
                  <span>15,000 (母語進階)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-inherit p-3">
                  <div className="opacity-65">累計完讀文章</div>
                  <div className="text-lg font-bold mt-1">{profile.articlesCompleted} 篇</div>
                </div>
                <div className="rounded-xl border border-inherit p-3">
                  <div className="opacity-65">累計點查單字</div>
                  <div className="text-lg font-bold mt-1">{profile.totalLookups} 次</div>
                </div>
              </div>

              <p className="text-xs opacity-65 leading-relaxed">
                閱讀過程中，系統會根據您的「點查紀錄」、「標記熟記」與「完成閱讀」自動微調水位；水位越高，文章只會預標越罕見的進階單字。
              </p>
            </div>
          )}

          {tab === 'cloud' && (
            <div className="space-y-4">
              {/* Google Auth Status */}
              <div className="rounded-xl border border-inherit p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {cloudUser ? (
                      <Cloud className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <CloudOff className="w-5 h-5 opacity-50" />
                    )}
                    <div>
                      <div className="font-semibold text-sm">
                        {cloudUser ? `已登入：${cloudUser.displayName || cloudUser.email}` : '尚未登入雲端同步'}
                      </div>
                      <div className="text-xs opacity-65">
                        狀態：
                        {syncStatus === 'synced' && '已與雲端同步'}
                        {syncStatus === 'syncing' && '同步中...'}
                        {syncStatus === 'signed-out' && '已設定 Firebase，待 Google 登入'}
                        {syncStatus === 'unconfigured' && '僅本機儲存（未設定 Firebase）'}
                        {syncStatus === 'error' && `同步錯誤（${syncError || '請檢查規則或網路'}）`}
                      </div>
                    </div>
                  </div>

                  {cloudUser ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onSyncNow}
                        className="rounded-xl border border-stone-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        立即同步
                      </button>
                      <button
                        type="button"
                        onClick={onGoogleSignOut}
                        className="rounded-xl border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 inline-flex items-center gap-1"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        登出
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleSignInClick}
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                      Google 登入並同步
                    </button>
                  )}
                </div>

                {cloudMsg && (
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      cloudMsg.ok
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
                    }`}
                  >
                    {cloudMsg.msg}
                  </div>
                )}
              </div>

              {/* Firebase Config JSON */}
              <div>
                <label className="block text-xs font-medium mb-1 opacity-80">
                  Firebase Web App 設定 JSON（Spark 免費方案即可）
                </label>
                <textarea
                  rows={5}
                  value={firebaseJson}
                  onChange={(e) => setFirebaseJson(e.target.value)}
                  placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
                  className={`w-full rounded-xl border p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
                />
                <p className="mt-1 text-[11px] opacity-65">
                  在 Firebase Console 建立專案、啟用 Authentication（Google）與 Cloud Firestore，並套用專案根目錄的 `firestore.rules` 後貼上設定即可跨電腦／iPad／手機即時同步。
                </p>
              </div>

              {/* Local JSON Export / Import */}
              <div className="rounded-xl border border-inherit p-4 space-y-2.5">
                <div className="text-xs font-semibold">本機 JSON 備份與還原（免 Firebase 也能跨裝置搬家）</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="rounded-xl border border-stone-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Download className="w-3.5 h-3.5" />
                    匯出備份 (.json)
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-stone-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    匯入還原 (.json)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const text = await file.text();
                        onImportBackup(text);
                        setCloudMsg({ ok: true, msg: '備份檔匯入成功！' });
                      } catch (err) {
                        setCloudMsg({
                          ok: false,
                          msg: err instanceof Error ? err.message : '匯入失敗，請確認檔案格式。',
                        });
                      } finally {
                        e.target.value = '';
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-inherit">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              儲存設定
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
