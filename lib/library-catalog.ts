import type { UiLanguage } from "@/lib/i18n";

export function libraryDescription(
  lang: UiLanguage,
  item: { description: string; descriptionTr: string; descriptionKu?: string },
) {
  if (lang === "ku") return item.descriptionKu || item.description;
  if (lang === "tr") return item.descriptionTr || item.description;
  return item.description;
}

export function libraryTitle(lang: UiLanguage, item: { title: string; titleTr: string }) {
  if (lang === "tr") return item.titleTr || item.title;
  return item.title;
}

export function librarySubtitle(lang: UiLanguage, item: { subtitle: string; subtitleTr: string }) {
  if (lang === "tr") return item.subtitleTr || item.subtitle;
  return item.subtitle;
}

/** Curated free English-learning library content (YouTube + open web). */

export type LibraryLevel = "easy" | "moderate" | "hard";

export type LibraryVideo = {
  id: string;
  title: string;
  titleTr: string;
  youtubeId: string;
  duration: string;
  level: LibraryLevel;
  rating: number;
  author: string;
  description: string;
  descriptionTr: string;
  descriptionKu: string;
};

export type LibraryArticle = {
  id: string;
  title: string;
  titleTr: string;
  url: string;
  readMinutes: number;
  level: LibraryLevel;
  rating: number;
  author: string;
  cover: string;
  description: string;
  descriptionTr: string;
  descriptionKu: string;
};

export type LibraryCourse = {
  id: string;
  title: string;
  titleTr: string;
  subtitle: string;
  subtitleTr: string;
  cover: string;
  level: LibraryLevel;
  rating: number;
  author: string;
  videoIds: string[];
  articleIds: string[];
  setId?: string;
};

export type LibrarySet = {
  id: string;
  title: string;
  titleTr: string;
  subtitle: string;
  subtitleTr: string;
  cover: string;
  level: LibraryLevel;
  rating: number;
  author: string;
  /** Seed words for one-tap import into the user's deck. */
  words: Array<{ target: string; translation: string; example?: string }>;
};

export const LIBRARY_VIDEOS: LibraryVideo[] = [
  {
    id: "bbc-pronunciation",
    title: "Complete guide to English pronunciation",
    titleTr: "İngilizce telaffuzun tam rehberi",
    youtubeId: "QxQUapA-2w4",
    duration: "75:00",
    level: "moderate",
    rating: 5,
    author: "BBC Learning English",
    description: "All 44 sounds of English — vowels, consonants, and diphthongs — in one free BBC lesson.",
    descriptionTr: "İngilizcenin 44 sesinin tamamı — ünlüler, ünsüzler ve ikili ünlüler — ücretsiz BBC dersinde.",
    descriptionKu: "Hemû 44 dengên Îngilîzî — dengdêr, dengdar û diphthong — di dersa belaş a BBC de.",
  },
  {
    id: "ted-bilingual-brain",
    title: "The benefits of a bilingual brain",
    titleTr: "İki dilli beynin faydaları",
    youtubeId: "MMmOLN5zBLY",
    duration: "5:03",
    level: "easy",
    rating: 5,
    author: "TED-Ed",
    description: "A short animated TED-Ed talk about how bilingualism shapes the mind.",
    descriptionTr: "İkidilliliğin zihni nasıl şekillendirdiğine dair kısa animasyonlu TED-Ed konuşması.",
    descriptionKu: "Axaftinek kurt a TED-Ed a anîmekirî li ser ku duzimanî çawa mêjî teşe dike.",
  },
  {
    id: "ted-creativity",
    title: "Do schools kill creativity?",
    titleTr: "Okullar yaratıcılığı öldürüyor mu?",
    youtubeId: "iG9CE55wbtY",
    duration: "19:24",
    level: "hard",
    rating: 5,
    author: "TED",
    description: "Sir Ken Robinson’s famous TED talk — rich listening practice for advanced learners.",
    descriptionTr: "Sir Ken Robinson’ın ünlü TED konuşması — ileri seviye dinleme pratiği.",
    descriptionKu: "Axaftina navdar a Sir Ken Robinson — pratîka guhdariyê ji bo fêrgehan a pêşketî.",
  },
  {
    id: "ted-ed-languages",
    title: "How languages evolve",
    titleTr: "Diller nasıl evrilir?",
    youtubeId: "iWDKsHm6gTA",
    duration: "4:29",
    level: "easy",
    rating: 5,
    author: "TED-Ed",
    description: "A clear, animated intro to language change — great for vocabulary in context.",
    descriptionTr: "Dil değişimine net, animasyonlu bir giriş — bağlam içinde kelime için ideal.",
    descriptionKu: "Destpêkek zelal û anîmekirî ya guherîna ziman — ji bo peyvan di kontekstê de îdeal.",
  },
  {
    id: "bbc-6min-news",
    title: "The English We Speak — catch-up phrases",
    titleTr: "The English We Speak — günlük ifadeler",
    youtubeId: "OIu7_Uo8_qE",
    duration: "3:12",
    level: "easy",
    rating: 5,
    author: "BBC Learning English",
    description: "Short BBC clips for natural spoken English and everyday phrases.",
    descriptionTr: "Doğal konuşma ve günlük ifadeler için kısa BBC klipleri.",
    descriptionKu: "Klîpên kurt ên BBC ji bo Îngilîziya xwezayî û îfadeyên rojane.",
  },
  {
    id: "crash-course-lang",
    title: "What is language? (Crash Course Linguistics)",
    titleTr: "Dil nedir? (Crash Course Dilbilim)",
    youtubeId: "3yAXUTARBEg",
    duration: "11:18",
    level: "moderate",
    rating: 5,
    author: "CrashCourse",
    description: "Friendly intro to linguistics — useful academic English for intermediate learners.",
    descriptionTr: "Dilbilime samimi giriş — orta seviye için akademik İngilizce.",
    descriptionKu: "Destpêkek dostane ya zimanînasiyê — Îngilîziya akademîk ji bo asta navîn.",
  },
];

export const LIBRARY_ARTICLES: LibraryArticle[] = [
  {
    id: "voa-hello",
    title: "Let's Learn English — Lesson 1: Hello!",
    titleTr: "Let's Learn English — Ders 1: Merhaba!",
    url: "https://learningenglish.voanews.com/a/lets-learn-english-lesson-1-hello/3790446.html",
    readMinutes: 8,
    level: "easy",
    rating: 5,
    author: "VOA Learning English",
    cover: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=640&q=80",
    description: "Free beginner dialogue lesson from Voice of America Learning English.",
    descriptionTr: "Voice of America Learning English’ten ücretsiz başlangıç diyalog dersi.",
    descriptionKu: "Dersa diyalogê ya destpêkê ya belaş ji Voice of America Learning English.",
  },
  {
    id: "bc-email-friend",
    title: "An email from a friend (A1 reading)",
    titleTr: "Bir arkadaştan e-posta (A1 okuma)",
    url: "https://learnenglish.britishcouncil.org/skills/reading/a1-reading/an-email-from-a-friend",
    readMinutes: 7,
    level: "easy",
    rating: 5,
    author: "British Council",
    cover: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=640&q=80",
    description: "Short graded reading with free exercises from the British Council.",
    descriptionTr: "British Council’tan ücretsiz alıştırmalı kısa seviyelendirilmiş okuma.",
    descriptionKu: "Xwendina kurt a asta diyarkirî bi rahênanên belaş ji British Council.",
  },
  {
    id: "bc-job-ad",
    title: "A job advertisement (A2 reading)",
    titleTr: "İş ilanı (A2 okuma)",
    url: "https://learnenglish.britishcouncil.org/skills/reading/a2-reading/job-advertisement",
    readMinutes: 10,
    level: "moderate",
    rating: 5,
    author: "British Council",
    cover: "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=640&q=80",
    description: "Practical workplace English reading — free on LearnEnglish.",
    descriptionTr: "Pratik iş yeri İngilizcesi okuması — LearnEnglish’te ücretsiz.",
    descriptionKu: "Xwendina Îngilîziya kar a pratîk — li LearnEnglish belaş.",
  },
  {
    id: "simple-wiki-english",
    title: "English language (Simple Wikipedia)",
    titleTr: "İngilizce dili (Basit Vikipedi)",
    url: "https://simple.wikipedia.org/wiki/English_language",
    readMinutes: 12,
    level: "moderate",
    rating: 4,
    author: "Simple Wikipedia",
    cover: "https://images.unsplash.com/photo-1456513080800-fbf7e7f0c47a?w=640&q=80",
    description: "Clear, free encyclopedia article written in simpler English.",
    descriptionTr: "Daha basit İngilizceyle yazılmış ücretsiz ansiklopedi maddesi.",
    descriptionKu: "Gotara ansîklopediyê ya belaş bi Îngilîziya hêsantir hatiye nivîsandin.",
  },
  {
    id: "gutenberg-alice",
    title: "Alice’s Adventures in Wonderland (public domain)",
    titleTr: "Alice Harikalar Diyarında (kamu malı)",
    url: "https://www.gutenberg.org/files/11/11-h/11-h.htm",
    readMinutes: 180,
    level: "hard",
    rating: 5,
    author: "Project Gutenberg",
    cover: "https://images.unsplash.com/photo-1512820538050-1f936d430358?w=640&q=80",
    description: "Classic public-domain novel — free forever on Project Gutenberg.",
    descriptionTr: "Klasik kamu malı roman — Project Gutenberg’te sonsuza dek ücretsiz.",
    descriptionKu: "Romana klasîk a malê giştî — li Project Gutenberg herdem belaş.",
  },
  {
    id: "nasa-students",
    title: "NASA learning resources for students",
    titleTr: "Öğrenciler için NASA öğrenme kaynakları",
    url: "https://www.nasa.gov/learning-resources/for-students-grades-9-12/",
    readMinutes: 15,
    level: "moderate",
    rating: 4,
    author: "NASA",
    cover: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=640&q=80",
    description: "Free STEM reading in real-world English from NASA education.",
    descriptionTr: "NASA eğitiminden gerçek dünya İngilizcesiyle ücretsiz STEM okuması.",
    descriptionKu: "Xwendina STEM ya belaş bi Îngilîziya cîhana rastîn ji perwerdehiya NASA.",
  },
];

export const LIBRARY_SETS: LibrarySet[] = [
  {
    id: "daily-essentials",
    title: "Daily essentials",
    titleTr: "Günlük temel kelimeler",
    subtitle: "24 everyday words",
    subtitleTr: "24 günlük kelime",
    cover: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=640&q=80",
    level: "easy",
    rating: 5,
    author: "Cyylenecards",
    words: [
      { target: "morning", translation: "sabah", example: "I drink coffee every morning." },
      { target: "evening", translation: "akşam", example: "We walk in the evening." },
      { target: "hungry", translation: "aç", example: "I'm hungry after work." },
      { target: "thirsty", translation: "susuz", example: "She feels thirsty after the run." },
      { target: "busy", translation: "meşgul", example: "Today was a busy day." },
      { target: "tired", translation: "yorgun", example: "He looks tired tonight." },
      { target: "ready", translation: "hazır", example: "Are you ready to start?" },
      { target: "late", translation: "geç", example: "Sorry, I'm late." },
      { target: "early", translation: "erken", example: "I woke up early." },
      { target: "please", translation: "lütfen", example: "Could you help me, please?" },
      { target: "thanks", translation: "teşekkürler", example: "Thanks for your help." },
      { target: "sorry", translation: "özür dilerim", example: "I'm sorry about the mistake." },
    ],
  },
  {
    id: "work-meeting",
    title: "Work & meetings",
    titleTr: "İş ve toplantılar",
    subtitle: "Office English set",
    subtitleTr: "Ofis İngilizcesi seti",
    cover: "https://images.unsplash.com/photo-1552664730-d307ca884978?w=640&q=80",
    level: "moderate",
    rating: 5,
    author: "Cyylenecards",
    words: [
      { target: "deadline", translation: "son tarih", example: "The deadline is Friday." },
      { target: "agenda", translation: "gündem", example: "What's on the agenda today?" },
      { target: "feedback", translation: "geri bildirim", example: "Thanks for the feedback." },
      { target: "update", translation: "güncelleme", example: "Can you give a quick update?" },
      { target: "schedule", translation: "program", example: "Let's schedule a call." },
      { target: "priority", translation: "öncelik", example: "This is our top priority." },
      { target: "remote", translation: "uzaktan", example: "I work remote on Fridays." },
      { target: "follow-up", translation: "takip", example: "I'll send a follow-up email." },
    ],
  },
  {
    id: "travel-survival",
    title: "Travel survival",
    titleTr: "Seyahat hayatta kalma",
    subtitle: "Airport & hotel phrases",
    subtitleTr: "Havaalanı ve otel ifadeleri",
    cover: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=640&q=80",
    level: "easy",
    rating: 5,
    author: "Cyylenecards",
    words: [
      { target: "boarding pass", translation: "boarding kartı", example: "Where is my boarding pass?" },
      { target: "gate", translation: "kapı", example: "The gate number changed." },
      { target: "luggage", translation: "bagaj", example: "My luggage is heavy." },
      { target: "reservation", translation: "rezervasyon", example: "I have a reservation." },
      { target: "check-in", translation: "giriş yapmak", example: "I'd like to check in, please." },
      { target: "direction", translation: "yön", example: "Can you give me directions?" },
      { target: "receipt", translation: "fiş", example: "Could I have a receipt?" },
      { target: "currency", translation: "para birimi", example: "What's the local currency?" },
    ],
  },
  {
    id: "power-words",
    title: "Power & persuasion",
    titleTr: "Güç ve ikna",
    subtitle: "Leadership vocabulary",
    subtitleTr: "Liderlik kelimeleri",
    cover: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=640&q=80",
    level: "hard",
    rating: 5,
    author: "Cyylenecards",
    words: [
      { target: "influence", translation: "etki", example: "She has strong influence." },
      { target: "authority", translation: "otorite", example: "He spoke with authority." },
      { target: "strategy", translation: "strateji", example: "We need a clear strategy." },
      { target: "negotiate", translation: "müzakere etmek", example: "They negotiate every deal." },
      { target: "leverage", translation: "kaldıraç / avantaj", example: "Use your leverage wisely." },
      { target: "ambition", translation: "hırs", example: "Ambition drives progress." },
    ],
  },
];

export const LIBRARY_COURSES: LibraryCourse[] = [
  {
    id: "starter-english",
    title: "Starter English path",
    titleTr: "Başlangıç İngilizce yolu",
    subtitle: "Videos + articles + first words",
    subtitleTr: "Videolar + makaleler + ilk kelimeler",
    cover: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=640&q=80",
    level: "easy",
    rating: 5,
    author: "Cyylenecards",
    videoIds: ["ted-bilingual-brain", "ted-ed-languages", "bbc-6min-news"],
    articleIds: ["voa-hello", "bc-email-friend"],
    setId: "daily-essentials",
  },
  {
    id: "listening-boost",
    title: "Listening boost",
    titleTr: "Dinleme güçlendirici",
    subtitle: "BBC, TED & Crash Course mix",
    subtitleTr: "BBC, TED ve Crash Course karışımı",
    cover: "https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=640&q=80",
    level: "moderate",
    rating: 5,
    author: "Cyylenecards",
    videoIds: ["bbc-pronunciation", "bbc-6min-news", "crash-course-lang", "ted-creativity"],
    articleIds: ["bc-job-ad", "simple-wiki-english"],
    setId: "work-meeting",
  },
  {
    id: "travel-ready",
    title: "Travel-ready English",
    titleTr: "Seyahate hazır İngilizce",
    subtitle: "Practical words for trips",
    subtitleTr: "Seyahat için pratik kelimeler",
    cover: "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=640&q=80",
    level: "easy",
    rating: 5,
    author: "Cyylenecards",
    videoIds: ["ted-ed-languages", "bbc-6min-news"],
    articleIds: ["bc-email-friend", "voa-hello"],
    setId: "travel-survival",
  },
];

export function youtubeThumb(youtubeId: string) {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function getVideo(id: string) {
  return LIBRARY_VIDEOS.find((item) => item.id === id) || null;
}

export function getArticle(id: string) {
  return LIBRARY_ARTICLES.find((item) => item.id === id) || null;
}

export function getCourse(id: string) {
  return LIBRARY_COURSES.find((item) => item.id === id) || null;
}

export function getSet(id: string) {
  return LIBRARY_SETS.find((item) => item.id === id) || null;
}

export function levelColor(level: LibraryLevel) {
  if (level === "easy") return { bg: "#66BB6A", label: "easy" };
  if (level === "moderate") return { bg: "#26A69A", label: "moderate" };
  return { bg: "#EF5350", label: "hard" };
}
