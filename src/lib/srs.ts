export interface SrsState {
  ease: number;
  /** Days until the next review. */
  interval: number;
  reps: number;
  lapses: number;
  /** Epoch ms when the card is due. */
  due: number;
}

/** 0 = Again, 1 = Hard, 2 = Good, 3 = Easy */
export type Grade = 0 | 1 | 2 | 3;

const DAY = 86_400_000;
const MIN_EASE = 1.3;

export function newCard(now: Date = new Date()): SrsState {
  return { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now.getTime() };
}

/** SM-2 style scheduling. Again/Hard always come back tomorrow. */
export function review<T extends SrsState>(card: T, grade: Grade, now: Date = new Date()): T {
  let { ease, interval, reps, lapses } = card;
  if (grade === 0) {
    ease = Math.max(MIN_EASE, ease - 0.2);
    reps = 0;
    lapses += 1;
    interval = 1;
  } else if (grade === 1) {
    ease = Math.max(MIN_EASE, ease - 0.15);
    reps += 1;
    interval = 1;
  } else {
    if (reps === 0) interval = grade === 3 ? 4 : 1;
    else if (reps === 1) interval = grade === 3 ? 8 : 6;
    else interval = Math.round(interval * ease * (grade === 3 ? 1.3 : 1));
    if (grade === 3) ease += 0.15;
    reps += 1;
  }
  return { ...card, ease: Math.round(ease * 100) / 100, interval, reps, lapses, due: now.getTime() + interval * DAY };
}
