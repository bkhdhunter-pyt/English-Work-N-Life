/** One meaning of a looked-up word, with one example sentence. */
export interface DictSense {
  /** n, v, adj, adv, phrase… */
  pos: string;
  meaning_vi: string;
  example: string;
  example_vi: string;
  /** 1–3 English words describing a concrete thing to search a picture for; null when the meaning is abstract. */
  image_query: string | null;
}

export interface DictEntry {
  query: string;
  /** Base form (lemma) or the standard phrase; the English word when the query was Vietnamese. */
  headword: string;
  ipa: string | null;
  /** The learner typed Vietnamese: the senses are English equivalents. */
  from_vi: boolean;
  /** 1–4, most common first. */
  senses: DictSense[];
  not_found?: boolean;
  suggestions?: string[];
}

export const MAX_SENSES = 4;

/** Cache key form of a query: trimmed, no punctuation at the ends, single spaces, lowercase. */
export function normalizeQuery(q: string): string {
  return q
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const VI_CHARS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function isVietnamese(q: string): boolean {
  return VI_CHARS.test(q);
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Turn whatever the AI returned into a safe entry: at most 4 complete senses, or not_found with ≤ 3 suggestions. */
export function cleanEntry(raw: unknown, query: string): DictEntry {
  const r = isObj(raw) ? raw : {};
  const senses: DictSense[] = (Array.isArray(r.senses) ? r.senses : [])
    .filter(isObj)
    .map((s) => ({
      pos: str(s.pos),
      meaning_vi: str(s.meaning_vi),
      example: str(s.example),
      example_vi: str(s.example_vi),
      image_query: str(s.image_query) || null,
    }))
    .filter((s) => s.meaning_vi && s.example)
    .slice(0, MAX_SENSES);
  const entry: DictEntry = {
    query: query.trim(),
    headword: str(r.headword) || query.trim(),
    ipa: null,
    from_vi: isVietnamese(query),
    senses,
  };
  if (senses.length === 0) {
    entry.not_found = true;
    entry.suggestions = (Array.isArray(r.suggestions) ? r.suggestions : []).map(str).filter(Boolean).slice(0, 3);
  }
  return entry;
}

const meaningKey = (s: DictSense) => s.meaning_vi.trim().toLowerCase();

/** Add senses to a saved card, skipping ones whose Vietnamese meaning is already there. */
export function mergeSenses(old: DictSense[] | undefined, add: DictSense[]): DictSense[] {
  const out = [...(old ?? [])];
  for (const s of add) if (!out.some((o) => meaningKey(o) === meaningKey(s))) out.push(s);
  return out;
}

/** Review direction: alternate English→Vietnamese and Vietnamese→English for words that have a meaning. */
export function cardDirection(card: { reps: number; meaning?: string; senses?: DictSense[]; kind: string }): "en-vi" | "vi-en" {
  const hasMeaning = Boolean(card.meaning?.trim() || card.senses?.length);
  if (card.kind === "sentence" || !hasMeaning) return "en-vi";
  return card.reps % 2 === 1 ? "vi-en" : "en-vi";
}

/** Rough root of a word so "tripped", "tripping", "trips" and "trip" (or "valves"/"valve") compare equal. */
function stem(word: string): string {
  let w = word.toLowerCase().replace(/'s$/, "");
  for (const suffix of ["ing", "ed", "es", "s", "e"]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return /([bcdfghjklmnpqrstvwxz])\1$/.test(w) ? w.slice(0, -1) : w;
}

function levenshtein(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

/** Hide the word or phrase (any inflection, any case) in an example sentence. */
export function blankWord(example: string, word: string): string {
  const target = words(word).map(stem);
  if (target.length === 0) return example;
  const found = [...example.matchAll(/[\p{L}\p{N}']+/gu)];
  let out = "";
  let last = 0;
  for (let i = 0; i + target.length <= found.length; i++) {
    const span = found.slice(i, i + target.length);
    if (span.every((m, k) => stem(m[0]) === target[k])) {
      const start = span[0].index!;
      const end = span[span.length - 1].index! + span[span.length - 1][0].length;
      out += example.slice(last, start) + "____";
      last = end;
      i += target.length - 1;
    }
  }
  return out + example.slice(last);
}

/** Is the learner's answer the target word/phrase? Case, inflections and one typo in words of 6+ letters are forgiven. */
export function checkAnswer(answer: string, target: string): boolean {
  const a = words(answer);
  const t = words(target);
  if (t.length === 0 || a.length !== t.length) return false;
  return t.every((tw, i) => stem(a[i]) === stem(tw) || (tw.length >= 6 && levenshtein(a[i], tw) <= 1));
}
