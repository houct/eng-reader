import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  GraduationCap,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { VocabEntry, WordAnalysis } from '../types';
import { ReviewRating } from '../utils/srs';
import { ttsService } from '../services/ttsService';

interface Props {
  dueWords: VocabEntry[];
  wordCache: Record<string, WordAnalysis>;
  darkMode: boolean;
  onRate: (wordKey: string, rating: ReviewRating) => void;
  onClose: () => void;
}

type QuizMode = 'flashcard' | 'cloze';

function maskWordInSentence(sentence: string, word: string): string {
  if (!sentence || !word) return sentence;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}[a-zA-Z]*\\b`, 'gi');
  return sentence.replace(regex, '________');
}

export const ReviewModal: React.FC<Props> = ({
  dueWords,
  wordCache,
  darkMode,
  onRate,
  onClose,
}) => {
  // 鎖定本次複習佇列，避免評分後陣列索引跳動
  const [queue, setQueue] = useState<VocabEntry[]>(() => dueWords.slice(0, 20));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [quizMode, setQuizMode] = useState<QuizMode>('flashcard');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [reviewedCount, setReviewedCount] = useState(0);

  const current = queue[currentIndex];
  const analysis = useMemo(
    () => (current ? wordCache[current.word.toLowerCase()] : undefined),
    [current, wordCache]
  );

  const handleSelectRating = (rating: ReviewRating) => {
    if (!current) return;
    onRate(current.word, rating);
    setReviewedCount((c) => c + 1);

    if (rating === 'again') {
      // 忘記的字放回本輪尾端再練一次
      setQueue((prev) => [...prev, current]);
    }
    setCurrentIndex((i) => i + 1);
    setRevealed(false);
    setTypedAnswer('');
  };

  const cardBg = darkMode
    ? 'bg-slate-900 text-slate-100 border-slate-700'
    : 'bg-white text-stone-900 border-stone-200';

  const isDone = !current;
  const isClozeMatch =
    typedAnswer.trim().toLowerCase() === (current?.word.toLowerCase() ?? '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden ${cardBg}`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-inherit px-5 py-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-bold">間隔重複複習（SRS）</h2>
            {!isDone && (
              <span className="rounded-full bg-indigo-100 dark:bg-indigo-950 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {Math.min(currentIndex + 1, queue.length)} / {queue.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!isDone && (
              <div className="flex rounded-lg bg-stone-200/70 dark:bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setQuizMode('flashcard');
                    setRevealed(false);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    quizMode === 'flashcard'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'opacity-70'
                  }`}
                >
                  翻卡回憶
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizMode('cloze');
                    setRevealed(false);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    quizMode === 'cloze'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'opacity-70'
                  }`}
                >
                  語境填空
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 hover:bg-black/10 dark:hover:bg-white/10"
              aria-label="關閉"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          {isDone ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold">本輪複習完成！</h3>
              <p className="text-sm opacity-70">
                共完成 {reviewedCount} 次回憶練習，系統已自動排程下次複習時間。
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                返回生字本
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Front of Card */}
              <div
                className={`rounded-2xl border p-5 space-y-3 ${
                  darkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-stone-50 border-stone-200'
                }`}
              >
                {quizMode === 'flashcard' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-3xl font-bold tracking-tight">{current.word}</div>
                        {analysis?.phonetic && (
                          <div className="text-sm font-mono opacity-65 mt-0.5">{analysis.phonetic}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => ttsService.speak(current.word)}
                        className="rounded-full p-2.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 hover:opacity-85"
                        title="發音"
                      >
                        <Volume2 className="w-5 h-5" />
                      </button>
                    </div>
                    {current.exampleSentence && (
                      <p className="text-sm font-serif-reader leading-relaxed opacity-85 border-t border-inherit pt-3">
                        “{current.exampleSentence}”
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="text-xs font-medium uppercase tracking-wider opacity-60">
                      依語境填入單字（提示：{current.word[0]}... 共 {current.word.length} 字母）
                    </div>
                    <p className="text-base font-serif-reader leading-relaxed">
                      “{maskWordInSentence(current.exampleSentence || current.word, current.word)}”
                    </p>
                    {analysis?.zhMeaning && (
                      <div className="text-xs opacity-75">中文線索：{analysis.zhMeaning}</div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setRevealed(true);
                        }}
                        placeholder="輸入單字拼法後按 Enter..."
                        className={`flex-1 rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                          darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-100'
                            : 'bg-white border-stone-300 text-stone-900'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setRevealed(true)}
                        className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        核對
                      </button>
                    </div>
                  </>
                )}

                <div className="text-xs opacity-50 flex items-center justify-between pt-1">
                  <span>來源：{current.articleTitle}</span>
                  <span>已查 {current.lookupCount} 次</span>
                </div>
              </div>

              {/* Back of Card */}
              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700 flex items-center justify-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  顯示解答與解析
                </button>
              ) : (
                <div className="space-y-4">
                  <div
                    className={`rounded-2xl border p-4 space-y-2.5 text-sm ${
                      darkMode ? 'bg-slate-800/40 border-slate-700' : 'bg-indigo-50/40 border-indigo-200'
                    }`}
                  >
                    {quizMode === 'cloze' && (
                      <div className="flex items-center justify-between pb-2 border-b border-inherit">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-indigo-600 dark:text-indigo-300">
                            {current.word}
                          </span>
                          {typedAnswer.trim() && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                isClozeMatch
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              }`}
                            >
                              {isClozeMatch ? '拼寫正確！' : `你輸入：${typedAnswer}`}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => ttsService.speak(current.word)}
                          className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {analysis ? (
                      <>
                        <div className="flex items-center gap-2 flex-wrap">
                          {analysis.partOfSpeech && (
                            <span className="rounded-md bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                              {analysis.partOfSpeech}
                            </span>
                          )}
                          <span className="font-semibold">{analysis.zhMeaning}</span>
                        </div>
                        {analysis.enMeaning && <p className="text-xs opacity-80">{analysis.enMeaning}</p>}
                        {analysis.etymology && (
                          <p className="text-xs opacity-75">
                            <span className="font-medium">詞源：</span>
                            {analysis.etymology}
                          </p>
                        )}
                        {analysis.casualAlternatives.length > 0 && (
                          <p className="text-xs opacity-75">
                            <span className="font-medium">口語替代：</span>
                            {analysis.casualAlternatives.join(' / ')}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs opacity-70 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        此單字尚未有本機解析快取，可回生字本點選單字載入 9 維度解析。
                      </p>
                    )}
                  </div>

                  {/* SM-2 Rating Buttons */}
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleSelectRating('again')}
                      className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 py-2.5 font-medium hover:opacity-90 flex flex-col items-center gap-0.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>忘記</span>
                      <span className="text-[10px] opacity-70">本輪重來</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectRating('hard')}
                      className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 py-2.5 font-medium hover:opacity-90 flex flex-col items-center gap-0.5"
                    >
                      <span>模糊</span>
                      <span className="text-[10px] opacity-70">縮短間隔</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectRating('good')}
                      className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 py-2.5 font-medium hover:opacity-90 flex flex-col items-center gap-0.5"
                    >
                      <span>記得</span>
                      <span className="text-[10px] opacity-70">標準間隔</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectRating('easy')}
                      className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 py-2.5 font-medium hover:opacity-90 flex flex-col items-center gap-0.5"
                    >
                      <span>秒答</span>
                      <span className="text-[10px] opacity-70">拉長間隔</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
