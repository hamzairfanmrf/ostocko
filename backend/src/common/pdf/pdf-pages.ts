/**
 * Reads the text layer of a PDF as positioned fragments, page by page — no
 * OCR. A scanned PDF has no text layer and comes back (almost) empty.
 */
const MAX_PAGES = 60;

export interface PdfTextFragment {
  text: string;
  /** PDF coordinates: x from the left, y from the bottom of the page. */
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<{
    getTextContent(): Promise<{ items: PdfTextItem[] }>;
  }>;
  destroy(): Promise<void>;
}

interface PdfJs {
  getDocument(src: Record<string, unknown>): { promise: Promise<PdfDocument> };
}

// pdfjs-dist ships as an ES module; this project compiles to CommonJS, where
// a plain `import()` would be rewritten to `require()`. Keep it a real import.
// The specifier is a constant below, never user input.
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const importEsm = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<unknown>;

let pdfjs: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= importEsm('pdfjs-dist/legacy/build/pdf.mjs') as Promise<PdfJs>;
  return pdfjs;
}

export interface PdfPages {
  pages: PdfTextFragment[][];
  /** Number of characters found — near zero means a scanned document. */
  charCount: number;
}

export async function extractPdfPages(buffer: Buffer): Promise<PdfPages> {
  const lib = await loadPdfJs();
  const doc = await lib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    verbosity: 0,
  }).promise;

  try {
    const pages: PdfTextFragment[][] = [];
    let charCount = 0;
    const count = Math.min(doc.numPages, MAX_PAGES);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: PdfTextFragment[] = [];
      for (const item of content.items) {
        if (!item.str || !item.transform) continue;
        charCount += item.str.trim().length;
        items.push({
          text: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width ?? 0,
          height: item.height || Math.abs(item.transform[3]) || 10,
        });
      }
      pages.push(items);
    }
    return { pages, charCount };
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}

export function isPdfFile(
  fileName: string | null | undefined,
  mimeType: string | null | undefined,
): boolean {
  return (
    (fileName ?? '').toLowerCase().endsWith('.pdf') ||
    (mimeType ?? '').toLowerCase() === 'application/pdf'
  );
}

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff'];

export function isImageFile(
  fileName: string | null | undefined,
  mimeType: string | null | undefined,
): boolean {
  const name = (fileName ?? '').toLowerCase();
  return (
    IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext)) ||
    (mimeType ?? '').toLowerCase().startsWith('image/')
  );
}
