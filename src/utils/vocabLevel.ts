import { CEFRLevel, UserProfile, VocabEntry } from '../types';

export const MIN_VOCAB_LEVEL = 1000;
export const MAX_VOCAB_LEVEL = 15000;
export const DEFAULT_VOCAB_LEVEL = 3500;

export const DEFAULT_PROFILE: UserProfile = {
  vocabLevel: DEFAULT_VOCAB_LEVEL,
  articlesCompleted: 0,
  totalLookups: 0,
  updatedAt: Date.now(),
};

/**
 * 核心高頻美式英文基礎字（約前 1000~2000 常用詞與功能詞）
 * 這些字在一般閱讀中不會被當作進階生字預標。
 */
const CORE_COMMON_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with',
  'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her',
  'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up',
  'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like', 'time',
  'no', 'just', 'him', 'know', 'take', 'people', 'into', 'year', 'your', 'good', 'some', 'could',
  'them', 'see', 'other', 'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think',
  'also', 'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even',
  'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us', 'is', 'are', 'was',
  'were', 'been', 'being', 'has', 'had', 'does', 'did', 'done', 'having', 'going', 'said', 'made',
  'many', 'much', 'more', 'very', 'still', 'where', 'here', 'why', 'while', 'both', 'each', 'few',
  'such', 'own', 'same', 'too', 'should', 'must', 'may', 'might', 'shall', 'need', 'keep', 'let',
  'begin', 'seem', 'help', 'talk', 'turn', 'start', 'show', 'hear', 'play', 'run', 'move', 'live',
  'believe', 'hold', 'bring', 'happen', 'write', 'provide', 'sit', 'stand', 'lose', 'pay', 'meet',
  'include', 'continue', 'set', 'learn', 'change', 'lead', 'understand', 'watch', 'follow', 'stop',
  'create', 'speak', 'read', 'allow', 'add', 'spend', 'grow', 'open', 'walk', 'win', 'offer',
  'remember', 'love', 'consider', 'appear', 'buy', 'wait', 'serve', 'die', 'send', 'expect',
  'build', 'stay', 'fall', 'cut', 'reach', 'kill', 'remain', 'suggest', 'raise', 'pass', 'sell',
  'require', 'report', 'decide', 'pull', 'find', 'tell', 'ask', 'feel', 'try', 'leave', 'call',
  'world', 'life', 'hand', 'part', 'child', 'eye', 'woman', 'place', 'week', 'case', 'point',
  'government', 'company', 'number', 'group', 'problem', 'fact', 'home', 'water', 'room', 'mother',
  'area', 'money', 'story', 'month', 'lot', 'right', 'study', 'book', 'word', 'business', 'issue',
  'side', 'kind', 'head', 'house', 'service', 'friend', 'father', 'power', 'hour', 'game', 'line',
  'end', 'member', 'law', 'car', 'city', 'community', 'name', 'president', 'team', 'minute', 'idea',
  'kid', 'body', 'information', 'nothing', 'ago', 'social', 'public', 'system', 'program', 'question',
  'night', 'school', 'state', 'family', 'student', 'country', 'market', 'data', 'news', 'today',
  'human', 'local', 'national', 'global', 'modern', 'major', 'simple', 'clear', 'strong', 'short',
  'long', 'small', 'large', 'high', 'low', 'early', 'late', 'young', 'old', 'great', 'little',
  'real', 'best', 'better', 'sure', 'true', 'full', 'free', 'hard', 'easy', 'fast', 'slow',
  'around', 'through', 'between', 'under', 'again', 'never', 'always', 'often', 'sometimes',
  'already', 'however', 'though', 'although', 'since', 'until', 'during', 'before', 'without',
  'within', 'against', 'across', 'behind', 'beyond', 'toward', 'towards', 'almost', 'enough',
  'rather', 'quite', 'actually', 'really', 'simply', 'quickly', 'slowly', 'usually', 'especially',
  'recently', 'finally', 'probably', 'certainly', 'clearly', 'directly', 'nearly', 'simply',
  'years', 'times', 'days', 'things', 'thing', 'ways', 'people', 'making', 'taking', 'getting',
  'working', 'looking', 'using', 'reading', 'writing', 'learning', 'thinking', 'saying', 'telling',
  'found', 'known', 'shown', 'given', 'taken', 'built', 'spent', 'grown', 'become', 'became',
  'becomes', 'becoming', 'rather', 'either', 'neither', 'whether', 'whose', 'whom', 'myself',
  'yourself', 'himself', 'herself', 'itself', 'ourselves', 'themselves', 'someone', 'anyone',
  'everyone', 'nobody', 'something', 'anything', 'everything', 'nothing', 'somewhere', 'anywhere',
  'everywhere', 'another', 'others', 'second', 'third', 'fourth', 'fifth', 'hundred', 'thousand',
  'million', 'billion', 'percent', 'level', 'order', 'force', 'sense', 'form', 'value', 'voice',
  'price', 'paper', 'space', 'media', 'phone', 'email', 'video', 'music', 'movie', 'radio',
  'health', 'heart', 'brain', 'mind', 'table', 'chair', 'light', 'sound', 'color', 'green',
  'black', 'white', 'blue', 'red', 'brown', 'yellow', 'happy', 'sorry', 'ready', 'wrong', 'whole',
  'human', 'child', 'children', 'women', 'men', 'man', 'boy', 'girl', 'person', 'friends',
]);

/** 常見學術／拉丁／希臘高階詞綴，用來輔助估算單字詞頻難度 */
const ADVANCED_AFFIX_PATTERNS = [
  /^(anti|auto|bio|circum|contra|counter|de|dis|dys|epi|eu|extra|hetero|homo|hyper|hypo|infra|inter|intra|macro|mal|meta|micro|mis|mono|multi|neo|omni|ortho|para|peri|poly|post|pre|proto|pseudo|quasi|retro|semi|sub|super|supra|syn|sym|tele|trans|ultra)/,
  /(ability|ibility|acious|alize|ance|ancy|arian|ation|ative|cracy|crat|ectomy|ence|ency|escent|fication|genic|graphy|ician|icity|ification|ious|ism|ist|istic|ition|itive|itude|ization|ize|logy|ment|metry|morph|nomy|ology|osis|pathy|phile|phobia|phone|scopy|ship|sion|tion|tude|uous)$/,
];

/**
 * 估算單一英文單字的詞頻排名難度（1000 ~ 14000）
 * 數值越高代表越罕見、越進階。
 */
export function estimateWordDifficulty(rawWord: string): number {
  const w = rawWord.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
  if (!w || w.length <= 3) return 800;
  if (CORE_COMMON_WORDS.has(w)) return 1200;

  // 去除常見規則詞尾做基礎字檢查
  const stripped = w
    .replace(/(ies)$/, 'y')
    .replace(/(ing|ed|es|ly|er|est|s)$/, '');
  if (stripped.length >= 3 && CORE_COMMON_WORDS.has(stripped)) {
    return 1800;
  }

  let score = 2600;

  // 字長加權
  if (w.length >= 6) score += 900;
  if (w.length >= 8) score += 1300;
  if (w.length >= 10) score += 1600;
  if (w.length >= 12) score += 1400;

  // 連字號複合詞或罕見字母（q, x, z, j, v）
  if (w.includes('-')) score += 800;
  if (/[qxz]/.test(w)) score += 900;

  // 學術詞綴加權
  for (const pattern of ADVANCED_AFFIX_PATTERNS) {
    if (pattern.test(w)) {
      score += 1100;
    }
  }

  return Math.min(14000, Math.max(1200, score));
}

export function clampVocabLevel(level: number): number {
  return Math.round(Math.min(MAX_VOCAB_LEVEL, Math.max(MIN_VOCAB_LEVEL, level)));
}

/** 依詞彙水位估算對應 CEFR 等級與說明 */
export function getVocabLevelMeta(vocabLevel: number): {
  cefr: CEFRLevel;
  label: string;
  description: string;
} {
  if (vocabLevel < 3200) {
    return {
      cefr: 'B1',
      label: '進階基礎 (B1)',
      description: '會預標多數中高階與新聞常見詞彙',
    };
  }
  if (vocabLevel < 5500) {
    return {
      cefr: 'B2',
      label: '中高級 (B2)',
      description: '聚焦雜誌評論、專題與高階職場詞彙',
    };
  }
  if (vocabLevel < 8500) {
    return {
      cefr: 'C1',
      label: '流利進階 (C1)',
      description: '略過常見字，僅預標精準書面與低頻詞',
    };
  }
  return {
    cefr: 'C2',
    label: '精通級 (C2)',
    description: '只標示極罕見、學術與深度修辭詞彙',
  };
}

/**
 * 判斷某單字是否應依個人詞彙水位被預標為「可能不會的字」
 */
export function shouldPreHighlightWord(
  rawWord: string,
  vocabLevel: number,
  aiTargetSet: Set<string>,
  vocabMap: Record<string, VocabEntry>
): boolean {
  const lower = rawWord.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
  if (!lower || lower.length < 4) return false;

  const entry = vocabMap[lower];
  if (entry?.mastered) return false;
  if (entry && !entry.mastered) return false; // 已收錄學習中會有獨立黃底樣式

  const difficulty = estimateWordDifficulty(lower);

  // 若 AI 有標示為 targetWord：只要難度不遠低於使用者水位（允許 -800 緩衝）即顯示
  if (aiTargetSet.has(lower)) {
    return difficulty >= vocabLevel - 800;
  }

  // 若 AI 沒標示，但該字明顯高於使用者目前水位（+1200 以上），主動補標
  return difficulty >= vocabLevel + 1200;
}

/** 點查單字後微調詞彙水位 */
export function adjustProfileOnLookup(profile: UserProfile, word: string): UserProfile {
  const difficulty = estimateWordDifficulty(word);
  let delta = 0;
  if (difficulty < profile.vocabLevel - 400) {
    // 查了比目前水位還簡單的字 → 溫和下調水位
    delta = -45;
  } else if (difficulty < profile.vocabLevel + 400) {
    delta = -15;
  }
  return {
    ...profile,
    vocabLevel: clampVocabLevel(profile.vocabLevel + delta),
    totalLookups: profile.totalLookups + 1,
    updatedAt: Date.now(),
  };
}

/** 標記熟記時拉高詞彙水位 */
export function adjustProfileOnMastered(
  profile: UserProfile,
  word: string,
  becameMastered: boolean
): UserProfile {
  const difficulty = estimateWordDifficulty(word);
  const weight = difficulty >= profile.vocabLevel ? 55 : 25;
  const delta = becameMastered ? weight : -Math.round(weight * 0.5);
  return {
    ...profile,
    vocabLevel: clampVocabLevel(profile.vocabLevel + delta),
    updatedAt: Date.now(),
  };
}

/** 完成閱讀一篇文章後，依未點查比例拉高詞彙水位 */
export function adjustProfileOnArticleCompleted(
  profile: UserProfile,
  articleLevel: CEFRLevel,
  unlookedTargetCount: number
): UserProfile {
  const levelBonus: Record<CEFRLevel, number> = {
    B1: 30,
    B2: 50,
    C1: 80,
    C2: 110,
  };
  const gain = Math.min(220, levelBonus[articleLevel] + unlookedTargetCount * 8);
  return {
    ...profile,
    vocabLevel: clampVocabLevel(profile.vocabLevel + gain),
    articlesCompleted: profile.articlesCompleted + 1,
    updatedAt: Date.now(),
  };
}
