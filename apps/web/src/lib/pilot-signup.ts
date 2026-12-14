import { z } from "zod";

const invitationList = z.array(z.email()).min(1);

export function isHostedPublicSignup(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return (
    env.SKILLSWAP_HOSTED_COURSE === "true" &&
    env.SKILLSWAP_HOSTED_SIGNUP === "public"
  );
}

export function isPilotSignupAllowed(
  email: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  if (isHostedPublicSignup(env)) return true;
  const invitations = env.SKILLSWAP_PILOT_INVITE_EMAILS;
  if (invitations === undefined && env.SKILLSWAP_HOSTED_COURSE !== "true") {
    return true;
  }
  const parsed = invitationList.safeParse(
    invitations
      ?.trim()
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean),
  );
  return parsed.success && parsed.data.includes(email.trim().toLowerCase());
}
