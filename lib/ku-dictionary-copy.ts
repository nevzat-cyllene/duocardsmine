/** Placeholder copy from enrich fallback — never show as the learner-facing "meaning". */
export function isKuMeaningPlaceholder(text: string, headword?: string) {
  const value = text.trim();
  if (!value) return true;
  if (/Kurmancî bir kelime/i.test(value)) return true;
  if (/Kurmanji word\/phrase/i.test(value)) return true;
  if (/peyveke \/ îfadeyeke Kurmancî ye/i.test(value)) return true;
  if (/wateya wê zelal e/i.test(value)) return true;
  const head = (headword || "").trim();
  if (head && value === `${head} — Kurmancî bir kelime / ifadedir.`) return true;
  if (head && value.startsWith(`${head} —`) && /Kurmanc/i.test(value)) return true;
  return false;
}

/**
 * Meta / template Kurmanji frames that only swap the headword —
 * never show these to learners (they look identical for every word).
 */
export function isKuExampleStub(sentence: string) {
  const text = sentence.trim().toLocaleLowerCase("tr-TR");
  if (!text) return true;
  // Old meta stubs
  if (/di axaftina rojane de em pir caran gotina/.test(text)) return true;
  if (/bi kar tînin,\s*çimkî wateya wê zelal e/.test(text)) return true;
  if (/hewldidim ku .+ bi awayekî rast bi kar bînim/.test(text)) return true;
  if (/ez hewl didim ku .+ bi awayekî rast bi kar bînim/.test(text)) return true;
  if (/ne tenê peyvek e,\s*belku beşek ji jiyana me/.test(text)) return true;
  if (/ev mînak nîşan dide ku/.test(text) && /peyvek e/.test(text)) return true;
  if (/gotina\s+"[^"]+"\s+bi kar tînin/.test(text) && /wateya wê zelal/.test(text)) return true;
  // Meaning-aware template sets (Dayika/Zarokan/dikanê/Hevalê…pêwîst)
  if (/dayika min .+ anî malê û got ku îro em ê wê bi kar bînin/.test(text)) return true;
  if (/zarokan pirsî:\s*".+" çi ye\?"?\s*û mamoste/.test(text)) return true;
  if (/li rêwîtiyê ez .+ ji bîr kiribûm,\s*loma me vegeriya otêlê/.test(text)) return true;
  if (/îro li dikanê min .+ dît û biryar da/.test(text)) return true;
  if (/mamoste li ser .+ axivî û gotinên nû nîşanî me da/.test(text)) return true;
  if (/li malê em derheqê .+ de diaxivin û hevûdin pirs dikin/.test(text)) return true;
  if (/hevalê min got ku .+ ji bo jiyana me ya rojane gelekî pêwîst e/.test(text)) return true;
  if (/ez .+ di destê xwe de digirim û bi baldarî lê dinêrim/.test(text)) return true;
  if (/piştî dibistanê em çûn bazarê û li wir .+ kirîn/.test(text)) return true;
  if (/dayika min .+ anî malê/.test(text) && /bi kar bînin/.test(text)) return true;
  // Ultra-short stubs (allow 5+ word natural lines)
  if (text.split(/\s+/).length < 5) return true;
  return false;
}

export function nativeDefinitionFromGloss(
  gloss: string,
  headword: string,
  nativeLanguage: string,
  partOfSpeech?: string,
) {
  const meaning = gloss.trim();
  const w = headword.trim();
  const pos = (partOfSpeech || "").trim().toLowerCase();
  if (!meaning) return "";

  if (nativeLanguage === "en") {
    if (pos.includes("verb")) return `To ${meaning.replace(/^to\s+/i, "")}; Kurmanji "${w}".`;
    if (pos.includes("adj")) return `${meaning}; describes something (Kurmanji "${w}").`;
    return `${meaning} — Kurmanji word "${w}".`;
  }

  if (nativeLanguage === "tr") {
    if (pos.includes("verb") || /mak$|mek$/.test(meaning)) {
      return `"${w}" Kurmancîde "${meaning}" anlamındaki bir fiildir. Eylem veya durumu değiştirmeyi / gerçekleştirmeyi anlatır; cümlede özneyle birlikte çekimlenerek kullanılır. Günlük konuşmada bu anlamda sıkça geçer.`;
    }
    if (pos.includes("adj") || pos.includes("sıfat")) {
      return `"${w}" Kurmancîde "${meaning}" anlamına gelen bir sıfattır. Bir kişinin, nesnenin veya durumun niteliğini belirtir; isimle birlikte kullanılır.`;
    }
    return `"${w}" Kurmancîde "${meaning}" anlamına gelen bir sözcüktür. Somut veya soyut bir kavramı adlandırır; günlük konuşma ve yazıda bu anlamda kullanılır.`;
  }

  return pos ? `${meaning} (${pos})` : meaning;
}

export function studyDefinitionFromGloss(
  gloss: string,
  headword: string,
  nativeLanguage: string,
  partOfSpeech?: string,
) {
  const meaning = gloss.trim();
  const w = headword.trim();
  const pos = (partOfSpeech || "").trim().toLowerCase();
  if (!meaning || !w) return "";
  if (nativeLanguage === "ku") return meaning;

  if (pos.includes("verb") || /mak$|mek$/.test(meaning)) {
    return `"${w}" lêkerek e û wateya wê "${meaning}" e; di axaftina rojane de tê bikaranîn.`;
  }
  if (pos.includes("adj")) {
    return `"${w}" rengdêrek e; wateya wê "${meaning}" e.`;
  }
  return `"${w}" navdêrek e û wateya wê "${meaning}" e.`;
}
