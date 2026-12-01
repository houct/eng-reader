import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { VocabEntry, WordAnalysis } from '../types';
import { ttsService } from '../services/ttsService';

interface Props {
  word: string;
  sentence: string;
  analysis: WordAnalysis | null;
  fromCache: boolean;
  loading: boolean;
  statusMsg: string;
  error: string;
  vocabEntry?: VocabEntry;
  darkMode: boolean;
  onClose: () => void;
  onToggleMastered: (word: string) => void;
  onRefreshWord: (word: string, sentence: string) => void;
}

export const WordDrawer: React.FC<Props> = ({
  word,
  sentence,
  analysis,
  fromCache,
  loading,
  statusMsg,
  error,
  vocabEntry,
  darkMode,
  onClose,
  onToggleMastered,
  onRefreshWord,
}) => {
  const panelCls = darkMode
    ? 'bg-slate-900 text-slate-100 border-slate-700'
    : 'bg-white text-stone-900 border-stone-200';

  const sectionCls = darkMode
    ? 'bg-slate-800/70 border-slate-700/80'
    : 'bg-stone-50 border-stone-200/80';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]" onClick={onClose}>
      <div
        className={`w-full sm:max-w-md h-full border-l shadow-2xl flex flex-col ${panelCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-inherit px-5 py-4 gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-2xl font-bold tracking-tight">{analysis?.lemma || word}</h3>
              {analysis?.phonetic && (
                <span className="text-sm font-mono opacity-70">{analysis.phonetic}</span>
              )}
              <button
                type="button"
                onClick={() => ttsService.speak(analysis?.lemma || word)}
                className="rounded-full p-1.5 bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300 hover:opacity-80"
                title="朗讀單字"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs opacity-70 flex-wrap">
              {analysis?.partOfSpeech && (
                <span className="rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 font-medium">
                  {analysis.partOfSpeech}
                </span>
              )}
              {fromCache && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 px-2 py-0.5">
                  <Zap className="w-3 h-3" /> 快取秒開
                </span>
              )}
              {vocabEntry && (
                <span>已查詢 {vocabEntry.lookupCount} 次</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-black/10 dark:hover:bg-white/10"
            aria-label="關閉單字解析"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 gap-3 opacity-80">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
              <p className="text-xs text-center">{statusMsg || 'AI 正在進行 9 維度深度解析...'}</p>
            </div>
          )}

          {error && !loading && (
            <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/50 dark:border-red-800 p-4 text-red-700 dark:text-red-300 space-y-2">
              <p>{error}</p>
            </div>
          )}

          {analysis && !loading && (
            <>
              {/* 1 & 2: 中義與英義 */}
              <div className={`rounded-xl border p-4 space-y-2 ${sectionCls}`}>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-60">中文釋義（語境優先）</span>
                  <p className="mt-1 text-base font-semibold leading-snug">{analysis.zhMeaning}</p>
                </div>
                <div className="pt-2 border-t border-inherit">
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-60">英文釋義</span>
                  <p className="mt-1 leading-relaxed opacity-90">{analysis.enMeaning}</p>
                </div>
                {analysis.contextNote && (
                  <div className="pt-2 border-t border-inherit">
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-60">語境搭配</span>
                    <p className="mt-1 text-xs leading-relaxed opacity-85">{analysis.contextNote}</p>
                  </div>
                )}
              </div>

              {/* 原文例句 */}
              {sentence && (
                <div className={`rounded-xl border p-3.5 ${sectionCls}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold opacity-60 flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" /> 原文例句
                    </span>
                    <button
                      type="button"
                      onClick={() => ttsService.speak(sentence)}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> 朗讀例句
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed italic opacity-90">{sentence}</p>
                </div>
              )}

              {/* 美式頻率 & 口語替代 */}
              <div className={`rounded-xl border p-4 space-y-3 ${sectionCls}`}>
                <div>
                  <span className="text-xs font-semibold opacity-60">美國語境使用頻率</span>
                  <p className="mt-1 font-medium">{analysis.usFrequency || '未提供'}</p>
                </div>
                {analysis.casualAlternatives.length > 0 && (
                  <div className="pt-2 border-t border-inherit">
                    <span className="text-xs font-semibold opacity-60">更口語的美式替代說法</span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {analysis.casualAlternatives.map((alt, i) => (
                        <span
                          key={i}
                          className="rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 px-2.5 py-1 text-xs font-medium"
                        >
                          {alt}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 衍生詞、同義詞、反義詞 */}
              <div className={`rounded-xl border p-4 space-y-3 ${sectionCls}`}>
                {analysis.derivatives.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold opacity-60">衍生詞</span>
                    <ul className="mt-1 space-y-1 text-xs">
                      {analysis.derivatives.map((d, i) => (
                        <li key={i} className="leading-relaxed">• {d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {analysis.synonyms.length > 0 && (
                  <div className="pt-2 border-t border-inherit">
                    <span className="text-xs font-semibold opacity-60">同義詞</span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {analysis.synonyms.map((s, i) => (
                        <span key={i} className="rounded-md bg-black/5 dark:bg-white/10 px-2 py-0.5 text-xs">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {analysis.antonyms.length > 0 && (
                  <div className="pt-2 border-t border-inherit">
                    <span className="text-xs font-semibold opacity-60">反義詞</span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {analysis.antonyms.map((a, i) => (
                        <span key={i} className="rounded-md bg-black/5 dark:bg-white/10 px-2 py-0.5 text-xs">
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 詞源與字根拆解 */}
              {analysis.etymology && (
                <div className={`rounded-xl border p-4 ${sectionCls}`}>
                  <span className="text-xs font-semibold opacity-60">詞源與字根拆解</span>
                  <p className="mt-1 text-xs leading-relaxed opacity-90">{analysis.etymology}</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t border-inherit px-5 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onRefreshWord(word, sentence)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新解析
          </button>

          {vocabEntry && (
            <button
              type="button"
              onClick={() => onToggleMastered(vocabEntry.word)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                vocabEntry.mastered
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-stone-200 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {vocabEntry.mastered ? '已熟記（點擊取消）' : '標記為已熟記'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
