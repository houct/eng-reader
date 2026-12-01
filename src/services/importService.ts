import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedImport {
  title: string;
  text: string;
  sourceUrl?: string;
}

export async function extractTextFromFile(file: File): Promise<ExtractedImport> {
  const name = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.(txt|md|pdf)$/i, '');

  if (name.endsWith('.txt') || name.endsWith('.md')) {
    const raw = await file.text();
    const cleaned = raw
      .replace(/^---[\s\S]*?---\s*/m, '') // strip YAML frontmatter if .md
      .replace(/\r\n/g, '\n')
      .trim();
    return { title: baseTitle, text: cleaned };
  }

  if (name.endsWith('.pdf')) {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const pageTexts: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine && !currentLine.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pageTexts.push(lines.join('\n'));
    }

    const fullText = pageTexts.join('\n\n').trim();
    if (!fullText) {
      throw new Error('此 PDF 似乎為掃描圖片檔（無可擷取文字），請改用文字貼上。');
    }
    return { title: baseTitle, text: fullText };
  }

  throw new Error('僅支援 .txt、.md 或 .pdf 檔案。');
}

export async function fetchArticleFromUrl(rawUrl: string): Promise<ExtractedImport> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('請輸入文章網址。');
  }

  let normalizedUrl = trimmed;
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  try {
    new URL(normalizedUrl);
  } catch {
    throw new Error('網址格式不正確，請確認是否包含完整網域。');
  }

  // 純前端方案透過 Jina Reader 擷取公開網頁正文（支援 CORS）
  const readerEndpoint = `https://r.jina.ai/${normalizedUrl}`;
  const res = await fetch(readerEndpoint, {
    headers: { Accept: 'text/plain' },
  });

  if (!res.ok) {
    throw new Error(`無法擷取該網址內容（HTTP ${res.status}），請改為複製文章文字貼上。`);
  }

  const rawText = await res.text();
  if (!rawText || rawText.trim().length < 40) {
    throw new Error('擷取到的內容過少，該網站可能阻擋自動讀取，請改為手動貼上文字。');
  }

  // 解析 Jina Reader 回傳的 Title: 與 Markdown Content:
  let title = '';
  let content = rawText;

  const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
  if (titleMatch) {
    title = titleMatch[1].trim();
  }

  const marker = 'Markdown Content:';
  const markerIdx = rawText.indexOf(marker);
  if (markerIdx !== -1) {
    content = rawText.slice(markerIdx + marker.length).trim();
  }

  // 移除過多圖片/連結標記保留可讀正文
  const cleaned = content
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title: title || new URL(normalizedUrl).hostname,
    text: cleaned,
    sourceUrl: normalizedUrl,
  };
}
