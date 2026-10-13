/**
 * Merge high-quality critical UI translations into lib/i18n-overlays.ts
 */
import fs from "fs";
import { createRequire } from "module";

// Inline patch map (keep in sync with product chrome)
const patch = {
  startLearning: { es: "EMPEZAR A APRENDER", de: "LERNEN STARTEN", fr: "COMMENCER À APPRENDRE" },
  myCards: { es: "Mis tarjetas", de: "Meine Karten", fr: "Mes cartes" },
  progress: { es: "Progreso", de: "Fortschritt", fr: "Progression" },
  search: { es: "Buscar", de: "Suchen", fr: "Rechercher" },
  toLearn: { es: "POR APRENDER", de: "ZU LERNEN", fr: "À APPRENDRE" },
  practiced: { es: "PRACTICADO", de: "GEÜBT", fr: "PRATIQUÉ" },
  learned: { es: "APRENDIDO", de: "GELERNT", fr: "APPRIS" },
  languages: { es: "Idiomas", de: "Sprachen", fr: "Langues" },
  native: { es: "Nativo", de: "Muttersprache", fr: "Langue maternelle" },
  target: { es: "Objetivo", de: "Zielsprache", fr: "Langue cible" },
  languageSettings: { es: "Ajustes de idioma…", de: "Spracheinstellungen…", fr: "Paramètres de langue…" },
  languageSettingsTitle: { es: "Ajustes de idioma", de: "Spracheinstellungen", fr: "Paramètres de langue" },
  appLanguage: { es: "Idioma de la interfaz", de: "App-Sprache", fr: "Langue de l’interface" },
  yourNative: { es: "Tu idioma nativo", de: "Deine Muttersprache", fr: "Ta langue maternelle" },
  yourTarget: { es: "Idioma de estudio", de: "Lernsprache", fr: "Langue d’étude" },
  studyLangSoonBadge: { es: "Pronto", de: "Demnächst", fr: "Bientôt" },
  studyLangSoonTitle: {
    es: "Este idioma aún no está listo",
    de: "Diese Sprache ist noch nicht bereit",
    fr: "Cette langue n’est pas encore prête",
  },
  studyLangSoonBody: {
    es: "El diccionario, los ejemplos y añadir palabras están abiertos solo para inglés y kurdo (kurmanji). Puedes seguir usando cualquier idioma para la interfaz.",
    de: "Wörterbuch, Beispiele und neue Wörter sind derzeit nur für Englisch und Kurdisch (Kurmanji) verfügbar. Die App-Oberfläche kannst du weiter in jeder Sprache nutzen.",
    fr: "Le dictionnaire, les exemples et l’ajout de mots sont ouverts uniquement pour l’anglais et le kurde (kurmandji). Tu peux continuer à utiliser n’importe quelle langue pour l’interface.",
  },
  studyLangSoonBulletReady: {
    es: "Listo ahora: inglés · kurdo",
    de: "Bereit: Englisch · Kurdisch",
    fr: "Prêt maintenant : anglais · kurde",
  },
  studyLangSoonBulletUi: {
    es: "Interfaz: traducción completa en todos los idiomas",
    de: "Oberfläche: vollständige Übersetzung in allen Sprachen",
    fr: "Interface : traduction complète dans toutes les langues",
  },
  studyLangSoonBulletSoon: {
    es: "Otros idiomas de estudio se están actualizando — aún no se aceptan palabras",
    de: "Andere Lernsprachen werden aktualisiert — neue Wörter werden noch nicht akzeptiert",
    fr: "Les autres langues d’étude sont en cours de mise à jour — les mots ne sont pas encore acceptés",
  },
  studyLangChangeCta: {
    es: "Cambiar idioma de estudio",
    de: "Lernsprache ändern",
    fr: "Changer la langue d’étude",
  },
  studyLangSoonHint: {
    es: "Añadir palabras para este idioma llegará pronto. Elige inglés o kurdo por ahora.",
    de: "Wörter für diese Lernsprache folgen bald. Wähle vorerst Englisch oder Kurdisch.",
    fr: "L’ajout de mots pour cette langue arrive bientôt. Choisis l’anglais ou le kurde pour l’instant.",
  },
  save: { es: "GUARDAR", de: "SPEICHERN", fr: "ENREGISTRER" },
  saving: { es: "GUARDANDO…", de: "SPEICHERN…", fr: "ENREGISTREMENT…" },
  saved: { es: "Guardado", de: "Gespeichert", fr: "Enregistré" },
  pwaUpdated: { es: "App actualizada", de: "App aktualisiert", fr: "Application mise à jour" },
  pwaUpdateNow: { es: "ACTUALIZAR AHORA", de: "JETZT AKTUALISIEREN", fr: "METTRE À JOUR" },
  heroTr: {
    es: "¡Estás construyendo algo increíble, carta a carta!",
    de: "Du baust etwas Großartiges — Karte für Karte!",
    fr: "Tu construis quelque chose d’incroyable, carte après carte !",
  },
  learning: { es: "APRENDER", de: "LERNEN", fr: "APPRENDRE" },
  practice: { es: "PRÁCTICA", de: "ÜBEN", fr: "PRATIQUE" },
  games: { es: "JUEGOS", de: "SPIELE", fr: "JEUX" },
  library: { es: "BIBLIOTECA", de: "BIBLIOTHEK", fr: "BIBLIOTHÈQUE" },
  account: { es: "CUENTA", de: "KONTO", fr: "COMPTE" },
  addWord: { es: "AÑADIR PALABRA", de: "WORT HINZUFÜGEN", fr: "AJOUTER UN MOT" },
  edit: { es: "Editar", de: "Bearbeiten", fr: "Modifier" },
  refresh: { es: "Restablecer", de: "Zurücksetzen", fr: "Réinitialiser" },
  delete: { es: "Eliminar", de: "Löschen", fr: "Supprimer" },
  noCards: { es: "No se encontraron tarjetas.", de: "Keine Karten gefunden.", fr: "Aucune carte trouvée." },
  yourWords: { es: "Tus palabras", de: "Deine Wörter", fr: "Tes mots" },
  libraryLabel: { es: "Biblioteca", de: "Bibliothek", fr: "Bibliothèque" },
  noCardsYet: { es: "Aún no hay tarjetas", de: "Noch keine Karten", fr: "Pas encore de cartes" },
  noCardsHint: {
    es: "Tu primera palabra aparecerá aquí.",
    de: "Dein erstes Wort erscheint hier.",
    fr: "Ton premier mot apparaîtra ici.",
  },
  addWordCta: { es: "Añadir palabra", de: "Wort hinzufügen", fr: "Ajouter un mot" },
  english: { es: "Inglés", de: "Englisch", fr: "Anglais" },
  turkish: { es: "Turco", de: "Türkisch", fr: "Turc" },
  kurdish: { es: "Kurdo", de: "Kurdisch", fr: "Kurde" },
  examplePlaceholder: { es: "Ejemplo de uso", de: "Verwendungsbeispiel", fr: "Exemple d’usage" },
  targetWordPlaceholder: { es: "palabra o expresión", de: "Wort oder Ausdruck", fr: "mot ou expression" },
  back: { es: "Atrás", de: "Zurück", fr: "Retour" },
  selectAnswer: { es: "ELEGIR RESPUESTA", de: "ANTWORT WÄHLEN", fr: "CHOISIR LA RÉPONSE" },
  remaining: { es: "Mensajes restantes", de: "Verbleibende Nachrichten", fr: "Messages restants" },
  moreInfo: { es: "más información", de: "mehr Infos", fr: "plus d’infos" },
  correct: { es: "respuesta correcta", de: "richtige Antwort", fr: "bonne réponse" },
  wrong: { es: "respuesta incorrecta", de: "falsche Antwort", fr: "mauvaise réponse" },
  home: { es: "Inicio", de: "Start", fr: "Accueil" },
  deleteConfirm: {
    es: "¿Quieres eliminar esta tarjeta?",
    de: "Möchtest du diese Karte löschen?",
    fr: "Veux-tu supprimer cette carte ?",
  },
  prev: { es: "Ant.", de: "Zurück", fr: "Préc." },
  next: { es: "Siguiente", de: "Weiter", fr: "Suivant" },
  addWordsFirst: {
    es: "Añade primero algunas palabras.",
    de: "Füge zuerst ein paar Wörter hinzu.",
    fr: "Ajoute d’abord quelques mots.",
  },
  addWordsCta: { es: "Añadir palabras", de: "Wörter hinzufügen", fr: "Ajouter des mots" },
  dailyDone: { es: "¡Listo por hoy!", de: "Für heute fertig!", fr: "Terminé pour aujourd’hui !" },
  dailyDoneHint: {
    es: "Las tarjetas nuevas o vencidas aparecerán aquí.",
    de: "Neue oder fällige Karten erscheinen hier.",
    fr: "Les cartes nouvelles ou dues apparaîtront ici.",
  },
  learnQueueEmptyTitle: {
    es: "No hay tarjetas para estudiar en este idioma",
    de: "Keine Karten zum Lernen in dieser Sprache",
    fr: "Aucune carte à étudier dans cette langue",
  },
  learnQueueEmptyHint: {
    es: "Añade palabras para tu idioma de estudio y pulsa Empezar a aprender de nuevo.",
    de: "Füge Wörter für deine Lernsprache hinzu und tippe erneut auf Lernen starten.",
    fr: "Ajoute des mots pour ta langue d’étude, puis appuie à nouveau sur Commencer à apprendre.",
  },
  nextWord: { es: "Siguiente palabra →", de: "Nächstes Wort →", fr: "Mot suivant →" },
  listenRepeat: { es: "Escucha y repite.", de: "Hören und wiederholen.", fr: "Écoute et répète." },
  typeOrSpeak: { es: "Escribe o habla", de: "Tippen oder sprechen", fr: "Écrire ou parler" },
  youCanReply: { es: "PUEDES DECIR", de: "DU KANNST SAGEN", fr: "TU PEUX DIRE" },
  askTutor: { es: "Pregunta a tu tutor…", de: "Frag deinen Tutor…", fr: "Demande à ton tuteur…" },
  yourReply: { es: "Tu respuesta", de: "Deine Antwort", fr: "Ta réponse" },
  change: { es: "Cambiar", de: "Ändern", fr: "Changer" },
  createRoleplay: {
    es: "Crea tu propio roleplay",
    de: "Erstelle dein eigenes Rollenspiel",
    fr: "Crée ton propre jeu de rôle",
  },
  signInRequired: {
    es: "Debes iniciar sesión.",
    de: "Du musst dich anmelden.",
    fr: "Tu dois te connecter.",
  },
  signInToAdd: {
    es: "Inicia sesión para añadir palabras.",
    de: "Melde dich an, um Wörter hinzuzufügen.",
    fr: "Connecte-toi pour ajouter des mots.",
  },
  wordAlreadyInCards: {
    es: "Esta palabra ya está en tus tarjetas.",
    de: "Dieses Wort ist schon in deinen Karten.",
    fr: "Ce mot est déjà dans tes cartes.",
  },
  cardCreateFailed: {
    es: "No se pudo crear la tarjeta.",
    de: "Karte konnte nicht erstellt werden.",
    fr: "Impossible de créer la carte.",
  },
  options: { es: "Opciones", de: "Optionen", fr: "Options" },
  images: { es: "Imágenes", de: "Bilder", fr: "Images" },
  filter: { es: "Filtrar", de: "Filter", fr: "Filtrer" },
  email: { es: "Correo", de: "E-Mail", fr: "E-mail" },
  totalXp: { es: "XP total", de: "Gesamt-XP", fr: "XP total" },
  synonymsLabel: { es: "Sinónimos", de: "Synonyme", fr: "Synonymes" },
  examplesLabel: { es: "Ejemplos", de: "Beispiele", fr: "Exemples" },
  dictionaryEyebrow: { es: "Diccionario", de: "Wörterbuch", fr: "Dictionnaire" },
  reportWord: { es: "Informar de esta palabra", de: "Wort melden", fr: "Signaler ce mot" },
  kuVoiceTitle: { es: "Voz kurmanji", de: "Kurmanji-Stimme", fr: "Voix kurmandji" },
  kuVoiceHint: {
    es: "Elige el hablante para el audio en kurdo.",
    de: "Wähle den Sprecher für kurdisches Audio.",
    fr: "Choisis le locuteur pour l’audio kurde.",
  },
  premiumUpsellTitle: { es: "Pasa a Premium", de: "Hol dir Premium", fr: "Passe en Premium" },
  premiumGoCta: { es: "Ver Premium", de: "Premium ansehen", fr: "Voir Premium" },
  premiumPlansTitle: { es: "Planes Premium", de: "Premium-Pläne", fr: "Offres Premium" },
  premiumPlansHint: {
    es: "Desbloquea límites y voz ilimitada.",
    de: "Schalte Limits und unbegrenzte Stimme frei.",
    fr: "Débloque les limites et la voix illimitée.",
  },
  premiumQuotaBody: {
    es: "Has alcanzado el límite gratuito. Premium elimina el tope.",
    de: "Du hast das Gratis-Limit erreicht. Premium hebt es auf.",
    fr: "Tu as atteint la limite gratuite. Premium la lève.",
  },
};

function extractBlock(src, lang) {
  const re =
    lang === "fr"
      ? /fr:\s*\{([\s\S]*?)\},\s*\};/
      : new RegExp(`${lang}:\\s*\\{([\\s\\S]*?)\\},\\s*${lang === "es" ? "de" : "fr"}:`);
  const block = src.match(re)?.[1] || "";
  const map = {};
  const order = [];
  for (const m of block.matchAll(/^\s{4}(\w+):\s*"((?:\\.|[^"\\])*)"/gm)) {
    order.push(m[1]);
    map[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return { map, order };
}

function dump(map, order) {
  return order
    .map((k) => `    ${k}: ${JSON.stringify(map[k] ?? "")},`)
    .join("\n");
}

const src = fs.readFileSync("lib/i18n-overlays.ts", "utf8");
const es = extractBlock(src, "es");
const de = extractBlock(src, "de");
const fr = extractBlock(src, "fr");

for (const [key, langs] of Object.entries(patch)) {
  if (es.map[key] !== undefined) es.map[key] = langs.es;
  if (de.map[key] !== undefined) de.map[key] = langs.de;
  if (fr.map[key] !== undefined) fr.map[key] = langs.fr;
}

const out = `/** UI overlays for es / de / fr — critical chrome hand-tuned; rest machine-assisted. */
export const I18N_OVERLAYS: {
  es: Record<string, string>;
  de: Record<string, string>;
  fr: Record<string, string>;
} = {
  es: {
${dump(es.map, es.order)}
  },
  de: {
${dump(de.map, de.order)}
  },
  fr: {
${dump(fr.map, fr.order)}
  },
};
`;

fs.writeFileSync("lib/i18n-overlays.ts", out);
console.log("patched", Object.keys(patch).length, "keys");
