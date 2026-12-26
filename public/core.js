export const MIN_WPM = 40;
export const MAX_WPM = 400;
export const DEFAULT_WPM = 150;
export const WPM_STEP = 10;

export function clampWpm(wpm) {
  const n = Number(wpm);
  if (!Number.isFinite(n)) return DEFAULT_WPM;
  return Math.min(MAX_WPM, Math.max(MIN_WPM, Math.round(n)));
}

/**
 * Splits raw script text into word tokens while preserving paragraph breaks.
 * Returns an array of { index, text, paragraphBreakAfter }.
 */
export function tokenizeScript(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const tokens = [];
  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const words = paragraphs[pIdx].split(/\s+/).filter(Boolean);
    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      const isLastInParagraph = wIdx === words.length - 1;
      const hasNextParagraph = pIdx < paragraphs.length - 1;
      tokens.push({
        index: tokens.length,
        text: words[wIdx],
        paragraphBreakAfter: isLastInParagraph && hasNextParagraph,
      });
    }
  }

  return tokens;
}

/**
 * Computes how long (in ms) the highlight stays on a word at the given WPM,
 * with subtle natural pauses on punctuation and paragraph breaks.
 */
export function wordDurationMs(word, wpm, paragraphBreakAfter = false) {
  const safeWpm = clampWpm(wpm);
  const baseMs = 60000 / safeWpm;
  const trimmed = (word || '').trim();

  let multiplier = 1;
  if (/[.!?]["')\]]*$/.test(trimmed)) {
    multiplier = 1.55;
  } else if (/[,;:]["')\]]*$/.test(trimmed)) {
    multiplier = 1.3;
  }

  if (paragraphBreakAfter) {
    multiplier = Math.max(multiplier, 1.45) + 0.2;
  }

  return Math.round(baseMs * multiplier);
}
