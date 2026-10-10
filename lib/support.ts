/** Public support channels — used for feedback & premium requests. */
export const SUPPORT_WHATSAPP_E164 = "905526622895";
export const SUPPORT_WHATSAPP_DISPLAY = "0552 662 28 95";
export const SUPPORT_EMAIL = "nevzatkyak5@gmail.com";

export type SupportKind = "complaint" | "suggestion" | "request" | "wrong_definition";

export function whatsappSupportUrl(text: string) {
  return `https://wa.me/${SUPPORT_WHATSAPP_E164}?text=${encodeURIComponent(text)}`;
}

export function mailtoSupportUrl(subject: string, body: string) {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildSupportMessage(input: {
  kind: SupportKind;
  message: string;
  word?: string;
  definition?: string;
  uiLanguage?: string;
  studyLanguage?: string;
  nativeLanguage?: string;
}) {
  const kindLabel =
    input.kind === "complaint"
      ? "Şikayet"
      : input.kind === "suggestion"
        ? "Öneri"
        : input.kind === "request"
          ? "İstek"
          : "Yanlış tanım / örnek";

  const lines = [
    `CylleneCards — ${kindLabel}`,
    "",
    input.message.trim(),
  ];
  if (input.word?.trim()) lines.push("", `Kelime: ${input.word.trim()}`);
  if (input.definition?.trim()) lines.push(`Gösterilen tanım: ${input.definition.trim()}`);
  const meta = [
    input.uiLanguage && `UI: ${input.uiLanguage}`,
    input.nativeLanguage && `Ana dil: ${input.nativeLanguage}`,
    input.studyLanguage && `Hedef: ${input.studyLanguage}`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (meta) lines.push("", meta);
  return lines.join("\n");
}
