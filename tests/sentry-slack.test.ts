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

test("null 필드나 빈 url이 포함된 Sentry 테스트 이벤트도 안전하게 처리한다", () => {
  const payload = parseSentryWebhookPayload({
    project: 12345,
    project_name: null,
    level: null,
    message: "Test event",
    culprit: null,
    url: "",
    event: null,
  });
  assert.ok(payload);

  const msg = buildSentrySlackMessage(payload);
  assert.match(msg.text, /\*\[Sentry · 12345\] · ERROR\*/);
  assert.match(msg.text, /Test event/);
  assert.doesNotMatch(msg.text, /Sentry에서 보기/);
});

test("객체가 아닌 페이로드는 거부한다", () => {
  assert.equal(parseSentryWebhookPayload(null), null);
  assert.equal(parseSentryWebhookPayload(["bad"]), null);
});
