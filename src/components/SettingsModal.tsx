import React, { useState } from 'react';
import { Eye, EyeOff, ExternalLink, KeyRound, Loader2, Save, Wifi, X } from 'lucide-react';
import { UserSettings } from '../types';
import { listAvailableModels, testGeminiConnection } from '../services/geminiService';

interface Props {
  settings: UserSettings;
  onSave: (next: UserSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({ settings, onSave, onClose }) => {
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [model, setModel] = useState(settings.geminiModel);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setTestResult(null);
    try {
      const models = await listAvailableModels(apiKey);
      setAvailableModels(models);
      if (models.length > 0 && !models.includes(model)) {
        setModel(models[0]);
      }
      setTestResult({ ok: true, msg: `已載入 ${models.length} 個可用模型，建議優先選用 flash 或 flash-lite 系列。` });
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...settings,
      geminiApiKey: apiKey.trim(),
      geminiModel: model,
    });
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
      <div className={`w-full max-w-lg rounded-2xl border shadow-xl ${cardBg}`}>
        <div className="flex items-center justify-between border-b border-inherit px-5 py-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-indigo-500" />
            設定與 API 金鑰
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm">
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
              本專案採純前端直連（方案 B），金鑰只會存在這台裝置的瀏覽器 `localStorage` 中，不會寫入程式碼或上傳至 GitHub。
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
                  <option value="gemini-3.8-flash">gemini-3.8-flash（推薦：最新預設、速度快且免費額度佳）</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro（備用進階模型）</option>
                </>
              )}
            </select>
          </div>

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
              <li>前往 Google AI Studio（用您的 Google 帳號登入）</li>
              <li>點擊左下角或右上角的「Get API key」→「Create API key」</li>
              <li>選擇免費層（Free tier，免綁信用卡）建立並複製金鑰貼到上方即可</li>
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

          <div className="flex justify-end gap-2 pt-2">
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
