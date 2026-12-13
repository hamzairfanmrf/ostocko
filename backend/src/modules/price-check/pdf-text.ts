/**
 * A purchase order / invoice PDF as rows of cells, from its text layer.
 */
import { extractPdfPages } from '@/common/pdf/pdf-pages';
import { rowsFromPositionedText } from './invoice-text';

export { isImageFile, isPdfFile } from '@/common/pdf/pdf-pages';

export interface PdfText {
  rows: string[][];
  /** Number of characters found — near zero means a scanned document. */
  charCount: number;
}

export async function extractPdfText(buffer: Buffer): Promise<PdfText> {
  const { pages, charCount } = await extractPdfPages(buffer);
  return { rows: pages.flatMap((p) => rowsFromPositionedText(p)), charCount };
}
