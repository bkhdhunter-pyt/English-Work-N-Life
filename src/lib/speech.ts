"use client";

export interface VoicePrefs {
  accent: "en-US" | "en-GB";
  gender: "female" | "male";
  rate: number;
}

export const DEFAULT_VOICE: VoicePrefs = { accent: "en-US", gender: "female", rate: 1 };
export const VOICE_KEY = "ewl-voice";

export function loadVoicePrefs(): VoicePrefs {
  try {
    return { ...DEFAULT_VOICE, ...JSON.parse(localStorage.getItem(VOICE_KEY) || "{}") };
  } catch {
    return DEFAULT_VOICE;
  }
}

const FEMALE = /female|woman|zira|aria|jenny|samantha|susan|hazel|libby|sonia|emma|ava|serena|karen|moira|tessa|fiona|victoria|allison|michelle/i;
const MALE = /\bmale\b|\bman\b|david|mark|guy|ryan|george|daniel|alex|fred|thomas|christopher|eric|roger|steffan|brian|andrew/i;

/** Pick the best installed voice for accent + gender (prefers neural "Natural"/"Online" voices). */
export function pickVoice(prefs: VoicePrefs): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").startsWith("en"));
  const score = (v: SpeechSynthesisVoice) => {
    let s = 0;
    if (v.lang.replace("_", "-") === prefs.accent) s += 10;
    if (/natural|online|neural|premium|enhanced/i.test(v.name)) s += 5;
    const female = FEMALE.test(v.name);
    const male = !female && MALE.test(v.name);
    if (prefs.gender === "female" ? female : male) s += 3;
    if (/google/i.test(v.name)) s += 1;
    return s;
  };
  return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Speak text with the learner's preferred voice; resolves when finished. */
export function speak(text: string, prefs: VoicePrefs = loadVoicePrefs(), rateOverride?: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === "undefined") return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(prefs);
    if (v) u.voice = v;
    u.lang = v?.lang ?? prefs.accent;
    u.rate = rateOverride ?? prefs.rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
