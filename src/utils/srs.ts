import { VocabEntry } from '../types';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * SM-2 間隔重複演算法（類 Anki）
 * - again: 重置進度，10 分鐘後再複習（或當天重新出現）
 * - hard:  縮短成長倍率、降低 easeFactor
 * - good:  標準間隔成長（1 天 -> 6 天 -> interval * EF）
 * - easy:  加速成長、提高 easeFactor；累積達 4 次且間隔 >= 21 天自動標記已熟記
 */
export function calculateNextReview(entry: VocabEntry, rating: ReviewRating): VocabEntry {
  const now = Date.now();
  const prevEF = entry.easeFactor ?? 2.5;
  const prevInterval = entry.intervalDays ?? 0;
  const prevReps = entry.repetitions ?? 0;

  let nextEF = prevEF;
  let nextInterval = prevInterval;
  let nextReps = prevReps;
  let nextReviewAt = now;
  let mastered = entry.mastered;

  if (rating === 'again') {
    nextReps = 0;
    nextInterval = 0;
    nextEF = Math.max(1.3, prevEF - 0.2);
    nextReviewAt = now + 10 * 60 * 1000; // 10 分鐘後
    mastered = false;
  } else if (rating === 'hard') {
    nextReps = Math.max(1, prevReps);
    nextInterval = prevInterval <= 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    nextEF = Math.max(1.3, prevEF - 0.15);
    nextReviewAt = now + nextInterval * DAY_MS;
  } else if (rating === 'good') {
    nextReps = prevReps + 1;
    if (nextReps === 1) {
      nextInterval = 1;
    } else if (nextReps === 2) {
      nextInterval = 6;
    } else {
      nextInterval = Math.max(1, Math.round(prevInterval * prevEF));
    }
    nextReviewAt = now + nextInterval * DAY_MS;
    if (nextReps >= 4 && nextInterval >= 21) {
      mastered = true;
    }
  } else {
    // easy
    nextReps = prevReps + 1;
    nextEF = Math.min(3.0, prevEF + 0.15);
    if (nextReps === 1) {
      nextInterval = 4;
    } else if (nextReps === 2) {
      nextInterval = 10;
    } else {
      nextInterval = Math.max(2, Math.round(prevInterval * nextEF * 1.3));
    }
    nextReviewAt = now + nextInterval * DAY_MS;
    if (nextReps >= 3 && nextInterval >= 14) {
      mastered = true;
    }
  }

  return {
    ...entry,
    easeFactor: Number(nextEF.toFixed(2)),
    intervalDays: nextInterval,
    repetitions: nextReps,
    nextReviewAt,
    lastReviewedAt: now,
    mastered,
  };
}

/** 取得目前到期需要複習的單字清單（排除已熟記，依到期時間與查詢次數排序） */
export function getDueReviewWords(vocabMap: Record<string, VocabEntry>, now = Date.now()): VocabEntry[] {
  return Object.values(vocabMap)
    .filter((entry) => {
      if (entry.mastered) return false;
      if (!entry.nextReviewAt) return true; // 尚未排程的新生字立即納入複習
      return entry.nextReviewAt <= now;
    })
    .sort((a, b) => {
      const aDue = a.nextReviewAt ?? 0;
      const bDue = b.nextReviewAt ?? 0;
      if (aDue !== bDue) return aDue - bDue;
      return b.lookupCount - a.lookupCount;
    });
}

/** 格式化下次複習時間顯示 */
export function formatNextReviewLabel(nextReviewAt?: number): string {
  if (!nextReviewAt) return '今日待複習';
  const diffMs = nextReviewAt - Date.now();
  if (diffMs <= 0) return '今日待複習';
  const hours = Math.round(diffMs / (60 * 60 * 1000));
  if (hours < 24) return `${Math.max(1, hours)} 小時後`;
  const days = Math.round(diffMs / DAY_MS);
  return `${days} 天後`;
}
