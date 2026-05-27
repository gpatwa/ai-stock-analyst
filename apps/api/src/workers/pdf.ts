export type PageText = {
  page: number;
  text: string;
};

export async function extractPageTexts(buffer: Buffer, filename: string): Promise<PageText[]> {
  if (!filename.toLowerCase().endsWith(".pdf")) {
    const text = buffer.toString("utf8").replace(/\s+/g, " ").trim();
    return text ? [{ page: 1, text }] : [];
  }

  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
    getDocument: (options: Record<string, unknown>) => { promise: Promise<PdfDocument> };
  };

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableFontFace: true,
    isEvalSupported: false
  });
  const pdf = await loadingTask.promise;
  const pages: PageText[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? String(item.str) : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) pages.push({ page: pageNumber, text });
  }

  return pages;
}

type PdfDocument = {
  numPages: number;
  getPage(pageNumber: number): Promise<{
    getTextContent(): Promise<{
      items: Array<{ str?: string }>;
    }>;
  }>;
};
