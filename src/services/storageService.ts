import { Article, UserSettings, VocabEntry, WordAnalysis } from '../types';

const KEYS = {
  SETTINGS: 'eng_reader_settings_v1',
  ARTICLES: 'eng_reader_articles_v1',
  VOCAB: 'eng_reader_vocab_v1',
  WORD_CACHE: 'eng_reader_word_cache_v1',
};

export const DEFAULT_SETTINGS: UserSettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  readingMode: 'en-only',
  fontSize: 'md',
  darkMode: false,
};

const SAMPLE_ARTICLES: Article[] = [
  {
    id: 'sample-1',
    title: 'Why Deep Reading Still Matters in an Age of Skimming',
    source: '示範文章',
    date: '2026-12-01',
    level: 'B2',
    category: '文化',
    createdAt: Date.now() - 86400000,
    readCount: 0,
    paragraphs: [
      {
        id: 'p-1',
        en: 'In an era dominated by short-form feeds and endless notifications, our attention has become increasingly fragmented. Many readers find themselves skimming headlines rather than immersing themselves in sustained arguments.',
        zh: '在一個由短影音動態與無止盡通知主導的時代，我們的注意力變得越來越碎片化。許多讀者發現自己只是在瀏覽標題，而非沉浸在完整的論述之中。',
        targetWords: ['dominated', 'fragmented', 'skimming', 'immersing', 'sustained'],
      },
      {
        id: 'p-2',
        en: 'Yet cognitive researchers emphasize that deep reading cultivates empathy and critical thinking. When we slow down to unpack complex sentences, the brain builds richer connections between new ideas and prior knowledge.',
        zh: '然而，認知研究學者強調，深度閱讀能培養同理心與批判性思考。當我們放慢速度拆解複雜句型時，大腦會在新觀念與既有知識之間建立更豐富的連結。',
        targetWords: ['cognitive', 'cultivates', 'empathy', 'unpack', 'prior'],
      },
    ],
  },
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const storageService = {
  getSettings(): UserSettings {
    const merged = { ...DEFAULT_SETTINGS, ...safeRead<Partial<UserSettings>>(KEYS.SETTINGS, {}) };
    if (merged.geminiModel === 'gemini-2.5-flash' || merged.geminiModel === 'gemini-2.0-flash') {
      merged.geminiModel = 'gemini-3.8-flash';
    }
    return merged;
  },
  saveSettings(settings: UserSettings): void {
    safeWrite(KEYS.SETTINGS, settings);
  },

  getArticles(): Article[] {
    const stored = safeRead<Article[] | null>(KEYS.ARTICLES, null);
    if (!stored) {
      safeWrite(KEYS.ARTICLES, SAMPLE_ARTICLES);
      return SAMPLE_ARTICLES;
    }
    return stored;
  },
  saveArticles(articles: Article[]): void {
    safeWrite(KEYS.ARTICLES, articles);
  },

  getVocab(): Record<string, VocabEntry> {
    return safeRead<Record<string, VocabEntry>>(KEYS.VOCAB, {});
  },
  saveVocab(vocab: Record<string, VocabEntry>): void {
    safeWrite(KEYS.VOCAB, vocab);
  },

  getWordCache(): Record<string, WordAnalysis> {
    return safeRead<Record<string, WordAnalysis>>(KEYS.WORD_CACHE, {});
  },
  getCachedWord(wordKey: string): WordAnalysis | undefined {
    const cache = this.getWordCache();
    return cache[wordKey.toLowerCase()];
  },
  setCachedWord(wordKey: string, analysis: WordAnalysis): void {
    const cache = this.getWordCache();
    const lowerKey = wordKey.toLowerCase();
    cache[lowerKey] = analysis;
    const lemmaKey = analysis.lemma?.toLowerCase();
    if (lemmaKey && lemmaKey !== lowerKey && !cache[lemmaKey]) {
      cache[lemmaKey] = analysis;
    }
    safeWrite(KEYS.WORD_CACHE, cache);
  },
};
