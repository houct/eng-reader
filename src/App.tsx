import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Cloud,
  CloudOff,
  Gauge,
  GraduationCap,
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
  CloudUser,
  FirebaseWebConfig,
  ReadingMode,
  SyncStatus,
  UserProfile,
  UserSettings,
  VocabEntry,
  WordAnalysis,
} from './types';
import { storageService } from './services/storageService';
import { batchLookupWordsWithGemini, lookupWordWithGemini } from './services/geminiService';
import {
  mergeCloudAndLocal,
  pullCloudData,
  pushCloudData,
  resolveFirebaseConfig,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
} from './services/firebaseService';
import {
  adjustProfileOnArticleCompleted,
  adjustProfileOnLookup,
  adjustProfileOnMastered,
  getVocabLevelMeta,
} from './utils/vocabLevel';
import { ReviewRating, calculateNextReview, getDueReviewWords } from './utils/srs';
import { ArticleUploadModal } from './components/ArticleUploadModal';
import { ReaderView } from './components/ReaderView';
import { WordDrawer } from './components/WordDrawer';
import { VocabListView } from './components/VocabListView';
import { SettingsModal } from './components/SettingsModal';
import { ReviewModal } from './components/ReviewModal';

export function App() {
  const [settings, setSettings] = useState<UserSettings>(() => storageService.getSettings());
  const [profile, setProfile] = useState<UserProfile>(() => storageService.getProfile());
  const [articles, setArticles] = useState<Article[]>(() => storageService.getArticles());
  const [vocabMap, setVocabMap] = useState<Record<string, VocabEntry>>(() =>
    storageService.getVocab()
  );

  // Cloud Sync State
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('unconfigured');
  const [syncError, setSyncError] = useState('');
  const syncTimerRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<'library' | 'vocab'>('library');
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showReview, setShowReview] = useState(false);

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

  const activeFirebaseConfig = useMemo(
    () => resolveFirebaseConfig(settings.firebaseConfig),
    [settings.firebaseConfig]
  );

  const performFullSync = useCallback(
    async (cfg: FirebaseWebConfig, uid: string) => {
      setSyncStatus('syncing');
      setSyncError('');
      try {
        const cloud = await pullCloudData(cfg, uid);
        const local = {
          profile: storageService.getProfile(),
          articles: storageService.getArticles(),
          vocab: storageService.getVocab(),
          wordCache: storageService.getWordCache(),
        };
        const merged = mergeCloudAndLocal(local, cloud);
        storageService.saveProfile(merged.profile);
        storageService.saveArticles(merged.articles);
        storageService.saveVocab(merged.vocab);
        storageService.saveWordCache(merged.wordCache);

        setProfile(merged.profile);
        setArticles(merged.articles);
        setVocabMap(merged.vocab);

        await pushCloudData(cfg, uid, merged);
        setSyncStatus('synced');
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : '同步失敗');
      }
    },
    []
  );

  // Subscribe to Firebase Auth state
  useEffect(() => {
    if (!activeFirebaseConfig) {
      setCloudUser(null);
      setSyncStatus('unconfigured');
      return;
    }

    setSyncStatus('signed-out');
    const unsubscribe = subscribeAuthState(activeFirebaseConfig, (user) => {
      setCloudUser(user);
      if (user) {
        performFullSync(activeFirebaseConfig, user.uid);
      } else {
        setSyncStatus('signed-out');
      }
    });

    return () => unsubscribe();
  }, [activeFirebaseConfig, performFullSync]);

  // Debounced cloud push when local data updates while signed in
  const scheduleCloudPush = useCallback(
    (partial: {
      profile?: UserProfile;
      articles?: Article[];
      vocab?: Record<string, VocabEntry>;
      wordCache?: Record<string, WordAnalysis>;
    }) => {
      if (!activeFirebaseConfig || !cloudUser) return;
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      setSyncStatus('syncing');
      syncTimerRef.current = window.setTimeout(async () => {
        try {
          await pushCloudData(activeFirebaseConfig, cloudUser.uid, partial);
          setSyncStatus('synced');
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : '雲端寫入失敗');
        }
      }, 900);
    },
    [activeFirebaseConfig, cloudUser]
  );

  const updateSettings = (next: UserSettings) => {
    setSettings(next);
    storageService.saveSettings(next);
  };

  const updateProfile = (next: UserProfile) => {
    setProfile(next);
    storageService.saveProfile(next);
    scheduleCloudPush({ profile: next });
  };

  const activeArticle = useMemo(
    () => articles.find((a) => a.id === activeArticleId) ?? null,
    [articles, activeArticleId]
  );

  const dueWords = useMemo(() => getDueReviewWords(vocabMap), [vocabMap]);
  const levelMeta = useMemo(() => getVocabLevelMeta(profile.vocabLevel), [profile.vocabLevel]);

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
    const next = [{ ...article, updatedAt: Date.now() }, ...articles];
    setArticles(next);
    storageService.saveArticles(next);
    scheduleCloudPush({ articles: next });
    setActiveArticleId(article.id);
  };

  const handleDeleteArticle = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('確定要刪除這篇文章嗎？')) return;
    const next = articles.filter((a) => a.id !== id);
    setArticles(next);
    storageService.saveArticles(next);
    scheduleCloudPush({ articles: next });
  };

  const handleCompleteArticle = (article: Article, unlookedTargetCount: number) => {
    const nextArticles = articles.map((a) =>
      a.id === article.id ? { ...a, readCount: (a.readCount ?? 0) + 1, updatedAt: Date.now() } : a
    );
    setArticles(nextArticles);
    storageService.saveArticles(nextArticles);

    const nextProfile = adjustProfileOnArticleCompleted(
      profile,
      article.level,
      unlookedTargetCount
    );
    setProfile(nextProfile);
    storageService.saveProfile(nextProfile);
    scheduleCloudPush({ articles: nextArticles, profile: nextProfile });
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
      ...currentEntry,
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

    let nextProfile = profile;
    if (!forceRefresh) {
      nextProfile = adjustProfileOnLookup(profile, cleanKey);
      setProfile(nextProfile);
      storageService.saveProfile(nextProfile);
    }
    scheduleCloudPush({ vocab: nextVocab, profile: nextProfile });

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

      if (!fromCache) {
        scheduleCloudPush({ wordCache: storageService.getWordCache() });
      }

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
    const becameMastered = !existing.mastered;
    const nextVocab = {
      ...vocabMap,
      [wordKey]: { ...existing, mastered: becameMastered },
    };
    setVocabMap(nextVocab);
    storageService.saveVocab(nextVocab);

    const nextProfile = adjustProfileOnMastered(profile, wordKey, becameMastered);
    setProfile(nextProfile);
    storageService.saveProfile(nextProfile);
    scheduleCloudPush({ vocab: nextVocab, profile: nextProfile });
  };

  const handleRateReview = (wordKey: string, rating: ReviewRating) => {
    const existing = vocabMap[wordKey];
    if (!existing) return;
    const updated = calculateNextReview(existing, rating);
    const nextVocab = { ...vocabMap, [wordKey]: updated };
    setVocabMap(nextVocab);
    storageService.saveVocab(nextVocab);

    let nextProfile = profile;
    if (!existing.mastered && updated.mastered) {
      nextProfile = adjustProfileOnMastered(profile, wordKey, true);
      setProfile(nextProfile);
      storageService.saveProfile(nextProfile);
    }
    scheduleCloudPush({ vocab: nextVocab, profile: nextProfile });
  };

  const handleExportBackup = () => {
    const data = storageService.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eng-reader-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonText: string) => {
    const parsed = JSON.parse(jsonText);
    const restored = storageService.importBackup(parsed);
    setProfile(restored.profile);
    setArticles(restored.articles);
    setVocabMap(restored.vocab);
    scheduleCloudPush(restored);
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
          vocabLevel={profile.vocabLevel}
          apiKey={settings.geminiApiKey}
          onBack={() => setActiveArticleId(null)}
          onChangeMode={(mode: ReadingMode) => updateSettings({ ...settings, readingMode: mode })}
          onChangeFontSize={(fontSize) => updateSettings({ ...settings, fontSize })}
          onToggleDarkMode={() => updateSettings({ ...settings, darkMode: !settings.darkMode })}
          onWordClick={(w, s) => handleOpenWord(w, s, false)}
          onCompleteArticle={handleCompleteArticle}
          onBatchPrefetch={async (art, onProgress) => {
            const items = art.paragraphs.flatMap((p) =>
              (p.targetWords ?? []).map((w) => ({ word: w, sentence: p.en }))
            );
            const count = await batchLookupWordsWithGemini(
              items,
              settings.geminiApiKey,
              settings.geminiModel,
              (attempt, delayMs) => {
                onProgress(`AI 暫時忙碌，${delayMs / 1000} 秒後進行第 ${attempt} 次重試...`);
              }
            );
            if (count > 0) {
              scheduleCloudPush({ wordCache: storageService.getWordCache() });
            }
            return count;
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
                <p className="text-xs opacity-65">
                  智慧詞彙水位 · 9 維度查字 · SRS 複習與雲端同步
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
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

          {/* Compact Status Strip: Vocab Level + SRS + Cloud Sync */}
          <div
            className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              settings.darkMode
                ? 'bg-slate-900/70 border-slate-800'
                : 'bg-white border-stone-200 shadow-2xs'
            }`}
          >
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex items-center gap-1.5 hover:text-indigo-500 transition"
                title="調整詞彙水位"
              >
                <Gauge className="w-4 h-4 text-indigo-500" />
                <span>
                  詞彙水位：<strong>{profile.vocabLevel.toLocaleString()}</strong>（{levelMeta.cefr}）
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex items-center gap-1.5 hover:text-indigo-500 transition"
              >
                {cloudUser ? (
                  <Cloud className="w-4 h-4 text-emerald-500" />
                ) : (
                  <CloudOff className="w-4 h-4 opacity-50" />
                )}
                <span>
                  {cloudUser
                    ? syncStatus === 'syncing'
                      ? '雲端同步中...'
                      : `已同步 (${cloudUser.displayName || cloudUser.email})`
                    : '本機儲存（點此開啟雲端同步）'}
                </span>
              </button>
            </div>

            {dueWords.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReview(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 px-2.5 py-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:opacity-85"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                今日待複習 {dueWords.length} 字 →
              </button>
            )}
          </div>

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
              {dueWords.length > 0 && (
                <span
                  className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTab === 'vocab'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {dueWords.length}
                </span>
              )}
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
                        <span>
                          {art.paragraphs.length} 段
                          {art.readCount > 0 ? ` · 已讀 ${art.readCount} 次` : ''}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <VocabListView
              vocabMap={vocabMap}
              dueCount={dueWords.length}
              darkMode={settings.darkMode}
              onSelectWord={(w, s) => handleOpenWord(w, s, false)}
              onToggleMastered={handleToggleMastered}
              onStartReview={() => setShowReview(true)}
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
          profile={profile}
          cloudUser={cloudUser}
          syncStatus={syncStatus}
          syncError={syncError}
          onSave={(nextSettings, nextProfile) => {
            updateSettings(nextSettings);
            updateProfile(nextProfile);
          }}
          onGoogleSignIn={async (cfg) => {
            const nextSettings = { ...settings, firebaseConfig: cfg };
            updateSettings(nextSettings);
            const user = await signInWithGoogle(cfg);
            setCloudUser(user);
            await performFullSync(cfg, user.uid);
          }}
          onGoogleSignOut={async () => {
            await signOutGoogle();
            setCloudUser(null);
            setSyncStatus('signed-out');
          }}
          onSyncNow={async () => {
            if (activeFirebaseConfig && cloudUser) {
              await performFullSync(activeFirebaseConfig, cloudUser.uid);
            }
          }}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showReview && (
        <ReviewModal
          dueWords={dueWords}
          wordCache={storageService.getWordCache()}
          darkMode={settings.darkMode}
          onRate={handleRateReview}
          onClose={() => setShowReview(false)}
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
