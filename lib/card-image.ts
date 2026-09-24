function hashSeed(value: string) {
  let hash = 0;
  const text = value.normalize("NFKC").trim().toLocaleLowerCase("en-US");
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function firstToken(value: string) {
  const token = value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .find((part) => part.length > 1);
  return token || "concept";
}

/** Stable, word-related image URL for flashcards. */
export function cardImageUrl(target: string, size = 768) {
  const word = target.trim() || "learning";
  const seed = hashSeed(word);
  const prompt = `photorealistic clear photo of "${word}", the literal everyday meaning of this English word or phrase, single subject centered, plain soft background, no text, no letters, no watermark, no logo`;
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${size}&height=${size}&nologo=true&seed=${seed}`;
}

export function cardImageFallback(target: string, size = 768) {
  const tag = firstToken(target);
  return `https://loremflickr.com/${size}/${size}/${encodeURIComponent(tag)}?lock=${hashSeed(target)}`;
}
