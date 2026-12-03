/**
 * Picks a font size for flashcard text by working out how it will wrap, instead
 * of handing the job to `adjustsFontSizeToFit`.
 *
 * That prop is what made card text "weirdly small and misshapen": on iOS it
 * shrinks all the way to `minimumFontScale` on the slightest overflow (a long
 * answer came out at 62% of an already-small size), on Android it squashes the
 * glyphs horizontally when a lineHeight is also set, and on web it does
 * nothing at all. Here the size is chosen up front, the same on every
 * platform, and the text then wraps normally at that size.
 */

export interface FitOptions {
  /** Width the text has to fit in, in points. */
  width: number;
  /** Height the text may take up, in points. */
  height: number;
  maxSize: number;
  minSize: number;
  /** Line height as a multiple of the font size, from the theme's ratios. */
  lineHeightRatio: number;
  /** Average glyph advance as a multiple of the font size for this face. */
  charWidthEm: number;
  maxLines: number;
}

export interface FitResult {
  fontSize: number;
  lineHeight: number;
  lines: number;
}

/** Greedy word wrap, the way the text renderer will lay it out. */
function countLines(text: string, charsPerLine: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;

  let lines = 1;
  let used = 0;
  for (const word of words) {
    // A word longer than a line breaks across lines on its own.
    const length = word.length;
    if (used === 0) {
      lines += Math.max(0, Math.ceil(length / charsPerLine) - 1);
      used = length % charsPerLine || Math.min(length, charsPerLine);
    } else if (used + 1 + length <= charsPerLine) {
      used += 1 + length;
    } else {
      lines += Math.ceil(length / charsPerLine);
      used = length % charsPerLine || Math.min(length, charsPerLine);
    }
  }
  return lines;
}

export function fitCardText(text: string, options: FitOptions): FitResult {
  const { width, height, maxSize, minSize, lineHeightRatio, charWidthEm, maxLines } = options;

  const measure = (fontSize: number) => {
    const charsPerLine = Math.max(1, Math.floor(width / (fontSize * charWidthEm)));
    const lines = countLines(text, charsPerLine);
    const lineHeight = Math.round(fontSize * lineHeightRatio);
    return { fontSize, lineHeight, lines };
  };

  // Before the card has been measured there is nothing to fit against.
  if (width <= 0 || height <= 0) return measure(maxSize);

  for (let size = maxSize; size > minSize; size -= 2) {
    const result = measure(size);
    if (result.lines <= maxLines && result.lines * result.lineHeight <= height) {
      return result;
    }
  }
  // Even the floor doesn't fit: keep the floor and let it wrap. Readable text
  // that needs a line more beats text too small to read.
  return measure(minSize);
}
