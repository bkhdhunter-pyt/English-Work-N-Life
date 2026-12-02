import type { TutorTopic } from "./types";

/** Built-in conversation topics. {name} in openers is replaced with the learner's name. */
export const DEFAULT_TOPICS: TutorTopic[] = [
  // ---------- Onshore: life, interests, growth ----------
  {
    id: "ai-tech",
    mode: "onshore",
    title: "AI & technology",
    title_vi: "AI & công nghệ",
    angle: "How AI and new tech are changing work, life and the energy industry; tools he tries; hopes and worries.",
    register: "casual",
    openers: ["Hey {name}! Have you played with any new AI tools lately? I'm curious what you actually use them for."],
  },
  {
    id: "growth-habits",
    mode: "onshore",
    title: "Personal growth & habits",
    title_vi: "Phát triển bản thân & thói quen",
    angle: "Routines during time off, health, learning goals, balancing family and rest between hitches.",
    register: "casual",
    openers: ["Welcome back home, {name}! How do you usually spend the first few days after a hitch?"],
  },
  {
    id: "leadership",
    mode: "onshore",
    title: "Leadership",
    title_vi: "Lãnh đạo",
    angle: "Leadership ideas, books, leaders he admires, lessons from leading teams offshore, reflections from a calmer distance.",
    register: "professional",
    openers: ["{name}, now that you have some distance from the platform, what's one leadership lesson from the last hitch?"],
  },
  {
    id: "football",
    mode: "onshore",
    title: "Football",
    title_vi: "Bóng đá",
    angle: "Matches, teams, players, tactics, Vietnamese and world football, watching with friends.",
    register: "casual",
    openers: ["Hey {name}! Did you catch any good matches this week? Who are you backing this season?"],
  },
  {
    id: "current-news",
    mode: "onshore",
    title: "Current news",
    title_vi: "Tin tức thời sự",
    angle: "A news story he tells about or pastes in (Vietnam, world, AI, football, oil & gas); discuss facts, opinions, impact.",
    register: "casual",
    openers: ["What's a news story that caught your eye recently, {name}? Tell me about it, or paste the headline."],
  },
  {
    id: "free-onshore",
    mode: "onshore",
    title: "Free talk",
    title_vi: "Nói tự do",
    angle: "Anything he wants to talk about; follow his lead.",
    register: "casual",
    openers: ["Hi {name}! What's on your mind today? We can talk about anything."],
  },
  // ---------- Offshore: real work on the platform ----------
  {
    id: "daily-ops",
    mode: "offshore",
    title: "Daily operations",
    title_vi: "Công việc hằng ngày: đã xong / đang làm / sắp làm",
    angle: "What was done today, what is ongoing, what is planned next; priorities, risks, coordination.",
    register: "professional",
    openers: ["Good to see you, {name}. Let's walk through the day: what got done, what's still ongoing, and what's next?"],
  },
  {
    id: "people-mgmt",
    mode: "offshore",
    title: "People management",
    title_vi: "Quản lý con người",
    angle: "Team members, conflicts, coaching, performance conversations, motivation, crew changes.",
    register: "professional",
    openers: ["{name}, how's the crew doing this hitch? Anyone you're coaching or any situation you're thinking about?"],
  },
  {
    id: "reporting",
    mode: "offshore",
    title: "Reporting",
    title_vi: "Báo cáo: DOR, bàn giao ca, sự cố, email lên bờ",
    angle: "Daily Operations Report, handover notes, incident reports, emails to onshore management; clear, formal wording.",
    register: "formal",
    openers: ["Let's work on a report, {name}. Which one is it today: the DOR, a handover note, an incident report or an email to town?"],
  },
  {
    id: "meetings",
    mode: "offshore",
    title: "Meetings",
    title_vi: "Họp với quản lý, nhà thầu, nhà cung cấp",
    angle: "Morning meetings, calls with onshore management, vendors and contractors; updates, requests, pushing back politely.",
    register: "professional",
    openers: ["{name}, any meeting coming up with management, a vendor or a contractor? Let's prepare what you want to say."],
  },
  {
    id: "safety-talk",
    mode: "offshore",
    title: "Safety talk",
    title_vi: "An toàn: toolbox talk, PTW/MoC, bài học kinh nghiệm",
    angle: "Toolbox talks, permit-to-work and MoC discussions, near misses, lessons learnt; firm but encouraging tone.",
    register: "professional",
    openers: ["Safety first, {name}. Is there a toolbox talk, a permit discussion or a lesson learnt you'd like to practise?"],
  },
  {
    id: "free-offshore",
    mode: "offshore",
    title: "Free talk (work)",
    title_vi: "Nói tự do về công việc",
    angle: "Any work topic he brings up; follow his lead.",
    register: "professional",
    openers: ["Hi {name}. What's on your mind at work today?"],
  },
];

/** "Diễn tập trước ca": the tutor plays the real audience while Tùng rehearses what he is about to say. */
export const REHEARSAL_TOPICS: TutorTopic[] = [
  {
    id: "morning-meeting",
    mode: "offshore",
    title: "Rehearse: morning meeting",
    title_vi: "Diễn tập: họp sáng",
    angle: "Daily update in the morning meeting: status, issues, plans for the day, help needed.",
    register: "professional",
    openers: ["Morning, {name}. Operations, you're up — what's the status this morning?"],
    rehearsal: {
      audience: "the OIM (Offshore Installation Manager) chairing the morning meeting with the department heads",
      goal: "giving his operations update in the morning meeting",
    },
  },
  {
    id: "shift-handover",
    mode: "offshore",
    title: "Rehearse: shift handover",
    title_vi: "Diễn tập: bàn giao ca",
    angle: "Handover to the incoming supervisor: plant status, open permits, ongoing jobs, risks, what to watch.",
    register: "professional",
    openers: ["Hey {name}, I'm taking over from you. Walk me through it — what do I need to know?"],
    rehearsal: {
      audience: "the incoming shift supervisor taking over from him",
      goal: "handing over the shift: plant status, open permits, ongoing jobs, risks",
    },
  },
  {
    id: "report-onshore",
    mode: "offshore",
    title: "Rehearse: report to onshore",
    title_vi: "Diễn tập: báo cáo lên bờ",
    angle: "Phone call or email to the onshore Operations Manager: what happened, impact, actions, support needed.",
    register: "formal",
    openers: ["Hello {name}, it's the Operations Manager here in town. Go ahead with your update."],
    rehearsal: {
      audience: "the onshore Operations Manager on a phone call",
      goal: "reporting the platform situation to onshore management: what happened, impact, actions, support needed",
    },
  },
];

export const topicById = (id: string, custom: TutorTopic[] = []): TutorTopic | undefined =>
  DEFAULT_TOPICS.find((t) => t.id === id) ?? REHEARSAL_TOPICS.find((t) => t.id === id) ?? custom.find((t) => t.id === id);

export const openerFor = (topic: TutorTopic, name: string, seed = 0): string =>
  topic.openers[Math.abs(seed) % topic.openers.length].replaceAll("{name}", name);
