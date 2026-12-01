import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, GraduationCap, Search, Volume2 } from 'lucide-react';
import { VocabEntry } from '../types';
import { ttsService } from '../services/ttsService';
import { formatNextReviewLabel } from '../utils/srs';

interface Props {
  vocabMap: Record<string, VocabEntry>;
  dueCount: number;
  darkMode: boolean;
  onSelectWord: (word: string, sentence: string) => void;
  onToggleMastered: (word: string) => void;
  onStartReview: () => void;
}

export const VocabListView: React.FC<Props> = ({
  vocabMap,
  dueCount,
  darkMode,
  onSelectWord,
  onToggleMastered,
  onStartReview,
}) => {
  const [filter, setFilter] = useState<'learning' | 'mastered' | 'all'>('learning');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    return Object.values(vocabMap)
      .filter((entry) => {
        if (filter === 'learning' && entry.mastered) return false;
        if (filter === 'mastered' && !entry.mastered) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            entry.word.toLowerCase().includes(q) ||
            entry.exampleSentence.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.lastLookedUpAt - a.lastLookedUpAt);
  }, [vocabMap, filter, query]);

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800'
    : 'bg-white border-stone-200 shadow-2xs';

  return (
    <div className="space-y-4">
      {/* SRS Review Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          darkMode
            ? 'bg-indigo-950/35 border-indigo-900/70'
            : 'bg-indigo-50/70 border-indigo-200/80'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-600 p-2.5 text-white">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold">
              間隔重複複習（SRS）· 今日待複習 {dueCount} 個單字
            </div>
            <div className="text-xs opacity-70">
              支援「翻卡回憶」與「原句語境填空」，依記憶曲線自動排程下次複習時間。
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={dueCount === 0}
          onClick={onStartReview}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {dueCount > 0 ? `開始今日複習 (${dueCount})` : '今日已全部複習完成'}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-stone-200/70 dark:bg-slate-800 p-1 text-xs">
          {[
            { id: 'learning' as const, label: '學習中' },
            { id: 'mastered' as const, label: '已熟記' },
            { id: 'all' as const, label: '全部' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                filter === t.id
                  ? 'bg-white dark:bg-slate-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋單字或例句..."
            className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
              darkMode
                ? 'bg-slate-900 border-slate-800 text-slate-100'
                : 'bg-white border-stone-200 text-stone-900'
            }`}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <div className={`rounded-2xl border p-10 text-center text-sm opacity-65 ${cardCls}`}>
          目前沒有符合條件的單字紀錄。閱讀文章時點擊任何英文單字，就會自動收錄到這裡！
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((entry) => (
            <div
              key={entry.word}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${cardCls}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectWord(entry.word, entry.exampleSentence)}
                      className="text-lg font-bold hover:text-indigo-500 transition text-left"
                    >
                      {entry.word}
                    </button>
                    <button
                      type="button"
                      onClick={() => ttsService.speak(entry.word)}
                      className="rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10 opacity-70"
                      title="朗讀"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs opacity-65">
                    <span>查 {entry.lookupCount} 次</span>
                    {!entry.mastered && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-stone-100 dark:bg-slate-800 px-1.5 py-0.5">
                        <Clock className="w-3 h-3" />
                        {formatNextReviewLabel(entry.nextReviewAt)}
                      </span>
                    )}
                  </div>
                </div>

                {entry.exampleSentence && (
                  <p className="mt-2 text-xs leading-relaxed opacity-80 italic line-clamp-2">
                    {entry.exampleSentence}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-inherit text-xs">
                <span className="opacity-55 truncate max-w-[60%]">{entry.articleTitle}</span>
                <button
                  type="button"
                  onClick={() => onToggleMastered(entry.word)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                    entry.mastered
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                      : 'bg-stone-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {entry.mastered ? '已熟記' : '標記熟記'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
