import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Moon,
  Rows3,
  Sparkles,
  Sun,
  Volume2,
  Wand2,
} from 'lucide-react';
import { Article, ReadingMode, VocabEntry } from '../types';
import { ttsService } from '../services/ttsService';
import { getVocabLevelMeta, shouldPreHighlightWord } from '../utils/vocabLevel';

interface Props {
  article: Article;
  readingMode: ReadingMode;
  fontSize: 'sm' | 'md' | 'lg';
  darkMode: boolean;
  vocabMap: Record<string, VocabEntry>;
  vocabLevel: number;
  apiKey: string;
  onBack: () => void;
  onChangeMode: (mode: ReadingMode) => void;
  onChangeFontSize: (size: 'sm' | 'md' | 'lg') => void;
  onToggleDarkMode: () => void;
  onWordClick: (word: string, sentence: string) => void;
  onBatchPrefetch: (article: Article, onProgress: (msg: string) => void) => Promise<number>;
  onCompleteArticle: (article: Article, unlookedTargetCount: number) => void;
}

function extractSentenceForToken(paragraph: string, charIndex: number): string {
  const sentences = paragraph.match(/[^.!?]+[.!?]*/g) ?? [paragraph];
  let acc = 0;
  for (const s of sentences) {
    acc += s.length;
    if (charIndex < acc) {
      return s.trim();
    }
  }
  return paragraph.trim();
}

export const ReaderView: React.FC<Props> = ({
  article,
  readingMode,
  fontSize,
  darkMode,
  vocabMap,
  vocabLevel,
  apiKey,
  onBack,
  onChangeMode,
  onChangeFontSize,
  onToggleDarkMode,
  onWordClick,
  onBatchPrefetch,
  onCompleteArticle,
}) => {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [prefetching, setPrefetching] = useState(false);
  const [prefetchMsg, setPrefetchMsg] = useState('');
  const [aiSpeakingId, setAiSpeakingId] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState('');
  const [completedToast, setCompletedToast] = useState(false);

  const levelMeta = useMemo(() => getVocabLevelMeta(vocabLevel), [vocabLevel]);

  const handleBatchPrefetch = async () => {
    setPrefetching(true);
    setPrefetchMsg('正在批次預查本文標記生字...');
    try {
      const count = await onBatchPrefetch(article, setPrefetchMsg);
      setPrefetchMsg(
        count > 0
          ? `已完成預查 ${count} 個生字，點擊這些單字即可秒開！`
          : '本文標記生字皆已快取，點擊即可秒開！'
      );
    } catch (err) {
      setPrefetchMsg(err instanceof Error ? err.message : '批次預查失敗');
    } finally {
      setPrefetching(false);
    }
  };

  const handleAiSpeak = async (paragraphId: string, text: string) => {
    setTtsError('');
    setAiSpeakingId(paragraphId);
    try {
      await ttsService.speakWithGeminiAI(text, apiKey);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'AI 朗讀失敗');
    } finally {
      setAiSpeakingId(null);
    }
  };

  const handleMarkCompleted = () => {
    const allTargets = new Set<string>();
    for (const p of article.paragraphs) {
      for (const w of p.targetWords ?? []) {
        allTargets.add(w.toLowerCase());
      }
    }
    let unlookedCount = 0;
    for (const w of allTargets) {
      if (!vocabMap[w]) unlookedCount++;
    }
    onCompleteArticle(article, unlookedCount);
    setCompletedToast(true);
    setTimeout(() => setCompletedToast(false), 3500);
  };

  const toggleParagraphZh = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const textSizeClass = useMemo(() => {
    if (fontSize === 'sm') return 'text-base leading-relaxed';
    if (fontSize === 'lg') return 'text-xl leading-loose';
    return 'text-lg leading-relaxed';
  }, [fontSize]);

  const renderClickableEnglish = (text: string, targetWords: string[] = []) => {
    const targetSet = new Set(targetWords.map((w) => w.toLowerCase()));
    const parts = text.split(/([A-Za-z][A-Za-z'-]*)/g);
    let offset = 0;

    return parts.map((part, idx) => {
      const currentOffset = offset;
      offset += part.length;

      if (!/^[A-Za-z][A-Za-z'-]*$/.test(part)) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }

      const lower = part.toLowerCase();
      const vocab = vocabMap[lower];
      const isMastered = vocab?.mastered;
      const isSaved = Boolean(vocab && !isMastered);
      const isPreHighlighted = shouldPreHighlightWord(part, vocabLevel, targetSet, vocabMap);

      let highlightCls = 'hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300';
      if (isSaved) {
        highlightCls =
          'bg-amber-200/60 dark:bg-amber-500/25 underline decoration-amber-500 decoration-dotted underline-offset-4';
      } else if (isPreHighlighted) {
        highlightCls =
          'underline decoration-indigo-400/75 decoration-dashed underline-offset-4 hover:bg-indigo-500/15';
      }

      return (
        <span
          key={idx}
          onClick={() => onWordClick(part, extractSentenceForToken(text, currentOffset))}
          className={`cursor-pointer rounded px-0.5 transition-colors ${highlightCls}`}
        >
          {part}
        </span>
      );
    });
  };

  const levelColor: Record<string, string> = {
    B1: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    B2: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
    C1: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300',
    C2: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
  };

  return (
    <div className="min-h-screen pb-16">
      {/* Sticky Toolbar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          darkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-stone-50/90 border-stone-200'
        }`}
      >
        <div className="mx-auto max-w-5xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              ttsService.stop();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="w-4 h-4" />
            返回書庫
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {/* 閱讀模式 */}
            <div className="flex rounded-xl bg-stone-200/70 dark:bg-slate-800 p-0.5 text-xs">
              {[
                { id: 'en-only' as const, label: '純英文', icon: Eye },
                { id: 'stacked' as const, label: '上下對照', icon: Rows3 },
                { id: 'side-by-side' as const, label: '左右並排', icon: Columns2 },
              ].map((m) => {
                const Icon = m.icon;
                const active = readingMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMode(m.id)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition ${
                      active
                        ? 'bg-white dark:bg-slate-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 字體大小 */}
            <div className="flex rounded-xl bg-stone-200/70 dark:bg-slate-800 p-0.5 text-xs">
              {(['sm', 'md', 'lg'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeFontSize(sz)}
                  className={`rounded-lg px-2 py-1 font-medium ${
                    fontSize === sz ? 'bg-white dark:bg-slate-700 shadow-xs' : 'opacity-65'
                  }`}
                >
                  {sz === 'sm' ? '小' : sz === 'md' ? '中' : '大'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="rounded-xl p-2 hover:bg-black/5 dark:hover:bg-white/10"
              title="切換深淺色"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Article Header */}
      <main className={`mx-auto px-4 pt-8 ${readingMode === 'side-by-side' ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <div className="mb-8 space-y-3 border-b border-stone-200 dark:border-slate-800 pb-6">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className={`rounded-md px-2 py-0.5 font-semibold ${levelColor[article.level] || ''}`}>
              {article.level}
            </span>
            <span className="rounded-md bg-stone-200/80 dark:bg-slate-800 px-2 py-0.5">
              {article.category}
            </span>
            <span className="opacity-60">{article.date}</span>
            {article.source && <span className="opacity-60">· {article.source}</span>}
            {article.readCount > 0 && (
              <span className="rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5">
                已讀 {article.readCount} 次
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-serif-reader leading-tight">
            {article.title}
          </h1>
          <p className="text-xs opacity-65">
            依您的個人詞彙水位（約 {vocabLevel.toLocaleString()} 字 · {levelMeta.cefr}）智慧預標虛線生字；黃底為學習中單字，點擊任意單字可查 9 維度解析。
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleBatchPrefetch}
              disabled={prefetching}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-50"
            >
              {prefetching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {prefetching ? '預查中...' : '1 次請求預查本文標記生字（省額度）'}
            </button>
            {prefetchMsg && <span className="text-xs opacity-75">{prefetchMsg}</span>}
          </div>
          {ttsError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              {ttsError}
            </div>
          )}
        </div>

        {/* Paragraphs */}
        <div className="space-y-6">
          {article.paragraphs.map((p) => {
            const showZh =
              readingMode === 'stacked' ||
              readingMode === 'side-by-side' ||
              Boolean(revealedIds[p.id]);

            return (
              <section
                key={p.id}
                className={`rounded-2xl border p-4 sm:p-5 transition ${
                  darkMode
                    ? 'bg-slate-900/60 border-slate-800'
                    : 'bg-white border-stone-200/80 shadow-2xs'
                }`}
              >
                <div
                  className={
                    readingMode === 'side-by-side'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-5 items-start'
                      : 'space-y-3'
                  }
                >
                  {/* English */}
                  <div className={`font-serif-reader ${textSizeClass}`}>
                    {renderClickableEnglish(p.en, p.targetWords)}
                  </div>

                  {/* Chinese */}
                  {showZh && p.zh && (
                    <div
                      className={`text-sm sm:text-base leading-relaxed opacity-85 ${
                        readingMode === 'side-by-side'
                          ? 'md:border-l md:border-stone-200 md:dark:border-slate-800 md:pl-5'
                          : 'border-t border-stone-200/80 dark:border-slate-800 pt-3'
                      }`}
                    >
                      {p.zh}
                    </div>
                  )}
                </div>

                {/* Paragraph Actions */}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-3 text-xs opacity-75">
                  <button
                    type="button"
                    onClick={() => ttsService.speak(p.en)}
                    className="inline-flex items-center gap-1 hover:text-indigo-500 transition"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    朗讀本段
                  </button>

                  <button
                    type="button"
                    disabled={aiSpeakingId === p.id}
                    onClick={() => handleAiSpeak(p.id, p.en)}
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 hover:underline disabled:opacity-50"
                    title="呼叫 Gemini AI 自然語音朗讀並快取"
                  >
                    {aiSpeakingId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    {aiSpeakingId === p.id ? '生成語音中...' : 'AI 朗讀'}
                  </button>

                  {readingMode === 'en-only' && p.zh && (
                    <button
                      type="button"
                      onClick={() => toggleParagraphZh(p.id)}
                      className="inline-flex items-center gap-1 hover:text-indigo-500 transition"
                    >
                      {revealedIds[p.id] ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 隱藏中文
                        </>
                      ) : (
                        <>
                          <Languages className="w-3.5 h-3.5" /> 顯示中文
                        </>
                      )}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {/* Complete Article & Update Vocab Level */}
        <div
          className={`mt-10 rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-stone-200'
          }`}
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold">讀完這篇文章了嗎？</div>
            <p className="text-xs opacity-65">
              標記完成後，系統會依您未點查的生字比例自動拉高個人詞彙水位，未來只標真正可能卡關的字。
            </p>
          </div>
          <button
            type="button"
            onClick={handleMarkCompleted}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="w-4 h-4" />
            {completedToast ? '已更新詞彙水位！' : '完成本文閱讀'}
          </button>
        </div>
      </main>
    </div>
  );
};
