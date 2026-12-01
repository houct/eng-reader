import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  Article,
  CEFRLevel,
  ReadingMode,
  UserSettings,
  VocabEntry,
  WordAnalysis,
} from './types';
import { storageService } from './services/storageService';
import { batchLookupWordsWithGemini, lookupWordWithGemini } from './services/geminiService';
import { ArticleUploadModal } from './components/ArticleUploadModal';
import { ReaderView } from './components/ReaderView';
import { WordDrawer } from './components/WordDrawer';
import { VocabListView } from './components/VocabListView';
import { SettingsModal } from './components/SettingsModal';

export function App() {
  const [settings, setSettings] = useState<UserSettings>(() => storageService.getSettings());
  const [articles, setArticles] = useState<Article[]>(() => storageService.getArticles());
  const [vocabMap, setVocabMap] = useState<Record<string, VocabEntry>>(() =>
    storageService.getVocab()
  );

  const [activeTab, setActiveTab] = useState<'library' | 'vocab'>('library');
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Word drawer state
  const [drawerWord, setDrawerWord] = useState<{
    word: string;
    sentence: string;
    analysis: WordAnalysis | null;
    fromCache: boolean;
    loading: boolean;
    statusMsg: string;
    error: string;
  } | null>(null);

  const updateSettings = (next: UserSettings) => {
    setSettings(next);
    storageService.saveSettings(next);
  };

  const activeArticle = useMemo(
    () => articles.find((a) => a.id === activeArticleId) ?? null,
    [articles, activeArticleId]
  );

  const categories = useMemo(() => {
    const set = new Set(articles.map((a) => a.category));
    return ['ALL', ...Array.from(set)];
  }, [articles]);

  const filteredArticles = useMemo(() => {
    return articles
      .filter((a) => {
        if (levelFilter !== 'ALL' && a.level !== levelFilter) return false;
        if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          return (
            a.title.toLowerCase().includes(q) ||
            (a.source?.toLowerCase().includes(q) ?? false) ||
            a.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [articles, levelFilter, categoryFilter, searchQuery]);

  const handleAddArticle = (article: Article) => {
    const next = [article, ...articles];
    setArticles(next);
    storageService.saveArticles(next);
    setActiveArticleId(article.id);
  };

  const handleDeleteArticle = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('確定要刪除這篇文章嗎？')) return;
    const next = articles.filter((a) => a.id !== id);
    setArticles(next);
    storageService.saveArticles(next);
  };

  const handleOpenWord = async (
    rawWord: string,
    sentence: string,
    forceRefresh = false
  ) => {
    const cleanKey = rawWord.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
    if (!cleanKey) return;

    setDrawerWord({
      word: cleanKey,
      sentence,
      analysis: null,
      fromCache: false,
      loading: true,
      statusMsg: '正在查詢單字解析...',
      error: '',
    });

    // 更新點查次數與生字本紀錄
    const currentEntry = vocabMap[cleanKey];
    const nextEntry: VocabEntry = {
      word: cleanKey,
      lookupCount: (currentEntry?.lookupCount ?? 0) + (forceRefresh ? 0 : 1),
      exampleSentence: sentence || currentEntry?.exampleSentence || '',
      articleId: activeArticle?.id || currentEntry?.articleId || '',
      articleTitle: activeArticle?.title || currentEntry?.articleTitle || '單字本',
      mastered: currentEntry?.mastered ?? false,
      lastLookedUpAt: Date.now(),
    };
    const nextVocab = { ...vocabMap, [cleanKey]: nextEntry };
    setVocabMap(nextVocab);
    storageService.saveVocab(nextVocab);

    try {
      const { analysis, fromCache } = await lookupWordWithGemini(
        cleanKey,
        sentence,
        settings.geminiApiKey,
        settings.geminiModel,
        (attempt, delayMs) => {
          setDrawerWord((prev) =>
            prev
              ? {
                  ...prev,
                  statusMsg: `AI 暫時忙碌，${delayMs / 1000} 秒後進行第 ${attempt} 次重試...`,
                }
              : null
          );
        },
        forceRefresh
      );

      setDrawerWord((prev) =>
        prev
          ? {
              ...prev,
              analysis,
              fromCache,
              loading: false,
              statusMsg: '',
            }
          : null
      );
    } catch (err) {
      setDrawerWord((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : '單字查詢失敗',
            }
          : null
      );
    }
  };

  const handleToggleMastered = (wordKey: string) => {
    const existing = vocabMap[wordKey];
    if (!existing) return;
    const nextVocab = {
      ...vocabMap,
      [wordKey]: { ...existing, mastered: !existing.mastered },
    };
    setVocabMap(nextVocab);
    storageService.saveVocab(nextVocab);
  };

  const rootCls = settings.darkMode
    ? 'dark bg-slate-950 text-slate-100 min-h-screen'
    : 'bg-stone-50 text-stone-900 min-h-screen';

  const levelBadge: Record<CEFRLevel, string> = {
    B1: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    B2: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
    C1: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300',
    C2: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
  };

  return (
    <div className={rootCls}>
      {activeArticle ? (
        <ReaderView
          article={activeArticle}
          readingMode={settings.readingMode}
          fontSize={settings.fontSize}
          darkMode={settings.darkMode}
          vocabMap={vocabMap}
          onBack={() => setActiveArticleId(null)}
          onChangeMode={(mode: ReadingMode) => updateSettings({ ...settings, readingMode: mode })}
          onChangeFontSize={(fontSize) => updateSettings({ ...settings, fontSize })}
          onToggleDarkMode={() => updateSettings({ ...settings, darkMode: !settings.darkMode })}
          onWordClick={(w, s) => handleOpenWord(w, s, false)}
          onBatchPrefetch={async (art, onProgress) => {
            const items = art.paragraphs.flatMap((p) =>
              (p.targetWords ?? []).map((w) => ({ word: w, sentence: p.en }))
            );
            return batchLookupWordsWithGemini(
              items,
              settings.geminiApiKey,
              settings.geminiModel,
              (attempt, delayMs) => {
                onProgress(`AI 暫時忙碌，${delayMs / 1000} 秒後進行第 ${attempt} 次重試...`);
              }
            );
          }}
        />
      ) : (
        <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
          {/* Top Nav */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-indigo-600 p-2.5 text-white shadow-sm">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">英文閱讀學習器</h1>
                <p className="text-xs opacity-65">雜誌與新聞深度閱讀 · 9 維度單字解析</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ ...settings, darkMode: !settings.darkMode })}
                className="rounded-xl p-2.5 hover:bg-black/5 dark:hover:bg-white/10"
                title="切換深淺色"
              >
                {settings.darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className={`rounded-xl px-3 py-2 text-sm font-medium border flex items-center gap-1.5 ${
                  settings.geminiApiKey
                    ? 'border-stone-200 dark:border-slate-800 hover:bg-black/5 dark:hover:bg-white/10'
                    : 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>{settings.geminiApiKey ? '設定' : '設定 API Key'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUpload(true)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                新增文章
              </button>
            </div>
          </header>

          {/* View Tabs */}
          <div className="flex items-center gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                activeTab === 'library'
                  ? 'bg-indigo-600 text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-75'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              文章書庫 ({articles.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vocab')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                activeTab === 'vocab'
                  ? 'bg-indigo-600 text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-75'
              }`}
            >
              <BookMarked className="w-4 h-4" />
              生字複習本 ({Object.keys(vocabMap).length})
            </button>
          </div>

          {activeTab === 'library' ? (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜尋標題、來源或類別..."
                    className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      settings.darkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-100'
                        : 'bg-white border-stone-200 text-stone-900'
                    }`}
                  />
                </div>

                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value as 'ALL' | CEFRLevel)}
                  className={`rounded-xl border px-3 py-2 text-sm ${
                    settings.darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-100'
                      : 'bg-white border-stone-200 text-stone-900'
                  }`}
                >
                  <option value="ALL">全部難度</option>
                  <option value="B1">B1</option>
                  <option value="B2">B2</option>
                  <option value="C1">C1</option>
                  <option value="C2">C2</option>
                </select>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className={`rounded-xl border px-3 py-2 text-sm ${
                    settings.darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-100'
                      : 'bg-white border-stone-200 text-stone-900'
                  }`}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? '全部類別' : c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Article Cards */}
              {filteredArticles.length === 0 ? (
                <div
                  className={`rounded-2xl border p-10 text-center text-sm opacity-65 ${
                    settings.darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-stone-200'
                  }`}
                >
                  找不到符合篩選條件的文章，點擊右上角「新增文章」開始建立吧！
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredArticles.map((art) => (
                    <article
                      key={art.id}
                      onClick={() => setActiveArticleId(art.id)}
                      className={`group cursor-pointer rounded-2xl border p-5 transition hover:border-indigo-400 ${
                        settings.darkMode
                          ? 'bg-slate-900 border-slate-800'
                          : 'bg-white border-stone-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className={`rounded-md px-2 py-0.5 font-semibold ${levelBadge[art.level]}`}>
                            {art.level}
                          </span>
                          <span className="rounded-md bg-stone-100 dark:bg-slate-800 px-2 py-0.5">
                            {art.category}
                          </span>
                          <span className="opacity-60">{art.date}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteArticle(art.id, e)}
                          className="rounded-lg p-1.5 opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:text-red-500 transition"
                          title="刪除文章"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <h2 className="mt-3 text-lg font-bold font-serif-reader leading-snug group-hover:text-indigo-500 transition">
                        {art.title}
                      </h2>

                      <p className="mt-2 text-xs opacity-65 line-clamp-2 leading-relaxed">
                        {art.paragraphs[0]?.en}
                      </p>

                      <div className="mt-4 flex items-center justify-between text-xs opacity-55">
                        <span>{art.source || '自訂文章'}</span>
                        <span>{art.paragraphs.length} 段</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <VocabListView
              vocabMap={vocabMap}
              darkMode={settings.darkMode}
              onSelectWord={(w, s) => handleOpenWord(w, s, false)}
              onToggleMastered={handleToggleMastered}
            />
          )}
        </div>
      )}

      {showUpload && (
        <ArticleUploadModal
          apiKey={settings.geminiApiKey}
          model={settings.geminiModel}
          darkMode={settings.darkMode}
          onClose={() => setShowUpload(false)}
          onCreated={handleAddArticle}
          onOpenSettings={() => {
            setShowUpload(false);
            setShowSettings(true);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {drawerWord && (
        <WordDrawer
          word={drawerWord.word}
          sentence={drawerWord.sentence}
          analysis={drawerWord.analysis}
          fromCache={drawerWord.fromCache}
          loading={drawerWord.loading}
          statusMsg={drawerWord.statusMsg}
          error={drawerWord.error}
          vocabEntry={vocabMap[drawerWord.word]}
          darkMode={settings.darkMode}
          onClose={() => setDrawerWord(null)}
          onToggleMastered={handleToggleMastered}
          onRefreshWord={(w, s) => handleOpenWord(w, s, true)}
        />
      )}
    </div>
  );
}

export default App;
