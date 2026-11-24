import type { CaptionEvent, LessonSource, Sentence, TimedWord } from "./types";

const ABBREVIATIONS = new Set([
  "mr.", "mrs.", "ms.", "dr.", "prof.", "st.", "sr.", "jr.", "vs.", "etc.", "e.g.", "i.e.",
  "u.s.", "u.k.", "u.n.", "a.m.", "p.m.", "no.", "mt.", "inc.", "ltd.", "co.",
]);

const SOUND_TAG = /\[[^\]]*\]|\((?:[^)]*?\b(?:music|applause|laughter|laughs|audience|cheering|inaudible|silence)\b[^)]*)\)|♪+/gi;
const PAUSE_MS = 1000;
const MAX_UNPUNCTUATED_WORDS = 18;
const TAIL_MS = 800;

const round = (ms: number) => Math.round(ms) / 1000;

function cleanCaption(text: string): string {
  return text
    .replace(SOUND_TAG, " ")
    .replace(/^\s*(?:>>|-)\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when `word` closes a sentence, given the word that follows (if any). */
function endsSentence(word: string, next: string | undefined): boolean {
  const core = word.replace(/["'”’)\]]+$/, "");
  if (/[?!…]$/.test(core)) return true;
  if (!core.endsWith(".")) return false;
  if (ABBREVIATIONS.has(core.toLowerCase())) return false;
  if (/^[A-Z]\.$/.test(core)) return false; // initials like "J."
  if (next === undefined) return true;
  return /^["'“‘(\[]?[A-Z0-9]/.test(next);
}

interface Token {
  text: string;
  event: number;
  from: number; // char offset inside the event text
  to: number; // exclusive
}

/** Human-made captions: join cues, split on sentence punctuation, interpolate times per character. */
export function sentencesFromManual(events: CaptionEvent[]): Sentence[] {
  const cleaned = events.map((e) => ({ ...e, text: cleanCaption(e.text) }));
  const tokens: Token[] = [];
  cleaned.forEach((ev, ei) => {
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(ev.text))) tokens.push({ text: m[0], event: ei, from: m.index, to: m.index + m[0].length });
  });

  const timeAt = (t: Token, edge: "start" | "end") => {
    const ev = cleaned[t.event];
    const len = Math.max(1, ev.text.length);
    const pos = edge === "start" ? t.from : t.to;
    return ev.startMs + (pos / len) * ev.durMs;
  };

  const out: Sentence[] = [];
  let startTok = 0;
  tokens.forEach((tok, i) => {
    if (!endsSentence(tok.text, tokens[i + 1]?.text) && i !== tokens.length - 1) return;
    const group = tokens.slice(startTok, i + 1);
    out.push({
      index: out.length,
      start: round(timeAt(group[0], "start")),
      end: round(timeAt(group[group.length - 1], "end")),
      text: group.map((g) => g.text).join(" "),
    });
    startTok = i + 1;
  });
  return clampOverlaps(out);
}

function clampOverlaps(list: Sentence[]): Sentence[] {
  for (let i = 0; i < list.length - 1; i++) {
    if (list[i].end > list[i + 1].start) list[i].end = Math.max(list[i].start, list[i + 1].start);
  }
  return list;
}

const norm = (w: string) => w.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, "");

/**
 * Auto captions: words carry start times. With `punctuated` (same words plus punctuation),
 * sentence boundaries come from it; otherwise cut on pauses or every 18 words.
 */
export function sentencesFromWords(words: TimedWord[], punctuated?: string, endMs?: number): Sentence[] {
  const clean = words.filter((w) => norm(w.text) !== "" && !/^\[.*\]$/.test(w.text));
  if (clean.length === 0) return [];
  const lastEnd = endMs ?? clean[clean.length - 1].startMs + TAIL_MS;
  const endOf = (wi: number) => (wi + 1 < clean.length ? clean[wi + 1].startMs : lastEnd);

  // groups: [firstWordIndex, lastWordIndex, text]
  const groups: [number, number, string][] = [];

  if (punctuated && punctuated.trim()) {
    const ptoks = punctuated.trim().split(/\s+/);
    let wi = 0;
    let groupStart = 0;
    let groupText: string[] = [];
    ptoks.forEach((pt, pi) => {
      const key = norm(pt);
      // advance wi to the matching raw word (small lookahead tolerates edits)
      if (key) {
        for (let look = 0; look < 4 && wi + look < clean.length; look++) {
          if (norm(clean[wi + look].text) === key) {
            wi += look;
            break;
          }
        }
      }
      groupText.push(pt);
      const lastIdx = Math.min(wi, clean.length - 1);
      if (endsSentence(pt, ptoks[pi + 1]) || pi === ptoks.length - 1) {
        groups.push([groupStart, lastIdx, groupText.join(" ")]);
        groupStart = Math.min(lastIdx + 1, clean.length - 1);
        groupText = [];
      }
      if (key) wi = Math.min(wi + 1, clean.length);
    });
  } else {
    let first = 0;
    for (let i = 0; i < clean.length; i++) {
      const gap = i + 1 < clean.length ? clean[i + 1].startMs - clean[i].startMs : Infinity;
      if (gap > PAUSE_MS || i - first + 1 >= MAX_UNPUNCTUATED_WORDS || i === clean.length - 1) {
        groups.push([first, i, clean.slice(first, i + 1).map((w) => w.text).join(" ")]);
        first = i + 1;
      }
    }
  }

  return groups
    .filter(([, , text]) => text.trim() !== "")
    .map(([a, b, text], index) => ({
      index,
      start: round(clean[a].startMs),
      end: round(Math.max(clean[a].startMs, endOf(b))),
      text,
    }));
}

const CONJUNCTIONS = new Set(["and", "but", "so", "because", "which", "that", "when", "or", "while", "where", "who", "if"]);

/** Split sentences longer than `max` words at the comma/conjunction closest to the middle. */
export function splitLong(s: Sentence, max = 25): Sentence[] {
  const words = s.text.split(/\s+/);
  if (words.length <= max) return [s];
  const mid = words.length / 2;
  let best = -1;
  for (let i = 2; i < words.length - 3; i++) {
    const breakAfter = /[,;:]$/.test(words[i]) || CONJUNCTIONS.has(norm(words[i + 1]));
    if (breakAfter && (best === -1 || Math.abs(i + 1 - mid) < Math.abs(best + 1 - mid))) best = i;
  }
  if (best === -1) best = Math.floor(mid) - 1;
  const leftText = words.slice(0, best + 1).join(" ");
  const rightText = words.slice(best + 1).join(" ");
  const ratio = leftText.length / (leftText.length + rightText.length);
  const cut = Math.round((s.start + (s.end - s.start) * ratio) * 1000) / 1000;
  return [
    ...splitLong({ ...s, end: cut, text: leftText }, max),
    ...splitLong({ ...s, start: cut, text: rightText }, max),
  ];
}

export interface BuildInput {
  events: CaptionEvent[];
  source: LessonSource;
  /** Punctuated transcript for auto captions (from Gemini). */
  punctuated?: string;
}

/** Full pipeline: segment → split long → renumber. */
export function buildSentences({ events, source, punctuated }: BuildInput): Sentence[] {
  let base: Sentence[];
  if (source === "asr") {
    const words = events.flatMap((e) => e.words ?? []);
    const last = events[events.length - 1];
    base = sentencesFromWords(words, punctuated, last ? last.startMs + last.durMs : undefined);
  } else {
    base = sentencesFromManual(events);
  }
  return base.flatMap((s) => splitLong(s)).map((s, index) => ({ ...s, index }));
}
