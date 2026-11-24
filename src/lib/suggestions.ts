export interface SuggestedVideo {
  id: string;
  title: string;
  author: string;
  category: "work" | "life" | "news";
  level: "B1" | "B2" | "C1";
  minutes: number;
}

/** Every id here was checked to have English captions (2026-11-24). */
export const SUGGESTED_VIDEOS: SuggestedVideo[] = [
  { id: "BSABmr8hX7s", title: "Talking about films — Real Easy English", author: "BBC Learning English", category: "life", level: "B1", minutes: 6 },
  { id: "iISY9FgeYpU", title: "Future perfect, or future perfect continuous?", author: "BBC Learning English", category: "news", level: "B1", minutes: 3 },
  { id: "Pej48NfVg2I", title: "How are influencers affecting politics? — 6 Minute English", author: "BBC Learning English", category: "news", level: "B2", minutes: 6 },
  { id: "doOlP7NLUwc", title: "First treasure recovered from $20bn sunken ship", author: "BBC Learning English", category: "news", level: "B2", minutes: 7 },
  { id: "eIho2S0ZahI", title: "How to speak so that people want to listen", author: "Julian Treasure · TED", category: "work", level: "B2", minutes: 10 },
  { id: "H14bBuluwB8", title: "Grit: the power of passion and perseverance", author: "Angela Lee Duckworth · TED", category: "work", level: "B2", minutes: 6 },
  { id: "fLJsdqxnZb0", title: "The happy secret to better work", author: "Shawn Achor · TED", category: "work", level: "C1", minutes: 12 },
  { id: "qp0HIF3SfI4", title: "How great leaders inspire action", author: "Simon Sinek · TED", category: "work", level: "C1", minutes: 19 },
  { id: "arj7oStGLkU", title: "Inside the mind of a master procrastinator", author: "Tim Urban · TED", category: "work", level: "B2", minutes: 14 },
  { id: "c0KYU2j0TM4", title: "The power of introverts", author: "Susan Cain · TED", category: "work", level: "C1", minutes: 19 },
  { id: "UF8uR6Z6KLc", title: "Steve Jobs' 2005 Stanford commencement address", author: "Stanford", category: "work", level: "B2", minutes: 15 },
  { id: "RcGyVTAoXEU", title: "How to make stress your friend", author: "Kelly McGonigal · TED", category: "life", level: "B2", minutes: 14 },
  { id: "Ks-_Mh1QhMc", title: "Your body language may shape who you are", author: "Amy Cuddy · TED", category: "life", level: "C1", minutes: 21 },
  { id: "iCvmsMzlF7o", title: "The power of vulnerability", author: "Brené Brown · TED", category: "life", level: "C1", minutes: 21 },
  { id: "iG9CE55wbtY", title: "Do schools kill creativity?", author: "Sir Ken Robinson · TED", category: "life", level: "C1", minutes: 20 },
  { id: "86x-u-tz0MA", title: "Your elusive creative genius", author: "Elizabeth Gilbert · TED", category: "life", level: "C1", minutes: 19 },
];

export const CATEGORY_LABEL: Record<string, string> = {
  work: "Công việc",
  life: "Cuộc sống",
  news: "Tin tức & ngữ pháp",
  other: "Khác",
};
