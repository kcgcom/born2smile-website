import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildChecklyMonitorHref,
  extractChecklyResultError,
  formatChecklyFrequency,
  formatChecklyLocation,
} from "../lib/admin-checkly";

test("Checkly 주기·리전·링크를 안전하게 포맷한다", () => {
  assert.equal(formatChecklyFrequency(15), "15분마다");
  assert.equal(formatChecklyFrequency(180), "3시간마다");
  assert.equal(formatChecklyFrequency(0), "주기 미상");
  assert.equal(formatChecklyLocation("ap-northeast-2"), "서울 (ap-northeast-2)");
  assert.equal(formatChecklyLocation("ap-northeast-1"), "도쿄 (ap-northeast-1)");
  assert.equal(formatChecklyLocation("eu-west-1"), "eu-west-1");
  assert.equal(
    buildChecklyMonitorHref("acc-123", "chk-456"),
    "https://app.checklyhq.com/accounts/acc-123/checks/chk-456",
  );
});

test("Checkly check-result 응답에서 브라우저·API 오류 메시지를 추출한다", () => {
  assert.equal(extractChecklyResultError(null), null);
  assert.equal(
    extractChecklyResultError({
      browserCheckResult: {
        errors: [{ message: "Minified React error #418;\nvisit https://react.dev/errors/418" }],
      },
    }),
    "Minified React error #418; visit https://react.dev/errors/418",
  );
  assert.equal(
    extractChecklyResultError({
      apiCheckResult: {
        assertions: [{ source: "STATUS_CODE", passed: false, error: "Expected 200 but got 503" }],
      },
    }),
    "Expected 200 but got 503",
  );
  assert.equal(
    extractChecklyResultError({ scriptError: "  Timeout 20000ms exceeded  " }),
    "Timeout 20000ms exceeded",
  );
});
