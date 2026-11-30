import { extractBearerToken, timingSafeStringEqual } from "@/lib/secret-compare";

export function isValidCronAuthorization(
  cronSecret: string | undefined,
  authorization: string | null,
): boolean {
  if (!cronSecret) return false;
  const token = extractBearerToken(authorization);
  if (!token) return false;
  return timingSafeStringEqual(token, cronSecret);
}
