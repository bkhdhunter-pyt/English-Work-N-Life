import { dictionary } from "cmu-pronouncing-dictionary";

// ARPAbet → IPA (General American). Vowels keyed without stress digit; AH/ER depend on stress.
const VOWELS: Record<string, string> = {
  AA: "ɑ", AE: "æ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", EY: "eɪ",
  IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u",
};
const CONSONANTS: Record<string, string> = {
  B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ", K: "k", L: "l",
  M: "m", N: "n", NG: "ŋ", P: "p", R: "r", S: "s", SH: "ʃ", T: "t", TH: "θ", V: "v",
  W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
// Legal English syllable onsets (ARPAbet), used to place stress marks (maximal onset principle).
const ONSETS = new Set(
  [
    "P R", "P L", "B R", "B L", "T R", "T W", "D R", "D W", "K R", "K L", "K W", "G R", "G L", "G W",
    "F R", "F L", "TH R", "TH W", "SH R", "S P", "S T", "S K", "S M", "S N", "S L", "S W", "S F",
    "S P R", "S P L", "S T R", "S K R", "S K W", "S K L", "P Y", "B Y", "K Y", "F Y", "M Y", "V Y", "HH Y",
  ],
);

function vowelIpa(base: string, stress: string): string {
  if (base === "AH") return stress === "0" ? "ə" : "ʌ";
  if (base === "ER") return stress === "0" ? "ər" : "ɜr";
  return VOWELS[base] ?? "";
}

/** Convert one CMU pronunciation string (e.g. "T AH0 D EY1") to IPA with stress marks. */
export function arpabetToIpa(arpa: string): string {
  const phones = arpa.trim().split(/\s+/);
  const isVowel = (p: string) => /\d$/.test(p);
  const vowelCount = phones.filter(isVowel).length;
  const out: string[] = phones.map((p) => {
    if (isVowel(p)) return vowelIpa(p.slice(0, -1), p.slice(-1));
    return CONSONANTS[p] ?? "";
  });
  if (vowelCount <= 1) return out.join("");

  const marks = new Map<number, string>(); // insert before phone index
  let prevVowel = -1;
  phones.forEach((p, i) => {
    if (!isVowel(p)) return;
    const stress = p.slice(-1);
    if (stress === "1" || stress === "2") {
      const cluster = phones.slice(prevVowel + 1, i);
      let onsetLen = 0;
      if (prevVowel === -1) onsetLen = cluster.length; // word-initial: whole cluster is the onset
      else {
        for (let n = Math.min(3, cluster.length); n >= 1; n--) {
          const cand = cluster.slice(cluster.length - n).join(" ");
          if (n === 1 || ONSETS.has(cand)) {
            onsetLen = n;
            break;
          }
        }
      }
      marks.set(i - onsetLen, stress === "1" ? "ˈ" : "ˌ");
    }
    prevVowel = i;
  });
  return out.map((sym, i) => (marks.get(i) ?? "") + sym).join("");
}

export function normalizeForLookup(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "")
    .replace(/^'+|'+$/g, "");
}

/** IPA for a single word, or null when the word is not in the CMU dictionary. */
export function wordToIpa(word: string): string | null {
  const key = normalizeForLookup(word);
  if (!key) return null;
  const arpa = dictionary[key];
  if (arpa) return arpabetToIpa(arpa);
  if (key.endsWith("'s") && dictionary[key.slice(0, -2)]) return arpabetToIpa(dictionary[key.slice(0, -2)]) + "z";
  return null;
}

/** IPA per whitespace-separated word of a sentence. */
export function sentenceIpa(text: string): (string | null)[] {
  return text.split(/\s+/).filter(Boolean).map(wordToIpa);
}
