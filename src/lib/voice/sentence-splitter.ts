// Very short pieces such as "Oh." are joined to the next sentence
const MIN_LENGTH = 12;

// Cuts streamed text into sentences so each one can go to TTS as soon as it is complete
export function createSentenceSplitter() {
  let buffer = "";

  return {
    push(delta: string): string[] {
      buffer += delta;
      const sentences: string[] = [];
      // A sentence ends at . ? ! (plus closing quotes or brackets) followed by whitespace
      const ending = /([.?!]+["')\]]*)\s+/g;
      let consumed = 0;
      let match: RegExpExecArray | null;
      while ((match = ending.exec(buffer))) {
        const end = match.index + match[1].length;
        const piece = buffer.slice(consumed, end).trim();
        if (piece.length >= MIN_LENGTH) {
          sentences.push(piece);
          consumed = ending.lastIndex;
        }
      }
      buffer = buffer.slice(consumed);
      return sentences;
    },

    // The rest when the stream ends (the last sentence has no whitespace after it)
    flush(): string | null {
      const rest = buffer.trim();
      buffer = "";
      return rest.length > 0 ? rest : null;
    },
  };
}
