/** Closed Lucide set for flashcard panels. Names must exist in lucide-react 0.468. */

export const ICON_KEYS = [
  "Apple",
  "ArrowLeftRight",
  "Baby",
  "Backpack",
  "Banana",
  "Banknote",
  "BedDouble",
  "Beer",
  "Bell",
  "Bike",
  "Bird",
  "BookOpen",
  "Brain",
  "Briefcase",
  "Bug",
  "Building2",
  "Bus",
  "Cake",
  "Calculator",
  "Calendar",
  "Camera",
  "Car",
  "Carrot",
  "Cat",
  "Cherry",
  "Circle",
  "CircleHelp",
  "Clock",
  "Cloud",
  "CloudRain",
  "Clover",
  "Coffee",
  "Coins",
  "Compass",
  "Cookie",
  "Croissant",
  "Crown",
  "Dog",
  "Droplets",
  "Dumbbell",
  "Ear",
  "Eye",
  "Feather",
  "Fingerprint",
  "Fish",
  "Flag",
  "Flame",
  "Flower2",
  "Footprints",
  "Frown",
  "Gamepad2",
  "Gavel",
  "Gem",
  "Gift",
  "GlassWater",
  "Globe",
  "GraduationCap",
  "Grape",
  "Hammer",
  "Hand",
  "Handshake",
  "Headphones",
  "Heart",
  "HeartPulse",
  "Hospital",
  "House",
  "IceCreamCone",
  "Key",
  "Lamp",
  "Languages",
  "Laptop",
  "Leaf",
  "Lightbulb",
  "Lock",
  "Luggage",
  "Mail",
  "MapPin",
  "Meh",
  "MessageCircle",
  "Mic",
  "Moon",
  "Mountain",
  "Music",
  "Palette",
  "PawPrint",
  "Pencil",
  "Phone",
  "Pill",
  "Pizza",
  "Plane",
  "Puzzle",
  "Rainbow",
  "Rocket",
  "Sandwich",
  "Scale",
  "School",
  "Scissors",
  "Search",
  "Shield",
  "ShieldAlert",
  "Ship",
  "Shirt",
  "Shuffle",
  "Smile",
  "Snowflake",
  "Sofa",
  "Sparkles",
  "Split",
  "Star",
  "Stethoscope",
  "Store",
  "Sun",
  "Syringe",
  "Target",
  "Thermometer",
  "ThumbsUp",
  "TrainFront",
  "TreePine",
  "Trophy",
  "Umbrella",
  "User",
  "Users",
  "Utensils",
  "Wallet",
  "Waves",
  "Wine",
  "Wrench",
  "Zap",
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

const ICON_SET = new Set<string>(ICON_KEYS);

/** Decorative defaults the model loves — only keep if the lemma itself asks for them. */
const WEAK_ICONS = new Set<IconKey>([
  "Heart",
  "Star",
  "Smile",
  "Sparkles",
  "Rainbow",
  "Flower2",
  "Clover",
  "Gem",
  "Gift",
]);

const ALIASES: Record<string, IconKey> = {
  handcuffs: "Gavel",
  handcuff: "Gavel",
  home: "House",
  house: "House",
  train: "TrainFront",
  icecream: "IceCreamCone",
  icecreamcone: "IceCreamCone",
  help: "CircleHelp",
  question: "CircleHelp",
  bookopen: "BookOpen",
  treepine: "TreePine",
  mappin: "MapPin",
  gamepad: "Gamepad2",
  gamepad2: "Gamepad2",
  heartpulse: "HeartPulse",
  shieldalert: "ShieldAlert",
  thumbsup: "ThumbsUp",
  arrowleftright: "ArrowLeftRight",
  split: "Split",
  scale: "Scale",
  meh: "Meh",
  frown: "Frown",
  shuffle: "Shuffle",
};

/**
 * Lemma → icon. Checked BEFORE any AI candidate so “ambivalent→Heart” cannot win.
 * Prefer concrete metaphors Google Image–style learners would recognize.
 */
const WORD_ICONS: Record<string, IconKey> = {
  // concrete
  apple: "Apple",
  baby: "Baby",
  banana: "Banana",
  beer: "Beer",
  bell: "Bell",
  bicycle: "Bike",
  bike: "Bike",
  bird: "Bird",
  ball: "Circle",
  basketball: "Circle",
  book: "BookOpen",
  brain: "Brain",
  // Kurmanji ball (Turkish gloss "top" matched via MEANING_HINTS)
  gog: "Circle",
  topa: "Circle",
  football: "Circle",
  soccer: "Circle",
  // Kurmanji mouse / common classroom nouns
  mışk: "PawPrint",
  mişk: "PawPrint",
  muşk: "PawPrint",
  misk: "PawPrint",
  pirtûk: "BookOpen",
  pirtuk: "BookOpen",
  qelem: "Pencil",
  kaxez: "Feather",
  kaxezê: "Feather",
  bus: "Bus",
  cake: "Cake",
  calendar: "Calendar",
  camera: "Camera",
  car: "Car",
  cat: "Cat",
  cherry: "Cherry",
  clock: "Clock",
  cloud: "Cloud",
  coffee: "Coffee",
  coin: "Coins",
  coins: "Coins",
  cookie: "Cookie",
  crown: "Crown",
  dog: "Dog",
  ear: "Ear",
  eye: "Eye",
  fire: "Flame",
  fish: "Fish",
  flag: "Flag",
  flame: "Flame",
  flower: "Flower2",
  gift: "Gift",
  globe: "Globe",
  grape: "Grape",
  hammer: "Hammer",
  hand: "Hand",
  handshake: "Handshake",
  heart: "Heart",
  home: "House",
  hospital: "Hospital",
  house: "House",
  key: "Key",
  lock: "Lock",
  mail: "Mail",
  moon: "Moon",
  mountain: "Mountain",
  music: "Music",
  phone: "Phone",
  pizza: "Pizza",
  plane: "Plane",
  rain: "CloudRain",
  rocket: "Rocket",
  school: "School",
  ship: "Ship",
  smile: "Smile",
  snow: "Snowflake",
  star: "Star",
  sun: "Sun",
  train: "TrainFront",
  tree: "TreePine",
  trophy: "Trophy",
  umbrella: "Umbrella",
  user: "User",
  water: "GlassWater",
  wine: "Wine",
  // abstract / academic — meaning metaphors
  ambivalent: "Scale",
  ambivalence: "Scale",
  ambiguous: "CircleHelp",
  ambiguity: "CircleHelp",
  "make up": "Puzzle",
  makeup: "Sparkles",
  "make-up": "Puzzle",
  "give up": "Frown",
  "look up": "Search",
  "look after": "HeartPulse",
  "find out": "Search",
  "turn on": "Zap",
  "turn off": "Zap",
  "get over": "Footprints",
  "put off": "Clock",
  "take off": "Plane",
  "break up": "Split",
  "break down": "Wrench",
  complicit: "Handshake",
  complicity: "Handshake",
  commend: "ThumbsUp",
  commendation: "ThumbsUp",
  compliment: "ThumbsUp",
  trait: "Fingerprint",
  culprit: "Gavel",
  guilty: "Gavel",
  arrest: "Gavel",
  judge: "Gavel",
  justice: "Scale",
  fair: "Scale",
  unfair: "Scale",
  decide: "Scale",
  decision: "Scale",
  choose: "ArrowLeftRight",
  choice: "ArrowLeftRight",
  dilemma: "Split",
  conflict: "Split",
  confuse: "CircleHelp",
  confused: "CircleHelp",
  confusion: "CircleHelp",
  doubt: "CircleHelp",
  uncertain: "CircleHelp",
  uncertainty: "CircleHelp",
  unsure: "CircleHelp",
  mixed: "Shuffle",
  contradict: "ArrowLeftRight",
  contradiction: "ArrowLeftRight",
  compare: "ArrowLeftRight",
  contrast: "ArrowLeftRight",
  balance: "Scale",
  law: "Scale",
  legal: "Scale",
  illegal: "ShieldAlert",
  crime: "Gavel",
  money: "Banknote",
  rich: "Banknote",
  poor: "Wallet",
  doctor: "Stethoscope",
  medicine: "Pill",
  health: "HeartPulse",
  sick: "Thermometer",
  run: "Footprints",
  walk: "Footprints",
  love: "Heart",
  romance: "Heart",
  friend: "Users",
  friendship: "Users",
  family: "Users",
  student: "GraduationCap",
  teacher: "GraduationCap",
  travel: "Luggage",
  journey: "Luggage",
  ocean: "Waves",
  sea: "Waves",
  storm: "Zap",
  lightning: "Zap",
  idea: "Lightbulb",
  think: "Brain",
  thought: "Brain",
  smart: "Brain",
  intelligence: "Brain",
  question: "CircleHelp",
  help: "CircleHelp",
  search: "Search",
  find: "Search",
  danger: "ShieldAlert",
  warn: "ShieldAlert",
  warning: "ShieldAlert",
  protect: "Shield",
  brave: "Shield",
  bravery: "Shield",
  courage: "Shield",
  afraid: "Frown",
  fear: "Frown",
  sad: "Frown",
  angry: "Flame",
  anger: "Flame",
  happy: "Smile",
  joy: "Smile",
  success: "Trophy",
  win: "Trophy",
  fail: "Frown",
  failure: "Frown",
  work: "Briefcase",
  job: "Briefcase",
  business: "Briefcase",
  speak: "Mic",
  talk: "MessageCircle",
  say: "MessageCircle",
  hear: "Ear",
  listen: "Headphones",
  see: "Eye",
  look: "Eye",
  write: "Pencil",
  learn: "GraduationCap",
  study: "BookOpen",
  teach: "GraduationCap",
  food: "Utensils",
  eat: "Utensils",
  drink: "GlassWater",
  sleep: "BedDouble",
  dream: "Moon",
  time: "Clock",
  wait: "Clock",
  late: "Clock",
  early: "Sun",
  weather: "Cloud",
  cold: "Snowflake",
  hot: "Sun",
  nature: "Leaf",
  plant: "Leaf",
  animal: "PawPrint",
  power: "Zap",
  energy: "Zap",
  strong: "Dumbbell",
  weak: "Feather",
  soft: "Feather",
  hard: "Hammer",
  build: "Hammer",
  fix: "Wrench",
  break: "Scissors",
  cut: "Scissors",
  open: "Lock",
  close: "Lock",
  secret: "Lock",
  private: "Lock",
  public: "Users",
  people: "Users",
  person: "User",
  man: "User",
  woman: "User",
  child: "Baby",
  kids: "Baby",
  city: "Building2",
  country: "Globe",
  world: "Globe",
  map: "MapPin",
  place: "MapPin",
  road: "Car",
  drive: "Car",
  fly: "Plane",
  boat: "Ship",
  war: "ShieldAlert",
  peace: "Handshake",
  hope: "Sparkles",
  luck: "Clover",
  magic: "Sparkles",
  art: "Palette",
  color: "Palette",
  paint: "Palette",
  song: "Music",
  game: "Gamepad2",
  play: "Gamepad2",
  sport: "Trophy",
  team: "Users",
};

/** Phrases inside definition/translation that imply an icon. */
const MEANING_HINTS: Array<{ re: RegExp; icon: IconKey }> = [
  { re: /\b(two|both|mixed|opposing|conflicting)\s+(feeling|emotion|idea|side|view)/i, icon: "Scale" },
  { re: /\b(uncertain|unsure|doubt|confused|not sure|hesitat)/i, icon: "CircleHelp" },
  { re: /\b(balance|weigh|fair|justice|court|verdict)/i, icon: "Scale" },
  { re: /\b(guilty|crime|arrest|convict|suspect|culprit)/i, icon: "Gavel" },
  { re: /\b(praise|approve|compliment|commend|congratulate)/i, icon: "ThumbsUp" },
  { re: /\b(helper|partner|together|involved|accomplice|complicit)/i, icon: "Handshake" },
  { re: /\b(character|quality|feature|attribute|trait)/i, icon: "Fingerprint" },
  { re: /\b(love|romance|affection|romantic)/i, icon: "Heart" },
  { re: /\b(think|mind|intellect|brain|mental)/i, icon: "Brain" },
  { re: /\b(danger|warning|alert|threat)/i, icon: "ShieldAlert" },
  { re: /\b(money|cash|wealth|salary|pay)/i, icon: "Banknote" },
  { re: /\b(travel|trip|journey|voyage)/i, icon: "Luggage" },
  { re: /\b(learn|study|school|educat)/i, icon: "GraduationCap" },
  { re: /\b(speak|speech|talk|conversation)/i, icon: "MessageCircle" },
  { re: /\b(choice|decide|option|either|or)/i, icon: "ArrowLeftRight" },
  { re: /\b(split|divide|separate|apart)/i, icon: "Split" },
  { re: /\b(sad|unhappy|sorrow|grief)/i, icon: "Frown" },
  { re: /\b(happy|joyful|cheerful)/i, icon: "Smile" },
  { re: /\b(angry|rage|fury)/i, icon: "Flame" },
  { re: /\b(search|look for|seek|find)/i, icon: "Search" },
  { re: /\b(idea|insight|eureka|invent)/i, icon: "Lightbulb" },
  { re: /\b(puzzle|mystery|riddle)/i, icon: "Puzzle" },
  { re: /\b(compare|versus|contrast)/i, icon: "ArrowLeftRight" },
  { re: /\b(ball|football|soccer|basketball|volleyball|\btop\b|gog)\b/i, icon: "Circle" },
  { re: /\b(mouse|rat|fare|sıçan|mışk|mişk)\b/i, icon: "PawPrint" },
  { re: /\b(pencil|pen|kalem|qelem)\b/i, icon: "Pencil" },
  { re: /\b(paper|kağıt|kagit|kaxez)\b/i, icon: "Feather" },
  { re: /\b(furniture|mobilya|sofa|chair|table|masa|sandalye)\b/i, icon: "Sofa" },
  { re: /\b(book|kitap|pirtûk|pirtuk)\b/i, icon: "BookOpen" },
];

export type IconPalette = { bg: string; fg: string };

/** Roleplay-style: vivid soft wash + matching accent (emoji sits on bg). */
const PALETTES: IconPalette[] = [
  { bg: "#E3F2FD", fg: "#1E88E5" },
  { bg: "#FFF3E0", fg: "#FB8C00" },
  { bg: "#E8F5E9", fg: "#43A047" },
  { bg: "#FFEBEE", fg: "#E53935" },
  { bg: "#F3E5F5", fg: "#8E24AA" },
  { bg: "#FFF8E1", fg: "#F9A825" },
  { bg: "#E0F7FA", fg: "#00ACC1" },
  { bg: "#EFEBE9", fg: "#6D4C41" },
];

/** Same idea as roleplay ScenarioIcon labels — concrete emoji per metaphor. */
export const ICON_EMOJI: Record<IconKey, string> = {
  Apple: "🍎",
  ArrowLeftRight: "↔️",
  Baby: "👶",
  Backpack: "🎒",
  Banana: "🍌",
  Banknote: "💵",
  BedDouble: "🛏️",
  Beer: "🍺",
  Bell: "🔔",
  Bike: "🚲",
  Bird: "🐦",
  BookOpen: "📖",
  Brain: "🧠",
  Briefcase: "💼",
  Bug: "🐛",
  Building2: "🏢",
  Bus: "🚌",
  Cake: "🎂",
  Calculator: "🧮",
  Calendar: "📅",
  Camera: "📷",
  Car: "🚗",
  Carrot: "🥕",
  Cat: "🐱",
  Cherry: "🍒",
  Circle: "⚽",
  CircleHelp: "❓",
  Clock: "⏰",
  Cloud: "☁️",
  CloudRain: "🌧️",
  Clover: "🍀",
  Coffee: "☕",
  Coins: "🪙",
  Compass: "🧭",
  Cookie: "🍪",
  Croissant: "🥐",
  Crown: "👑",
  Dog: "🐶",
  Droplets: "💧",
  Dumbbell: "🏋️",
  Ear: "👂",
  Eye: "👁️",
  Feather: "🪶",
  Fingerprint: "🔏",
  Fish: "🐟",
  Flag: "🚩",
  Flame: "🔥",
  Flower2: "🌸",
  Footprints: "👣",
  Frown: "☹️",
  Gamepad2: "🎮",
  Gavel: "🧑‍⚖️",
  Gem: "💎",
  Gift: "🎁",
  GlassWater: "🥤",
  Globe: "🌍",
  GraduationCap: "🎓",
  Grape: "🍇",
  Hammer: "🔨",
  Hand: "✋",
  Handshake: "🤝",
  Headphones: "🎧",
  Heart: "❤️",
  HeartPulse: "💓",
  Hospital: "🏥",
  House: "🏠",
  IceCreamCone: "🍦",
  Key: "🔑",
  Lamp: "💡",
  Languages: "🗣️",
  Laptop: "💻",
  Leaf: "🍃",
  Lightbulb: "💡",
  Lock: "🔒",
  Luggage: "🧳",
  Mail: "✉️",
  MapPin: "📍",
  Meh: "😐",
  MessageCircle: "💬",
  Mic: "🎤",
  Moon: "🌙",
  Mountain: "⛰️",
  Music: "🎵",
  Palette: "🎨",
  PawPrint: "🐾",
  Pencil: "✏️",
  Phone: "📱",
  Pill: "💊",
  Pizza: "🍕",
  Plane: "✈️",
  Puzzle: "🧩",
  Rainbow: "🌈",
  Rocket: "🚀",
  Sandwich: "🥪",
  Scale: "⚖️",
  School: "🏫",
  Scissors: "✂️",
  Search: "🔍",
  Shield: "🛡️",
  ShieldAlert: "⚠️",
  Ship: "🚢",
  Shirt: "👕",
  Shuffle: "🔀",
  Smile: "😊",
  Snowflake: "❄️",
  Sofa: "🛋️",
  Sparkles: "✨",
  Split: "➗",
  Star: "⭐",
  Stethoscope: "🩺",
  Store: "🏪",
  Sun: "☀️",
  Syringe: "💉",
  Target: "🎯",
  Thermometer: "🌡️",
  ThumbsUp: "👍",
  TrainFront: "🚆",
  TreePine: "🌲",
  Trophy: "🏆",
  Umbrella: "☂️",
  User: "👤",
  Users: "👥",
  Utensils: "🍽️",
  Wallet: "👛",
  Waves: "🌊",
  Wine: "🍷",
  Wrench: "🔧",
  Zap: "⚡",
};

/** Thematic wash colors — same energy as roleplay tiles. */
const EMOJI_TONES: Partial<Record<IconKey, IconPalette>> = {
  Flame: { bg: "#FFECB3", fg: "#EF6C00" },
  Sun: { bg: "#FFF8E1", fg: "#F9A825" },
  Heart: { bg: "#FFEBEE", fg: "#E53935" },
  HeartPulse: { bg: "#FCE4EC", fg: "#D81B60" },
  Brain: { bg: "#F3E5F5", fg: "#8E24AA" },
  BookOpen: { bg: "#E3F2FD", fg: "#1E88E5" },
  GraduationCap: { bg: "#E8EAF6", fg: "#5C6BC0" },
  Plane: { bg: "#E0F7FA", fg: "#00838F" },
  Luggage: { bg: "#E8EAF6", fg: "#5C6BC0" },
  Car: { bg: "#E3F2FD", fg: "#1565C0" },
  Ship: { bg: "#E1F5FE", fg: "#0277BD" },
  TrainFront: { bg: "#E8F5E9", fg: "#2E7D32" },
  Gavel: { bg: "#EFEBE9", fg: "#5D4037" },
  Scale: { bg: "#EFEBE9", fg: "#6D4C41" },
  Shield: { bg: "#E3F2FD", fg: "#1565C0" },
  ShieldAlert: { bg: "#FFEBEE", fg: "#C62828" },
  Trophy: { bg: "#FFF8E1", fg: "#F9A825" },
  Crown: { bg: "#FFF8E1", fg: "#F9A825" },
  Zap: { bg: "#FFF3E0", fg: "#EF6C00" },
  Lightbulb: { bg: "#FFFDE7", fg: "#FBC02D" },
  Coffee: { bg: "#EFEBE9", fg: "#6D4C41" },
  Pizza: { bg: "#FFF3E0", fg: "#E65100" },
  Apple: { bg: "#FFEBEE", fg: "#C62828" },
  Dog: { bg: "#FFF3E0", fg: "#EF6C00" },
  Cat: { bg: "#FCE4EC", fg: "#C2185B" },
  Moon: { bg: "#E8EAF6", fg: "#3949AB" },
  Snowflake: { bg: "#E1F5FE", fg: "#0288D1" },
  Waves: { bg: "#E0F7FA", fg: "#00838F" },
  Mountain: { bg: "#E8F5E9", fg: "#2E7D32" },
  Leaf: { bg: "#E8F5E9", fg: "#43A047" },
  TreePine: { bg: "#E8F5E9", fg: "#2E7D32" },
  Hospital: { bg: "#E8F5E9", fg: "#43A047" },
  Stethoscope: { bg: "#E8F5E9", fg: "#2E7D32" },
  Pill: { bg: "#E0F2F1", fg: "#00897B" },
  Briefcase: { bg: "#E8EAF6", fg: "#5C6BC0" },
  Laptop: { bg: "#E0F2F1", fg: "#00897B" },
  Rocket: { bg: "#E8EAF6", fg: "#5C6BC0" },
  Music: { bg: "#F3E5F5", fg: "#8E24AA" },
  Gamepad2: { bg: "#E8EAF6", fg: "#5C6BC0" },
  MessageCircle: { bg: "#E0F7FA", fg: "#00838F" },
  Mic: { bg: "#FCE4EC", fg: "#C2185B" },
  Handshake: { bg: "#E8F5E9", fg: "#43A047" },
  Smile: { bg: "#FFF8E1", fg: "#F9A825" },
  Frown: { bg: "#EFEBE9", fg: "#6D4C41" },
  Circle: { bg: "#E8F5E9", fg: "#2E7D32" },
  CircleHelp: { bg: "#E3F2FD", fg: "#1E88E5" },
  Search: { bg: "#E3F2FD", fg: "#1565C0" },
  House: { bg: "#FFF3E0", fg: "#EF6C00" },
  Globe: { bg: "#E3F2FD", fg: "#1565C0" },
  Flag: { bg: "#FFEBEE", fg: "#C62828" },
  Star: { bg: "#FFF8E1", fg: "#F9A825" },
  Sparkles: { bg: "#F3E5F5", fg: "#8E24AA" },
  Banknote: { bg: "#E8F5E9", fg: "#2E7D32" },
  Coins: { bg: "#FFF8E1", fg: "#F9A825" },
  Wallet: { bg: "#EFEBE9", fg: "#6D4C41" },
  Dumbbell: { bg: "#FFEBEE", fg: "#E53935" },
  Target: { bg: "#FFEBEE", fg: "#C62828" },
  Puzzle: { bg: "#E8EAF6", fg: "#5C6BC0" },
  Languages: { bg: "#E0F7FA", fg: "#00838F" },
};

function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function toPascal(value: string) {
  return value
    .trim()
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function asIconKey(value: string): IconKey | null {
  if (ICON_SET.has(value)) return value as IconKey;
  return null;
}

function canonicalize(raw: string | null | undefined): IconKey | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  const direct = asIconKey(trimmed);
  if (direct) return direct;
  const alias = ALIASES[trimmed.toLowerCase().replace(/[\s_-]+/g, "")];
  if (alias) return alias;
  const pascal = toPascal(trimmed);
  const fromPascal = asIconKey(pascal);
  if (fromPascal) return fromPascal;
  const folded = ICON_KEYS.find((key) => key.toLowerCase() === pascal.toLowerCase());
  return folded || null;
}

function lemmas(target: string): string[] {
  // Keep Latin + Kurmanji Hawar letters so KU headwords tokenize correctly.
  const text = target.normalize("NFKC").trim().toLocaleLowerCase("tr-TR");
  if (!text) return [];
  const parts = text.split(/[^a-z0-9çğıöşüâêîû]+/i).filter(Boolean);
  return [text, ...parts];
}

/**
 * Native/gloss tokens (TR + common EN) → icon.
 * Used when the study lemma is Kurmanji/other but the gloss is Turkish/English —
 * same meaning-first path English already enjoys via WORD_ICONS on the headword.
 */
const GLOSS_ICONS: Record<string, IconKey> = {
  // ball / play
  top: "Circle",
  topu: "Circle",
  topa: "Circle",
  ball: "Circle",
  football: "Circle",
  soccer: "Circle",
  // house / home
  ev: "House",
  home: "House",
  house: "House",
  // water
  su: "Droplets",
  water: "Droplets",
  // newspaper / news
  gazete: "BookOpen",
  newspaper: "BookOpen",
  haber: "Mail",
  news: "Mail",
  // speak / talk
  konuşmak: "MessageCircle",
  konuşma: "MessageCircle",
  speak: "MessageCircle",
  talk: "MessageCircle",
  // change
  değiştirmek: "Shuffle",
  değişmek: "Shuffle",
  change: "Shuffle",
  // lie / false
  yalan: "ShieldAlert",
  yalancı: "ShieldAlert",
  lie: "ShieldAlert",
  // food / eat
  yemek: "Utensils",
  food: "Utensils",
  eat: "Utensils",
  // child
  çocuk: "Baby",
  child: "Baby",
  kid: "Baby",
  // friend
  arkadaş: "Users",
  friend: "Users",
  // love
  aşk: "Heart",
  sevgi: "Heart",
  love: "Heart",
  // sun / day
  güneş: "Sun",
  sun: "Sun",
  gün: "Sun",
  day: "Sun",
  // night / moon
  gece: "Moon",
  night: "Moon",
  ay: "Moon",
  moon: "Moon",
  // book / read
  kitap: "BookOpen",
  book: "BookOpen",
  okumak: "BookOpen",
  read: "BookOpen",
  // school / learn
  okul: "GraduationCap",
  school: "GraduationCap",
  öğrenmek: "GraduationCap",
  learn: "GraduationCap",
  // car / road
  araba: "Car",
  car: "Car",
  yol: "Car",
  // money
  para: "Banknote",
  money: "Banknote",
  // time / clock
  saat: "Clock",
  time: "Clock",
  // heart / health
  kalp: "Heart",
  health: "HeartPulse",
  sağlık: "HeartPulse",
  // fire
  ateş: "Flame",
  fire: "Flame",
  // dog / cat / mouse
  köpek: "Dog",
  dog: "Dog",
  kedi: "Cat",
  cat: "Cat",
  fare: "PawPrint",
  sıçan: "PawPrint",
  mouse: "PawPrint",
  rat: "PawPrint",
  // pencil / paper / furniture
  kalem: "Pencil",
  pencil: "Pencil",
  pen: "Pencil",
  kağıt: "Feather",
  kagit: "Feather",
  paper: "Feather",
  mobilya: "Sofa",
  furniture: "Sofa",
  masa: "Sofa",
  sandalye: "Sofa",
  chair: "Sofa",
  table: "Sofa",
  // tree / nature
  ağaç: "TreePine",
  tree: "TreePine",
  // music / song
  müzik: "Music",
  music: "Music",
  şarkı: "Music",
  song: "Music",
  // work
  iş: "Briefcase",
  work: "Briefcase",
  // phone
  telefon: "Phone",
  phone: "Phone",
  // key
  anahtar: "Key",
  key: "Key",
  // door / lock
  kapı: "House",
  kilit: "Lock",
  lock: "Lock",
  // rain / cloud
  yağmur: "CloudRain",
  rain: "CloudRain",
  bulut: "Cloud",
  cloud: "Cloud",
  // star
  yıldız: "Star",
  star: "Star",
  // hand
  el: "Hand",
  hand: "Hand",
  // eye / ear
  göz: "Eye",
  eye: "Eye",
  kulak: "Ear",
  ear: "Ear",
  // city / world
  şehir: "Building2",
  city: "Building2",
  dünya: "Globe",
  world: "Globe",
  // game / play
  oyun: "Gamepad2",
  game: "Gamepad2",
  oynamak: "Gamepad2",
  play: "Gamepad2",
};

function matchWord(target: string): IconKey | null {
  for (const lemma of lemmas(target)) {
    const hit = WORD_ICONS[lemma];
    if (hit && asIconKey(hit)) return hit;
  }
  return null;
}

function matchGlossTokens(meaningHint?: string | null): IconKey | null {
  if (!meaningHint?.trim()) return null;
  for (const lemma of lemmas(meaningHint)) {
    const hit = GLOSS_ICONS[lemma];
    if (hit && asIconKey(hit)) return hit;
  }
  return null;
}

function matchMeaning(target: string, meaningHint?: string | null): IconKey | null {
  const fromGloss = matchGlossTokens(meaningHint);
  if (fromGloss) return fromGloss;
  const blob = `${target || ""} ${meaningHint || ""}`.trim();
  if (!blob) return null;
  for (const rule of MEANING_HINTS) {
    if (rule.re.test(blob) && asIconKey(rule.icon)) return rule.icon;
  }
  return null;
}

function allowsWeakIcon(target: string, icon: IconKey): boolean {
  const mapped = matchWord(target);
  return mapped === icon;
}

/**
 * Meaning-first icon pick (same for EN, KU, …):
 * 1) study lemma map (English / known KU headwords)
 * 2) native/gloss tokens + English meaning regexes (so KU "gog"→"top" resolves like EN "ball")
 * 3) AI candidate (reject decorative Heart/Star/etc. unless lemma asks for them)
 * 4) CircleHelp — never a random unrelated icon
 */
export function resolveIconKey(
  candidate?: string | null,
  target?: string | null,
  meaningHint?: string | null,
): IconKey {
  const fromWord = matchWord(target || "");
  if (fromWord) return fromWord;

  const fromMeaning = matchMeaning(target || "", meaningHint);
  if (fromMeaning) return fromMeaning;

  const fromCandidate = canonicalize(candidate);
  if (fromCandidate) {
    if (!WEAK_ICONS.has(fromCandidate) || allowsWeakIcon(target || "", fromCandidate)) {
      return fromCandidate;
    }
  }

  return "CircleHelp";
}

/** Prefer learner gloss + defs so non-English headwords still hit GLOSS_ICONS / MEANING_HINTS. */
export function buildIconMeaningHint(...parts: Array<string | null | undefined>) {
  return parts
    .map((part) => (part || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 240);
}

function posPalettes(partOfSpeech?: string | null): IconPalette[] | null {
  const pos = (partOfSpeech || "").toLowerCase();
  if (!pos) return null;
  if (/\bverb\b/.test(pos) || pos === "v" || pos === "v.") return [PALETTES[1], PALETTES[3]];
  if (/\badjective\b/.test(pos) || pos === "adj" || pos === "adj.") return [PALETTES[4], PALETTES[5]];
  if (/\badverb\b/.test(pos) || pos === "adv" || pos === "adv.") return [PALETTES[2], PALETTES[6]];
  if (/\bnoun\b/.test(pos) || pos === "n" || pos === "n.") return [PALETTES[0], PALETTES[6]];
  return null;
}

export function resolveIconPalette(iconKey: IconKey, partOfSpeech?: string | null): IconPalette {
  const themed = EMOJI_TONES[iconKey];
  if (themed) return themed;
  const family = posPalettes(partOfSpeech) || PALETTES;
  return family[hashString(iconKey) % family.length];
}

export function resolveIconEmoji(
  candidate?: string | null,
  target?: string | null,
  meaningHint?: string | null,
): string {
  const key = resolveIconKey(candidate, target, meaningHint);
  return ICON_EMOJI[key] || "❓";
}

export function iconKeyPromptList() {
  return ICON_KEYS.join(", ");
}
