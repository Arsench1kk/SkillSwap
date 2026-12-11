export function isPilotSignupAllowed(
  email: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const invitations = env.SKILLSWAP_PILOT_INVITE_EMAILS;
  if (invitations === undefined && env.SKILLSWAP_HOSTED_COURSE !== "true") {
    return true;
  }
  const candidate = email.trim().toLowerCase();
  return Boolean(
    candidate &&
    invitations
      ?.split(/[\s,]+/)
      .some((invited) => invited.toLowerCase() === candidate),
  );
}
