import type { Locale } from "./config";
import { createTranslator } from "./translate";
import { authFirstConnectionCopy } from "./auth-first-connection-copy";

export type AuthEmailKind = "verify-email" | "reset-password";
export type AuthEmail = { subject: string; html: string; text: string };
export const authLinkLifetimeSeconds = 60 * 60;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

export function authEmailContent(
  kind: AuthEmailKind,
  locale: Locale,
  input: { url: string; name?: string },
): AuthEmail {
  const t = createTranslator(locale);
  const copy = authFirstConnectionCopy[locale];
  const verify = kind === "verify-email";
  const subject = t(
    verify ? "authEmailVerifySubject" : "authEmailResetSubject",
  );
  const action = t(verify ? "authEmailVerifyAction" : "authEmailResetAction");
  const greeting = verify
    ? t("authEmailVerifyGreeting").replace("{name}", input.name ?? "")
    : t("authEmailResetIntro");
  const ignore = t(verify ? "authEmailVerifyIgnore" : "authEmailResetIgnore");
  const expiry = verify ? copy.expiryVerify : copy.expiryReset;
  const safeUrl = escapeHtml(input.url);
  const markPath = "/pearl/koi-a.svg";
  const mark = URL.canParse(markPath, input.url)
    ? `<img src="${escapeHtml(new URL(markPath, input.url).href)}" alt="" width="32" height="32" style="vertical-align:middle;margin-right:8px">`
    : "";

  return {
    subject,
    text: [
      "SkillSwap",
      subject,
      greeting,
      expiry,
      action,
      input.url,
      ignore,
    ].join("\n\n"),
    html: `<!doctype html>
<html lang="${locale}">
<body style="margin:0;padding:24px;background:#f5f7fa;color:#182b3e;font-family:Arial,sans-serif;line-height:1.5">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #dce4ed;border-radius:14px"><tr><td style="padding:28px">
<p style="margin:0 0 20px;font-weight:bold;font-size:18px;color:#182b3e">${mark}SkillSwap</p>
<h1 style="margin:0 0 12px;color:#182b3e;font-size:24px;line-height:1.25">${escapeHtml(subject)}</h1>
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(expiry)}</p>
<p style="margin:24px 0"><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#2357a5;color:white;font-weight:bold;text-decoration:none">${escapeHtml(action)}</a></p>
<p style="color:#526475;font-size:14px">${escapeHtml(ignore)}</p>
<p style="color:#526475;font-size:12px;overflow-wrap:anywhere;word-break:break-all">${escapeHtml(copy.copyLink)}<br><a href="${safeUrl}" style="color:#2357a5">${safeUrl}</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`,
  };
}
