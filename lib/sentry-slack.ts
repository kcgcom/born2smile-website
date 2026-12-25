import { z } from "zod";

const sentryLegacyWebhookSchema = z.object({
  project: z.string().optional(),
  project_name: z.string().optional(),
  project_slug: z.string().optional(),
  level: z.string().optional(),
  message: z.string().optional(),
  culprit: z.string().optional(),
  url: z.string().url().optional(),
  event: z
    .object({
      title: z.string().optional(),
      environment: z.string().optional(),
      culprit: z.string().optional(),
      level: z.string().optional(),
    })
    .passthrough()
    .optional(),
}).passthrough();

export type SentryWebhookPayload = z.infer<typeof sentryLegacyWebhookSchema>;

function truncate(text: string, maxLength = 300): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

export function parseSentryWebhookPayload(raw: unknown): SentryWebhookPayload | null {
  const parsed = sentryLegacyWebhookSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function buildSentrySlackMessage(payload: SentryWebhookPayload): { text: string } {
  const project = payload.project_name || payload.project_slug || payload.project || "sentry";
  const level = (payload.level || payload.event?.level || "error").toUpperCase();
  const environment = payload.event?.environment;
  const title = truncate(
    payload.event?.title || payload.message || "Sentry 알림이 발생했습니다.",
    220,
  );
  const culprit = payload.culprit || payload.event?.culprit;

  const headerParts = [`[Sentry · ${project}]`, level];
  if (environment) headerParts.push(environment);

  const lines = [
    `*${headerParts.join(" · ")}*`,
    title,
  ];
  if (culprit) {
    lines.push(`위치: \`${truncate(culprit, 160)}\``);
  }
  if (payload.url) {
    lines.push(`<${payload.url}|Sentry에서 보기>`);
  }

  return { text: lines.join("\n") };
}
