import { buildSupportMessage, type SupportKind } from "@/lib/support";

/** Owner inbox — server-only; never shown in the UI. */
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "nevzatkyak5@gmail.com";

export type SupportPayload = {
  kind: SupportKind;
  message: string;
  word?: string;
  definition?: string;
  uiLanguage?: string;
  nativeLanguage?: string;
  studyLanguage?: string;
  userEmail?: string | null;
};

function subjectFor(kind: SupportKind, word?: string) {
  const label =
    kind === "complaint"
      ? "Şikayet"
      : kind === "suggestion"
        ? "Öneri"
        : kind === "request"
          ? "İstek"
          : "Yanlış tanım";
  return word?.trim()
    ? `CylleneCards — ${label}: ${word.trim()}`
    : `CylleneCards — ${label}`;
}

/**
 * Email-only delivery (reliable for a small product).
 * Prefer RESEND_API_KEY in production; FormSubmit is the zero-config fallback.
 * WhatsApp/Meta Cloud API is out of scope until a Business account is set up.
 */
async function sendEmail(payload: SupportPayload, body: string) {
  const subject = subjectFor(payload.kind, payload.word);
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (resendKey) {
    const from = process.env.SUPPORT_FROM_EMAIL || "CylleneCards <onboarding@resend.dev>";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [SUPPORT_EMAIL],
        subject,
        text: `${body}\n\n—\nGönderen: ${payload.userEmail || "anon"}`,
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Resend failed (${response.status}): ${detail.slice(0, 160)}`);
    }
    return "resend" as const;
  }

  // Zero-config fallback (confirm once in the inbox the first time).
  const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(SUPPORT_EMAIL)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      name: payload.userEmail || "CylleneCards user",
      email: payload.userEmail || "noreply@cyllenecards.app",
      _subject: subject,
      _template: "table",
      _captcha: "false",
      message: body,
      kind: payload.kind,
      word: payload.word || "",
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Email failed (${response.status}): ${detail.slice(0, 160)}`);
  }
  return "formsubmit" as const;
}

export async function deliverSupportMessage(payload: SupportPayload) {
  const body = buildSupportMessage(payload);
  const channel = await sendEmail(payload, body);
  return { channels: [channel], errors: [] as string[], body };
}
