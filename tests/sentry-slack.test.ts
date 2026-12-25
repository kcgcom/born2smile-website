import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSentrySlackMessage, parseSentryWebhookPayload } from "../lib/sentry-slack";

test("Sentry Legacy Webhook 페이로드를 Slack 메시지로 변환한다", () => {
  const payload = parseSentryWebhookPayload({
    project_name: "website",
    level: "error",
    culprit: "app/page.tsx in HomePage",
    url: "https://born2smile.sentry.io/issues/12345/",
    event: {
      title: "Minified React error #418",
      environment: "production",
    },
  });
  assert.ok(payload);

  const msg = buildSentrySlackMessage(payload);
  assert.match(msg.text, /\*\[Sentry · website\] · ERROR · production\*/);
  assert.match(msg.text, /Minified React error #418/);
  assert.match(msg.text, /`app\/page\.tsx in HomePage`/);
  assert.match(msg.text, /<https:\/\/born2smile\.sentry\.io\/issues\/12345\/\|Sentry에서 보기>/);
});

test("잘못된 URL이 포함된 페이로드는 거부한다", () => {
  assert.equal(parseSentryWebhookPayload({ url: "not-a-url" }), null);
});
