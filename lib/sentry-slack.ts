import { z } from "zod";

const sentryLegacyWebhookSchema = z.object({
  project: z.union([z.string(), z.number()]).nullish(),
  project_name: z.string().nullish(),
  project_slug: z.string().nullish(),
  level: z.string().nullish(),
  message: z.string().nullish(),
  culprit: z.string().nullish(),
  url: z.string().nullish(),
  event: z
    .object({
      title: z.string().nullish(),
      environment: z.string().nullish(),
      culprit: z.string().nullish(),
      level: z.string().nullish(),
    })
    .passthrough()
    .nullish(),
}).passthrough();

export type SentryWebhookPayload = z.infer<typeof sentryLegacyWebhookSchema>;

function truncate(text: string, maxLength = 300): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function parseSentryWebhookPayload(raw: unknown): SentryWebhookPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = sentryLegacyWebhookSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function buildSentrySlackMessage(payload: SentryWebhookPayload): { text: string } {
  const projectRaw = payload.project_name || payload.project_slug || payload.project;
  const project = projectRaw ? String(projectRaw) : "sentry";
  const level = (payload.level || payload.event?.level || "error").toUpperCase();
  const environment = payload.event?.environment;
  const title = truncate(
    payload.event?.title || payload.message || "Sentry 알림이 발생했습니다.",
    220,
  );
  const culprit = payload.culprit || payload.event?.culprit;
  const issueUrl = safeHttpUrl(payload.url);

  const headerParts = [`[Sentry · ${project}]`, level];
  if (environment) headerParts.push(environment);

  const lines = [
    `*${headerParts.join(" · ")}*`,
    title,
  ];
  if (culprit) {
    lines.push(`위치: \`${truncate(culprit, 160)}\``);
  }
  if (issueUrl) {
    lines.push(`<${issueUrl}|Sentry에서 보기>`);
  }

  return { text: lines.join("\n") };
}
