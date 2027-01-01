/**
 * Notification channels. in_app is always written to the notifications table.
 * telegram / email are best-effort and only active when their env is set —
 * absent env degrades to in-app (documented).
 */
import type { NotifySender } from "./run-watch";

export async function sendTelegram(userId: string, title: string, body: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: `${title}\n${body}`.slice(0, 4000) }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendEmail(userId: string, title: string, body: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL_TO;
  if (!key || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: "screentraveler@resend.dev",
        to,
        subject: title.slice(0, 120),
        text: body.slice(0, 3000),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Engine notify hook: in_app is persisted by the engine; extra channels here. */
export const notifySender: NotifySender = async (channel, userId, title, body) => {
  if (channel === "telegram") return sendTelegram(userId, title, body);
  if (channel === "email") return sendEmail(userId, title, body);
  return false;
};
