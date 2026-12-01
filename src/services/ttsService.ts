const audioCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 將 Gemini TTS 回傳的 raw PCM (L16, 24kHz, mono) 封裝為可播放的 WAV Blob */
function pcmToWavBlob(pcmBytes: Uint8Array, sampleRate = 24000): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const buffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  new Uint8Array(buffer, 44).set(pcmBytes);

  return new Blob([buffer], { type: 'audio/wav' });
}

export const ttsService = {
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  },

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
  },

  speak(text: string, rate = 0.95): void {
    if (!this.isSupported() || !text.trim()) return;
    this.stop();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = rate;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang === 'en-US' && v.localService) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'));

    if (preferred) {
      utterance.voice = preferred;
    }

    window.speechSynthesis.speak(utterance);
  },

  /**
   * 呼叫 Gemini TTS 進行整段自然美式朗讀，並快取音訊避免重複消耗額度
   */
  async speakWithGeminiAI(
    text: string,
    apiKey: string,
    voiceName = 'Kore'
  ): Promise<{ fromCache: boolean }> {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('沒有可朗讀的文字內容。');
    if (!apiKey.trim()) {
      throw new Error('尚未設定 Gemini API Key，請先至「設定」輸入金鑰。');
    }

    this.stop();

    const cacheKey = `${voiceName}:${trimmed}`;
    const cachedUrl = audioCache.get(cacheKey);
    if (cachedUrl) {
      currentAudio = new Audio(cachedUrl);
      await currentAudio.play();
      return { fromCache: true };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
      apiKey.trim()
    )}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: trimmed.slice(0, 2500) }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTP ${res.status}`;
      if (res.status === 429) {
        throw new Error('AI 朗讀額度已達上限，請改用免費的「瀏覽器朗讀」或稍後再試。');
      }
      throw new Error(`AI 朗讀失敗：${msg}`);
    }

    const data = await res.json();
    const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData as
      | { data?: string; mimeType?: string }
      | undefined;

    if (!inlineData?.data) {
      throw new Error('AI 朗讀未回傳音訊資料。');
    }

    const bytes = base64ToUint8Array(inlineData.data);
    const mime = inlineData.mimeType || 'audio/L16;rate=24000';
    let blob: Blob;
    if (mime.includes('L16') || mime.includes('pcm')) {
      const rateMatch = mime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      blob = pcmToWavBlob(bytes, sampleRate);
    } else {
      blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
    }

    const url = URL.createObjectURL(blob);
    audioCache.set(cacheKey, url);
    currentAudio = new Audio(url);
    await currentAudio.play();
    return { fromCache: false };
  },
};
