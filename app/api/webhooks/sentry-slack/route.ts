import { timingSafeStringEqual } from "@/lib/secret-compare";
import { buildSentrySlackMessage, parseSentryWebhookPayload } from "@/lib/sentry-slack";

export async function POST(request: Request) {
  const secret = process.env.SENTRY_SLACK_WEBHOOK_SECRET?.trim();
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token")?.trim();
  const authHeader = request.headers.get("authorization")?.trim();
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const provided = queryToken || bearerToken;

  if (!secret || !provided || !timingSafeStringEqual(provided, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const slackWebhookUrl = process.env.SLACK_ALERTS_WEBHOOK_URL?.trim();
  if (!slackWebhookUrl || !slackWebhookUrl.startsWith("https://hooks.slack.com/services/")) {
    return Response.json({ error: "Slack webhook not configured" }, { status: 503 });
  }

  const rawBody = await request.json().catch(() => null);
  const payload = parseSentryWebhookPayload(rawBody);
  if (!payload) {
    return Response.json({ error: "Invalid Sentry webhook payload" }, { status: 400 });
  }

  const slackBody = buildSentrySlackMessage(payload);
  try {
    const slackRes = await fetch(slackWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(slackBody),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!slackRes.ok) {
      console.warn("[sentry-slack] Slack webhook returned error", { status: slackRes.status });
      return Response.json({ error: "Slack delivery failed" }, { status: 502 });
    }
    return Response.json({ ok: true });
  } catch {
    console.warn("[sentry-slack] Slack webhook request failed");
    return Response.json({ error: "Slack delivery failed" }, { status: 502 });
  }
}
