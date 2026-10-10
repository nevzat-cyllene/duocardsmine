import { buildSupportMessage, type SupportKind } from "@/lib/support";

/** Inbox targets — server-only; never expose in UI. */
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "nevzatkyak5@gmail.com";
const SUPPORT_WHATSAPP_E164 = (process.env.SUPPORT_WHATSAPP_E164 || "905526622895").replace(/\D/g, "");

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

/** Optional: set CALLMEBOT_API_KEY after activating CallMeBot on the owner WhatsApp. */
async function sendWhatsApp(body: string) {
  const apiKey = process.env.CALLMEBOT_API_KEY?.trim();
  if (!apiKey) return null;

  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", SUPPORT_WHATSAPP_E164);
  url.searchParams.set("text", body.slice(0, 3500));
  url.searchParams.set("apikey", apiKey);

  const response = await fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`WhatsApp failed (${response.status}): ${detail.slice(0, 120)}`);
  }
  return "callmebot" as const;
}

export async function deliverSupportMessage(payload: SupportPayload) {
  const body = buildSupportMessage(payload);
  const channels: string[] = [];
  const errors: string[] = [];

  try {
    channels.push(await sendEmail(payload, body));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "email");
  }

  try {
    const wa = await sendWhatsApp(body);
    if (wa) channels.push(wa);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "whatsapp");
  }

  if (!channels.length) {
    throw new Error(errors[0] || "Delivery failed");
  }

  return { channels, errors, body };
}
