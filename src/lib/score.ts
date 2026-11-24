export type WordStatus = "correct" | "close" | "wrong" | "missing";

export interface WordResult {
  word: string;
  status: WordStatus;
  heard?: string;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
  "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function numberWord(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ONES[n % 10] : "");
  if (n === 100) return "onehundred";
  return String(n);
}

/** Comparison form of a word: lowercase, straight apostrophes, no punctuation, small numbers spelled out. */
export function normalizeWord(w: string): string {
  const s = w.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9']/g, "").replace(/^'+|'+$/g, "");
  return /^\d+$/.test(s) ? numberWord(Number(s)) : s;
}

/** Display tokens of a sentence: whitespace-separated, hyphenated words split, punctuation-only tokens dropped. */
export function splitWords(text: string): string[] {
  return text
    .split(/\s+|(?<=[A-Za-z])[-–—](?=[A-Za-z])/)
    .filter((t) => t && normalizeWord(t) !== "");
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function isClose(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (lev(a, b) / Math.max(a.length, b.length) <= 0.34) return true;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  return p >= 5 && p / Math.min(a.length, b.length) >= 0.6;
}

/** Word-level alignment of what the learner said (hyp) against the reference sentence. */
export function alignWords(ref: string[], hyp: string[]): WordResult[] {
  const R = ref.map(normalizeWord);
  const H = hyp.map(normalizeWord);
  const subCost = (i: number, j: number) => (R[i] === H[j] ? 0 : isClose(R[i], H[j]) ? 0.5 : 1);
  const n = R.length;
  const m = H.length;
  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => i + j));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      dp[i][j] = Math.min(dp[i - 1][j - 1] + subCost(i - 1, j - 1), dp[i - 1][j] + 1, dp[i][j - 1] + 1);

  const out: WordResult[] = [];
  let i = n;
  let j = m;
  while (i > 0) {
    if (j > 0 && dp[i][j] === dp[i - 1][j - 1] + subCost(i - 1, j - 1)) {
      const c = subCost(i - 1, j - 1);
      out.push({
        word: ref[i - 1],
        status: c === 0 ? "correct" : c === 0.5 ? "close" : "wrong",
        ...(c === 0 ? {} : { heard: hyp[j - 1] }),
      });
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j] + 1) {
      out.push({ word: ref[i - 1], status: "missing" });
      i--;
    } else {
      j--; // extra word the learner said: ignored
    }
  }
  return out.reverse();
}

/** 0–100 score: correct = 1, close = 0.5. */
export function accuracy(results: WordResult[]): number {
  if (results.length === 0) return 0;
  const pts = results.reduce((s, r) => s + (r.status === "correct" ? 1 : r.status === "close" ? 0.5 : 0), 0);
  return Math.round((pts / results.length) * 100);
}

export function scoreSentence(reference: string, heard: string): { results: WordResult[]; accuracy: number } {
  const results = alignWords(splitWords(reference), splitWords(heard));
  return { results, accuracy: accuracy(results) };
}
