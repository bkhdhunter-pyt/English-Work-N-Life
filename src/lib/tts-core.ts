/** Which voice engine reads text aloud. auto = Kokoro when its server is running, else the browser voice. */
export type TtsEngine = "auto" | "kokoro" | "browser";

const DEFAULT_VOICES: Record<string, string> = {
  "en-US:female": "af_heart",
  "en-US:male": "am_michael",
  "en-GB:female": "bf_emma",
  "en-GB:male": "bm_george",
};

export function kokoroVoiceFor(p: { accent: "en-US" | "en-GB"; gender: "female" | "male"; kokoroVoice?: string }): string {
  return p.kokoroVoice?.trim() || DEFAULT_VOICES[`${p.accent}:${p.gender}`] || "af_heart";
}

const squash = (t: string) => t.replace(/\s+/g, " ").trim();

export function ttsCacheKey(text: string, voice: string, speed: number): string {
  return `${voice}|${speed.toFixed(2)}|${squash(text)}`;
}

/** Remove emoji/control characters, collapse whitespace, and cut at a sentence end within `max` characters. */
export function sanitizeForTts(text: string, max = 600): string {
  const clean = squash(
    text
      .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}‍️]/gu, "")
      // plain surrogate-pair ranges too: some bundlers mis-transpile \p{…} escapes
      .replace(/[\uD83C-\uD83E][\uDC00-\uDFFF]|[☀-➿]/g, "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ""),
  );
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 0 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "");
}

const ABBREVIATIONS = /^(?:mr|mrs|ms|dr|st|vs|etc|approx|no|fig|jr|sr|prof|e\.g|i\.e)\.$/i;
const MIN_WORDS = 4;

/**
 * Split text into sentences for reading aloud one at a time. Does not split decimals ("3.5"),
 * abbreviations ("Mr.", "e.g.", "U.K.") or before a lowercase word; pieces under 4 words join a neighbour.
 */
export function splitSentences(text: string): string[] {
  const tokens = squash(text).split(" ").filter(Boolean);
  const pieces: string[] = [];
  let current: string[] = [];
  tokens.forEach((tok, i) => {
    current.push(tok);
    const next = tokens[i + 1];
    const core = tok.replace(/["'”’)\]]+$/, "");
    const ends = /[.!?]$/.test(core) && !ABBREVIATIONS.test(core.replace(/^["'“‘(]+/, "")) && !/\.\w+\.$/.test(core);
    if (ends && next && /^["'“‘(]*[A-Z0-9]/.test(next)) {
      pieces.push(current.join(" "));
      current = [];
    }
  });
  if (current.length) pieces.push(current.join(" "));

  const words = (s: string) => s.split(" ").length;
  const out: string[] = [];
  for (const p of pieces) {
    if (out.length && (words(p) < MIN_WORDS || words(out[out.length - 1]) < MIN_WORDS)) out[out.length - 1] += " " + p;
    else out.push(p);
  }
  return out;
}

/** Small least-recently-used cache; `onEvict` lets callers free resources (e.g. revoke object URLs). */
export class LruCache<V> {
  private map = new Map<string, V>();
  constructor(
    private max: number,
    private onEvict?: (v: V) => void,
  ) {}

  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value as string;
      const v = this.map.get(oldest)!;
      this.map.delete(oldest);
      this.onEvict?.(v);
    }
  }

  clear(): void {
    for (const v of this.map.values()) this.onEvict?.(v);
    this.map.clear();
  }
}
