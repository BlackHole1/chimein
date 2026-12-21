// Scripts written without spaces between words: every character counts as one word.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/**
 * Counts words the way a reader would: "你好" is 2, "hello world" is 2, "你好 world" is 3.
 * Deliberately regex based (no Intl.Segmenter) so the browser and the Worker always agree.
 */
export function countWords(text: string): number {
  const cjk = text.match(CJK)?.length ?? 0;
  const rest = text.replaceAll(CJK, " ").match(WORD)?.length ?? 0;
  return cjk + rest;
}
