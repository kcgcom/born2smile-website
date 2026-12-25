import { z } from "zod";

const sentryWebhookSchema = z.object({
  action: z.string().nullish(),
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
      web_url: z.string().nullish(),
    })
    .passthrough()
    .nullish(),
  data: z
    .object({
      issue: z
        .object({
          title: z.string().nullish(),
          culprit: z.string().nullish(),
          level: z.string().nullish(),
          shortId: z.string().nullish(),
          permalink: z.string().nullish(),
          web_url: z.string().nullish(),
          project: z
            .object({
              name: z.string().nullish(),
              slug: z.string().nullish(),
            })
            .passthrough()
            .nullish(),
        })
        .passthrough()
        .nullish(),
      event: z
        .object({
          title: z.string().nullish(),
          environment: z.string().nullish(),
          culprit: z.string().nullish(),
          level: z.string().nullish(),
          web_url: z.string().nullish(),
        })
        .passthrough()
        .nullish(),
    })
    .passthrough()
    .nullish(),
}).passthrough();

export type SentryWebhookPayload = z.infer<typeof sentryWebhookSchema>;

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
  const parsed = sentryWebhookSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

const PROJECT_LABELS: Record<string, string> = {
  website: "born2smile",
};

export function buildSentrySlackMessage(payload: SentryWebhookPayload): { text: string } {
  const issue = payload.data?.issue;
  const dataEvent = payload.data?.event;

  const projectRaw =
    issue?.project?.slug ||
    issue?.project?.name ||
    payload.project_name ||
    payload.project_slug ||
    payload.project;
  const projectKey = projectRaw ? String(projectRaw) : "sentry";
  const project = PROJECT_LABELS[projectKey.toLowerCase()] ?? projectKey;

  const level = (
    issue?.level ||
    dataEvent?.level ||
    payload.level ||
    payload.event?.level ||
    "error"
  ).toUpperCase();

  const environment = dataEvent?.environment || payload.event?.environment;
  const title = truncate(
    issue?.title ||
      dataEvent?.title ||
      payload.event?.title ||
      payload.message ||
      "Sentry 알림이 발생했습니다.",
    220,
  );
  const culprit = issue?.culprit || dataEvent?.culprit || payload.culprit || payload.event?.culprit;
  const issueUrl = safeHttpUrl(
    issue?.permalink || issue?.web_url || dataEvent?.web_url || payload.url || payload.event?.web_url,
  );

  const headerParts = [`[Sentry · ${project}]`, level];
  if (environment) headerParts.push(environment);
  if (payload.action && payload.action !== "created") headerParts.push(payload.action);

  const lines = [
    `*${headerParts.join(" · ")}*`,
    issue?.shortId ? `[${issue.shortId}] ${title}` : title,
  ];
  if (culprit) {
    lines.push(`위치: \`${truncate(culprit, 160)}\``);
  }
  if (issueUrl) {
    lines.push(`<${issueUrl}|Sentry에서 보기>`);
  }

  return { text: lines.join("\n") };
}
