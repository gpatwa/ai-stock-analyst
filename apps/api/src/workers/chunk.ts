import type { PageText } from "./pdf.js";

export type TextChunk = {
  pageStart: number;
  pageEnd: number;
  text: string;
};

const targetChars = 1100;
const overlapChars = 180;

export function chunkPageTexts(pages: PageText[]): TextChunk[] {
  const chunks: TextChunk[] = [];

  for (const page of pages) {
    const text = page.text.replace(/\s+/g, " ").trim();
    if (!text) continue;

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + targetChars, text.length);
      const nextBreak = text.lastIndexOf(". ", end);
      if (nextBreak > start + 600) end = nextBreak + 1;

      const chunkText = text.slice(start, end).trim();
      if (chunkText.length > 80) {
        chunks.push({
          pageStart: page.page,
          pageEnd: page.page,
          text: chunkText
        });
      }

      if (end >= text.length) break;
      start = Math.max(end - overlapChars, start + 1);
    }
  }

  return chunks;
}
