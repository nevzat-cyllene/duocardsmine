export type SupportKind = "complaint" | "suggestion" | "request" | "wrong_definition";

export function buildSupportMessage(input: {
  kind: SupportKind;
  message: string;
  word?: string;
  definition?: string;
  uiLanguage?: string;
  studyLanguage?: string;
  nativeLanguage?: string;
  userEmail?: string | null;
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
  if (input.userEmail?.trim()) lines.push("", `Kullanıcı: ${input.userEmail.trim()}`);
  const meta = [
    input.uiLanguage && `UI: ${input.uiLanguage}`,
    input.nativeLanguage && `Ana dil: ${input.nativeLanguage}`,
    input.studyLanguage && `Hedef: ${input.studyLanguage}`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (meta) lines.push(meta);
  return lines.join("\n");
}
