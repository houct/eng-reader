import React, { useState } from 'react';
import { FileText, Globe, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { Article } from '../types';
import { analyzeArticleWithGemini } from '../services/geminiService';
import { extractTextFromFile, fetchArticleFromUrl } from '../services/importService';

interface Props {
  apiKey: string;
  model: string;
  darkMode: boolean;
  onClose: () => void;
  onCreated: (article: Article) => void;
  onOpenSettings: () => void;
}

type ImportTab = 'paste' | 'file' | 'url';

export const ArticleUploadModal: React.FC<Props> = ({
  apiKey,
  model,
  darkMode,
  onClose,
  onCreated,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<ImportTab>('paste');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawText, setRawText] = useState('');
  const [fetching, setFetching] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFetching(true);
    setStatusMsg(`正在讀取 ${file.name}...`);
    try {
      const extracted = await extractTextFromFile(file);
      if (!title.trim()) setTitle(extracted.title);
      if (!source.trim()) setSource(file.name);
      setRawText(extracted.text);
      setStatusMsg('檔案讀取完成，請確認內容後點擊「AI 解析並建立文章」。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '檔案讀取失敗');
      setStatusMsg('');
    } finally {
      setFetching(false);
    }
  };

  const handleFetchUrl = async () => {
    setError('');
    setFetching(true);
    setStatusMsg('正在擷取網頁文章內容...');
    try {
      const extracted = await fetchArticleFromUrl(urlInput);
      if (!title.trim()) setTitle(extracted.title);
      setSourceUrl(extracted.sourceUrl ?? urlInput);
      if (!source.trim() && extracted.sourceUrl) {
        setSource(new URL(extracted.sourceUrl).hostname.replace(/^www\./, ''));
      }
      setRawText(extracted.text);
      setStatusMsg('網頁擷取成功！可先微調內文，再點擊「AI 解析並建立文章」。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '網址擷取失敗');
      setStatusMsg('');
    } finally {
      setFetching(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!apiKey.trim()) {
      setError('尚未設定 Gemini API Key，請先至「設定」輸入金鑰。');
      return;
    }

    if (rawText.trim().length < 20) {
      setError('請先貼上或匯入英文文章內容（至少 20 個字元）。');
      return;
    }

    setAnalyzing(true);
    setStatusMsg('AI 正在進行分段翻譯、難度評級與生字標記...');

    try {
      const analyzed = await analyzeArticleWithGemini(
        rawText,
        title,
        apiKey,
        model,
        (attempt, delayMs) => {
          setStatusMsg(`AI 暫時忙碌，${delayMs / 1000} 秒後進行第 ${attempt} 次重試...`);
        }
      );

      const newArticle: Article = {
        id: `art-${Date.now()}`,
        title: analyzed.title,
        source: source.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        date,
        level: analyzed.level,
        category: analyzed.category,
        paragraphs: analyzed.paragraphs,
        createdAt: Date.now(),
        readCount: 0,
      };

      onCreated(newArticle);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 解析失敗，請稍後再試。');
      setStatusMsg('');
    } finally {
      setAnalyzing(false);
    }
  };

  const cardBg = darkMode ? 'bg-slate-900 text-slate-100 border-slate-700' : 'bg-white text-stone-900 border-stone-200';
  const inputCls = darkMode
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-400'
    : 'bg-stone-50 border-stone-300 text-stone-900 placeholder-stone-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className={`w-full max-w-2xl rounded-2xl border shadow-xl max-h-[90vh] flex flex-col ${cardBg}`}>
        <div className="flex items-center justify-between border-b border-inherit px-5 py-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            新增英文學習文章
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {!apiKey.trim() && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 flex items-center justify-between gap-3">
              <span>尚未設定 Gemini API Key，無法使用 AI 分段翻譯與難度評級。</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
              >
                前往設定
              </button>
            </div>
          )}

          {/* 匯入方式頁籤 */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-stone-100 dark:bg-slate-800 p-1">
            {[
              { id: 'paste' as const, label: '貼上文字', icon: FileText },
              { id: 'file' as const, label: '匯入檔案', icon: Upload },
              { id: 'url' as const, label: '貼網址擷取', icon: Globe },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-white dark:bg-slate-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {tab === 'file' && (
            <label
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 cursor-pointer transition ${
                darkMode
                  ? 'border-slate-700 hover:border-indigo-400 bg-slate-800/50'
                  : 'border-stone-300 hover:border-indigo-500 bg-stone-50'
              }`}
            >
              <Upload className="w-7 h-7 text-indigo-500" />
              <span className="text-sm font-medium">點擊選擇 .txt、.md 或 .pdf 檔案</span>
              <span className="text-xs opacity-60">檔案僅於您的瀏覽器本機解析，不會直接外傳至第三方伺服器</span>
              <input
                type="file"
                accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}

          {tab === 'url' && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://www.economist.com/..."
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={handleFetchUrl}
                  disabled={fetching || !urlInput.trim()}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1.5"
                >
                  {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                  擷取
                </button>
              </div>
              <p className="text-xs opacity-65">
                提示：部分付費牆或防爬蟲網站可能無法自動擷取，若失敗可直接複製文章貼上。
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1 opacity-75">文章標題（選填，留空由 AI 自動擷取）</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：The Future of Renewable Energy"
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 opacity-75">日期</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 opacity-75">來源／媒體名稱（選填）</label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="例如：The Atlantic / BBC / NYT"
              className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 opacity-75">英文文章內文</label>
            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="請貼上英文文章內容，或由上方匯入檔案／擷取網址..."
              className={`w-full rounded-xl border px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputCls}`}
            />
          </div>

          {statusMsg && !error && (
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-xs text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
              {analyzing && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{statusMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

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
              disabled={analyzing || fetching}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {analyzing ? 'AI 解析中...' : 'AI 解析並建立文章'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
