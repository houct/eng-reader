import { CEFRLevel, ParagraphPair, WordAnalysis } from '../types';
import { storageService } from './storageService';

export interface AnalyzedArticleResult {
  title: string;
  level: CEFRLevel;
  category: string;
  paragraphs: ParagraphPair[];
}

type RetryCallback = (attempt: number, delayMs: number) => void;

const RETRY_DELAYS_MS = [2000, 4000, 8000];
const MIN_REQUEST_INTERVAL_MS = 1200;
const FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash',
];

function isDailyQuotaError(detail: string): boolean {
  const lower = detail.toLowerCase();
  return (
    lower.includes('per day') ||
    lower.includes('daily') ||
    lower.includes('generate_content_free_tier_requests')
  );
}

let queueTail: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function enqueueRequest<T>(fn: () => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < MIN_REQUEST_INTERVAL_MS) {
      await sleep(MIN_REQUEST_INTERVAL_MS - elapsed);
    }
    try {
      return await fn();
    } finally {
      lastRequestAt = Date.now();
    }
  });
  queueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

class DailyQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DailyQuotaError';
  }
}

async function callGeminiJson<T>(
  prompt: string,
  apiKey: string,
  model: string,
  onRetry?: RetryCallback
): Promise<T> {
  const primaryModel = model || 'gemini-3.8-flash';
  const autoFallback = storageService.getSettings().autoFallbackModel !== false;
  const candidates = autoFallback
    ? [primaryModel, ...FALLBACK_MODELS.filter((m) => m !== primaryModel)]
    : [primaryModel];

  let lastErr: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const targetModel = candidates[i];
    try {
      return await enqueueRequest(() =>
        callGeminiJsonInternal<T>(prompt, apiKey, targetModel, onRetry)
      );
    } catch (err) {
      lastErr = err;
      // 僅在每日額度已滿或模型不存在（404）時自動切換備用模型
      const isFallbackable =
        err instanceof DailyQuotaError ||
        (err instanceof Error && err.message.includes('HTTP 404'));
      if (isFallbackable && i < candidates.length - 1) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('所有備用模型皆暫時無法使用。');
}

async function callGeminiJsonInternal<T>(
  prompt: string,
  apiKey: string,
  model: string,
  onRetry?: RetryCallback
): Promise<T> {
  if (!apiKey.trim()) {
    throw new Error('尚未設定 Gemini API Key，請先至「設定」頁面輸入您的金鑰。');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model || 'gemini-3.8-flash'
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.3,
    },
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (networkErr) {
      lastError = networkErr instanceof Error ? networkErr : new Error(String(networkErr));
      if (attempt < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[attempt];
        onRetry?.(attempt + 1, delay);
        await sleep(delay);
        continue;
      }
      throw new Error(`網路連線失敗，請檢查網路狀態（${lastError.message}）`);
    }

    if (response.status === 429 || response.status === 503) {
      const errData = await response.json().catch(() => ({}));
      const detail = errData?.error?.message || `HTTP ${response.status}`;
      if (response.status === 429 && isDailyQuotaError(detail)) {
        throw new DailyQuotaError(
          `模型 ${model} 今日免費額度已用完。建議至「設定」點擊「偵測可用模型」切換其他 flash / flash-lite 模型。`
        );
      }
      if (attempt < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[attempt];
        onRetry?.(attempt + 1, delay);
        await sleep(delay);
        continue;
      }
      throw new Error(
        `AI 暫時忙碌或額度已達上限（${detail}）。建議稍後一分鐘再試，或至「設定」切換其他 Gemini 模型。`
      );
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTP ${response.status}`;
      if (response.status === 400 || response.status === 403) {
        throw new Error(`API Key 無效或權限不足：${msg}`);
      }
      throw new Error(`Gemini API 錯誤（HTTP ${response.status}）：${msg}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('AI 未回傳有效內容，請再試一次。');
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error('AI 回傳格式解析失敗，請再試一次。');
    }
  }

  throw lastError ?? new Error('未知錯誤');
}

export async function testGeminiConnection(apiKey: string, model: string): Promise<string> {
  const res = await callGeminiJson<{ ok?: boolean }>(
    '請只回傳 JSON：{"ok": true}',
    apiKey,
    model
  );
  if (res?.ok) {
    return `連線成功！目前模型（${model}）可正常使用。`;
  }
  return '連線成功，但回傳格式非預期。';
}

export async function analyzeArticleWithGemini(
  rawText: string,
  customTitle: string,
  apiKey: string,
  model: string,
  onRetry?: RetryCallback
): Promise<AnalyzedArticleResult> {
  const prompt = `你是一位專業的台灣英文教師與翻譯編輯。請分析以下英文文章，並嚴格以 JSON 格式回傳結果。

需求：
1. title: 若原文有標題請擷取，否則根據內容擬一個簡潔英文標題。${customTitle ? `（使用者提供標題參考：${customTitle}）` : ''}
2. level: 依 CEFR 標準評估文章難度，只能回傳 "B1"、"B2"、"C1" 或 "C2" 其中之一。
3. category: 從以下類別擇一："科技"、"商業"、"科學"、"文化"、"國際新聞"、"生活"、"其他"。
4. paragraphs: 將文章依自然段落拆分為陣列，每個元素包含：
   - en: 原文英文段落（保持完整句子，若單段過長可適度依語意切分）。
   - zh: 自然流暢的繁體中文（台灣用語）翻譯。
   - targetWords: 從該段挑選 3 到 8 個中高階或學習者可能不熟的英文單字（盡量用原文中出現的單字形式，純英文字母）。

JSON 格式範例：
{
  "title": "...",
  "level": "B2",
  "category": "科技",
  "paragraphs": [
    {
      "en": "...",
      "zh": "...",
      "targetWords": ["word1", "word2"]
    }
  ]
}

以下為文章內容：
"""
${rawText.slice(0, 28000)}
"""`;

  const result = await callGeminiJson<{
    title?: string;
    level?: string;
    category?: string;
    paragraphs?: Array<{ en?: string; zh?: string; targetWords?: string[] }>;
  }>(prompt, apiKey, model, onRetry);

  const validLevels: CEFRLevel[] = ['B1', 'B2', 'C1', 'C2'];
  const level: CEFRLevel = validLevels.includes(result.level as CEFRLevel)
    ? (result.level as CEFRLevel)
    : 'B2';

  const paragraphs: ParagraphPair[] = (result.paragraphs ?? [])
    .filter((p) => p.en && p.en.trim().length > 0)
    .map((p, idx) => ({
      id: `p-${Date.now()}-${idx}`,
      en: p.en!.trim(),
      zh: (p.zh ?? '').trim(),
      targetWords: Array.isArray(p.targetWords) ? p.targetWords : [],
    }));

  if (paragraphs.length === 0) {
    throw new Error('無法解析文章段落，請確認文章內容是否為英文文本。');
  }

  return {
    title: customTitle.trim() || result.title?.trim() || '未命名文章',
    level,
    category: result.category?.trim() || '其他',
    paragraphs,
  };
}

export async function lookupWordWithGemini(
  word: string,
  contextSentence: string,
  apiKey: string,
  model: string,
  onRetry?: RetryCallback,
  forceRefresh = false
): Promise<{ analysis: WordAnalysis; fromCache: boolean }> {
  const cleanWord = word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
  if (!cleanWord) {
    throw new Error('請選擇有效的英文單字。');
  }

  if (!forceRefresh) {
    const cached = storageService.getCachedWord(cleanWord);
    if (cached) {
      return { analysis: cached, fromCache: true };
    }
  }

  const prompt = `你是一位專精美式英語的台灣英文教師。請針對單字 "${cleanWord}"（出現於例句："${contextSentence}"）提供 9 維度深度解析，以「本文語境義」優先，並嚴格以 JSON 格式回傳。

請包含以下欄位：
- word: "${cleanWord}"
- lemma: 單字原型（小寫）
- phonetic: 美式音標（例如 /ˈfræɡ.mən.tɪd/）
- partOfSpeech: 在此句中的詞性（繁體中文＋英文縮寫，例如「形容詞 adj.」）
- zhMeaning: 繁體中文釋義（優先說明在本句語境下的意思，若有其他常見義可簡短補充）
- enMeaning: 簡潔清楚的英文釋義
- derivatives: 衍生詞陣列（3~5 個，附詞性與簡短中文，例如 "fragmentation (n.) 碎片化"）
- synonyms: 同義詞陣列（2~4 個）
- antonyms: 反義詞陣列（1~3 個，若無則回傳空陣列）
- usFrequency: 美式語境使用頻率說明（例如「高頻日常用語」、「中高頻新聞／職場常見」、「書面／學術較常見」）
- casualAlternatives: 更口語的美式替代說法陣列（1~3 個，若該字本身已極口語可說明）
- etymology: 詞源與字根拆解（用繁體中文簡明拆解字首、字根、字尾幫助記憶）
- contextNote: 一句話說明該字在這句原文中的搭配用法或語氣`;

  const raw = await callGeminiJson<Omit<WordAnalysis, 'cachedAt'>>(
    prompt,
    apiKey,
    model,
    onRetry
  );

  const analysis: WordAnalysis = {
    word: cleanWord,
    lemma: raw.lemma || cleanWord,
    phonetic: raw.phonetic || '',
    partOfSpeech: raw.partOfSpeech || '',
    zhMeaning: raw.zhMeaning || '',
    enMeaning: raw.enMeaning || '',
    derivatives: Array.isArray(raw.derivatives) ? raw.derivatives : [],
    synonyms: Array.isArray(raw.synonyms) ? raw.synonyms : [],
    antonyms: Array.isArray(raw.antonyms) ? raw.antonyms : [],
    usFrequency: raw.usFrequency || '',
    casualAlternatives: Array.isArray(raw.casualAlternatives) ? raw.casualAlternatives : [],
    etymology: raw.etymology || '',
    contextNote: raw.contextNote || '',
    cachedAt: Date.now(),
  };

  storageService.setCachedWord(cleanWord, analysis);
  return { analysis, fromCache: false };
}

export async function batchLookupWordsWithGemini(
  items: Array<{ word: string; sentence: string }>,
  apiKey: string,
  model: string,
  onRetry?: RetryCallback
): Promise<number> {
  const uncached = items
    .map((item) => ({
      word: item.word.replace(/[^a-zA-Z'-]/g, '').toLowerCase(),
      sentence: item.sentence,
    }))
    .filter((item) => item.word && !storageService.getCachedWord(item.word));

  // 去重並限制單批最多 10 個字，避免超出單次輸出限制
  const uniqueMap = new Map<string, string>();
  for (const item of uncached) {
    if (!uniqueMap.has(item.word)) {
      uniqueMap.set(item.word, item.sentence);
    }
    if (uniqueMap.size >= 10) break;
  }

  if (uniqueMap.size === 0) return 0;

  const listText = Array.from(uniqueMap.entries())
    .map(([w, s], idx) => `${idx + 1}. "${w}" (例句: "${s}")`)
    .join('\n');

  const prompt = `你是一位專精美式英語的台灣英文教師。請一次針對以下 ${uniqueMap.size} 個英文單字提供 9 維度深度解析（以各自例句語境義優先），嚴格回傳 JSON 物件，格式為 { "words": [ ... ] }。

每個元素必須包含：
- word: 原輸入單字（小寫）
- lemma: 單字原型（小寫）
- phonetic: 美式音標
- partOfSpeech: 詞性（繁體中文＋英文縮寫）
- zhMeaning: 繁體中文釋義（語境優先）
- enMeaning: 英文釋義
- derivatives: 衍生詞陣列（2~4 個，附詞性與中文）
- synonyms: 同義詞陣列（2~3 個）
- antonyms: 反義詞陣列（1~2 個，無則空陣列）
- usFrequency: 美式語境使用頻率說明
- casualAlternatives: 更口語的美式替代說法陣列（1~2 個）
- etymology: 詞源與字根拆解（繁體中文簡明拆解）
- contextNote: 一句話說明例句中的用法或語氣

單字清單：
${listText}`;

  const res = await callGeminiJson<{ words?: Array<Partial<WordAnalysis>> }>(
    prompt,
    apiKey,
    model,
    onRetry
  );

  let savedCount = 0;
  for (const raw of res.words ?? []) {
    const key = raw.word?.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
    if (!key) continue;
    const analysis: WordAnalysis = {
      word: key,
      lemma: raw.lemma || key,
      phonetic: raw.phonetic || '',
      partOfSpeech: raw.partOfSpeech || '',
      zhMeaning: raw.zhMeaning || '',
      enMeaning: raw.enMeaning || '',
      derivatives: Array.isArray(raw.derivatives) ? raw.derivatives : [],
      synonyms: Array.isArray(raw.synonyms) ? raw.synonyms : [],
      antonyms: Array.isArray(raw.antonyms) ? raw.antonyms : [],
      usFrequency: raw.usFrequency || '',
      casualAlternatives: Array.isArray(raw.casualAlternatives) ? raw.casualAlternatives : [],
      etymology: raw.etymology || '',
      contextNote: raw.contextNote || '',
      cachedAt: Date.now(),
    };
    storageService.setCachedWord(key, analysis);
    savedCount++;
  }

  return savedCount;
}

export async function listAvailableModels(apiKey: string): Promise<string[]> {
  if (!apiKey.trim()) {
    throw new Error('請先輸入 Gemini API Key。');
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
  };
  return (data.models ?? [])
    .filter(
      (m) =>
        m.name?.includes('gemini') &&
        m.supportedGenerationMethods?.includes('generateContent')
    )
    .map((m) => m.name!.replace(/^models\//, ''));
}
