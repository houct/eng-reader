export type CEFRLevel = 'B1' | 'B2' | 'C1' | 'C2';

export type ReadingMode = 'en-only' | 'stacked' | 'side-by-side';

export interface ParagraphPair {
  id: string;
  en: string;
  zh: string;
  targetWords?: string[];
}

export interface Article {
  id: string;
  title: string;
  source?: string;
  sourceUrl?: string;
  date: string; // YYYY-MM-DD
  level: CEFRLevel;
  category: string;
  paragraphs: ParagraphPair[];
  createdAt: number;
  updatedAt?: number;
  readCount: number;
}

/** 9 維度單字解析結果 */
export interface WordAnalysis {
  word: string;
  lemma: string;
  phonetic: string;
  partOfSpeech: string;
  zhMeaning: string;
  enMeaning: string;
  derivatives: string[];
  synonyms: string[];
  antonyms: string[];
  usFrequency: string;
  casualAlternatives: string[];
  etymology: string;
  contextNote?: string;
  cachedAt: number;
}

export interface VocabEntry {
  word: string;
  lookupCount: number;
  exampleSentence: string;
  articleId: string;
  articleTitle: string;
  mastered: boolean;
  lastLookedUpAt: number;
  // Phase 3: SRS (SM-2) fields
  intervalDays?: number;
  easeFactor?: number;
  repetitions?: number;
  nextReviewAt?: number;
  lastReviewedAt?: number;
}

/** Phase 2: 個人化詞彙水位資料 */
export interface UserProfile {
  vocabLevel: number; // 1000 ~ 15000，對應估算詞彙量
  articlesCompleted: number;
  totalLookups: number;
  updatedAt: number;
}

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface UserSettings {
  geminiApiKey: string;
  geminiModel: string;
  autoFallbackModel?: boolean;
  readingMode: ReadingMode;
  fontSize: 'sm' | 'md' | 'lg';
  darkMode: boolean;
  firebaseConfig?: FirebaseWebConfig | null;
}

export type SyncStatus = 'unconfigured' | 'signed-out' | 'syncing' | 'synced' | 'error';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}
