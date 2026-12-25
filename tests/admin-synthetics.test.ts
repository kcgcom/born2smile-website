import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildGrafanaCheckHref,
  formatSyntheticsFrequency,
  formatSyntheticsProbe,
  formatSyntheticsUptimePct,
  inferSyntheticsCheckType,
  truncateSyntheticsError,
} from "../lib/admin-synthetics";

test("Grafana Synthetic Monitoring 주기·리전·링크·유형을 안전하게 포맷한다", () => {
  assert.equal(formatSyntheticsFrequency(900_000), "15분마다");
  assert.equal(formatSyntheticsFrequency(3_600_000), "1시간마다");
  assert.equal(formatSyntheticsFrequency(0), "주기 미상");
  assert.equal(formatSyntheticsProbe("Seoul"), "서울 (Seoul)");
  assert.equal(formatSyntheticsProbe("Tokyo"), "도쿄 (Tokyo)");
  assert.equal(formatSyntheticsProbe("Frankfurt"), "Frankfurt");
  assert.equal(
    buildGrafanaCheckHref("https://graymarigold1938.grafana.net/", 148),
    "https://graymarigold1938.grafana.net/a/grafana-synthetic-monitoring-app/checks/148",
  );
  assert.equal(inferSyntheticsCheckType({ browser: {} }), "BROWSER");
  assert.equal(inferSyntheticsCheckType({ http: {} }), "HTTP");
  assert.equal(inferSyntheticsCheckType(null), "UNKNOWN");
  assert.equal(formatSyntheticsUptimePct(100), "100%");
  assert.equal(formatSyntheticsUptimePct(99.54), "99.5%");
  assert.equal(formatSyntheticsUptimePct(null), null);
  assert.equal(
    truncateSyntheticsError("  Minified React error #418\n  at hydration  "),
    "Minified React error #418 at hydration",
  );
});
