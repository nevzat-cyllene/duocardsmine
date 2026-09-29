/** Closed Lucide set for flashcard panels. Names must exist in lucide-react 0.468. */

export const ICON_KEYS = [
  "Apple",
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
  "Bus",
  "Cake",
  "Calculator",
  "Calendar",
  "Camera",
  "Car",
  "Carrot",
  "Cat",
  "Cherry",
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
  "Fish",
  "Flag",
  "Flame",
  "Flower2",
  "Footprints",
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
  "Smile",
  "Snowflake",
  "Sofa",
  "Sparkles",
  "Star",
  "Stethoscope",
  "Store",
  "Sun",
  "Syringe",
  "Target",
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

/** Near-miss names the model may emit that are not in lucide-react 0.468. */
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
  thumbsUp: "ThumbsUp",
  thumbsup: "ThumbsUp",
};

/** Obvious lemma → icon, used before enrich returns and when the model key is invalid. */
const WORD_ICONS: Record<string, IconKey> = {
  apple: "Apple",
  baby: "Baby",
  banana: "Banana",
  beer: "Beer",
  bell: "Bell",
  bicycle: "Bike",
  bike: "Bike",
  bird: "Bird",
  book: "BookOpen",
  brain: "Brain",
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
  culprit: "Gavel",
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
  arrest: "Gavel",
  judge: "Gavel",
  law: "Scale",
  money: "Banknote",
  doctor: "Stethoscope",
  medicine: "Pill",
  run: "Footprints",
  walk: "Footprints",
  love: "Heart",
  friend: "Users",
  family: "Users",
  student: "GraduationCap",
  teacher: "GraduationCap",
  travel: "Luggage",
  ocean: "Waves",
  sea: "Waves",
  storm: "Zap",
  lightning: "Zap",
  idea: "Lightbulb",
  question: "CircleHelp",
  help: "CircleHelp",
};

export type IconPalette = { bg: string; fg: string };

const PALETTES: IconPalette[] = [
  { bg: "#E8F4FD", fg: "#3D8FD1" },
  { bg: "#FFF3E8", fg: "#E08A3C" },
  { bg: "#E8F6EF", fg: "#3D9A72" },
  { bg: "#FDECEC", fg: "#D4656A" },
  { bg: "#F3EEFF", fg: "#7C6BB5" },
  { bg: "#FFF8E1", fg: "#C4922A" },
  { bg: "#E7F6F8", fg: "#3A8F9A" },
  { bg: "#F4F1EA", fg: "#8A7355" },
];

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

function matchWord(target: string): IconKey | null {
  const text = target.normalize("NFKC").trim().toLocaleLowerCase("en-US");
  if (!text) return null;
  if (WORD_ICONS[text]) return WORD_ICONS[text];
  const first = text.split(/[^a-z0-9]+/).filter(Boolean)[0];
  if (first && WORD_ICONS[first]) return WORD_ICONS[first];
  return null;
}

/**
 * Whitelist first. Invalid or missing keys fall back to a word map, then a
 * stable hash into the closed set. Empty input is BookOpen.
 */
export function resolveIconKey(candidate?: string | null, target?: string | null): IconKey {
  const fromCandidate = canonicalize(candidate);
  if (fromCandidate) return fromCandidate;

  const fromWord = matchWord(target || "");
  if (fromWord) return fromWord;

  const seed = (target || "").normalize("NFKC").trim().toLocaleLowerCase("en-US");
  if (!seed) return "BookOpen";
  return ICON_KEYS[hashString(seed) % ICON_KEYS.length];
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

/** Pastel panel colors. Part of speech picks a hue family; otherwise the icon key is hashed. */
export function resolveIconPalette(iconKey: IconKey, partOfSpeech?: string | null): IconPalette {
  const family = posPalettes(partOfSpeech) || PALETTES;
  return family[hashString(iconKey) % family.length];
}

export function iconKeyPromptList() {
  return ICON_KEYS.join(", ");
}
