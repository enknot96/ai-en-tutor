// Hiragana, katakana, and kanji
const JAPANESE_CHAR = /[぀-ヿ㐀-䶿一-鿿]/g;

// A message with this share of Japanese characters counts as an SOS
export const SOS_RATIO = 0.3;

export function japaneseRatio(text: string): number {
  const chars = text.replace(/\s/g, "");
  if (chars.length === 0) return 0;
  return (chars.match(JAPANESE_CHAR)?.length ?? 0) / chars.length;
}
