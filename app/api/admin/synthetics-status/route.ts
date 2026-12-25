import { z } from "zod";
import {
  buildGrafanaCheckHref,
  inferSyntheticsCheckType,
  truncateSyntheticsError,
  type SyntheticsCheckSummary,
  type SyntheticsFailureSummary,
  type SyntheticsSlotStatus,
  type SyntheticsStatusData,
  type SyntheticsTimelineSlot,
} from "@/lib/admin-synthetics";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const HEADERS = ADMIN_HEADERS;
const PROM_DATASOURCE_UID = "grafanacloud-prom";
const LOKI_DATASOURCE_UID = "grafanacloud-logs";
const MAX_FAILURE_LOG_FETCHES = 4;

const smProbeSchema = z.object({
  id: z.number(),
  name: z.string(),
}).passthrough();

const smCheckSchema = z.object({
  id: z.number(),
  job: z.string().min(1),
  target: z.string().default(""),
  enabled: z.boolean().default(true),
  frequency: z.number().nonnegative().default(0),
  probes: z.array(z.number()).default([]),
  settings: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

const promQueryResponseSchema = z.object({
  status: z.string(),
  data: z.object({
    result: z.array(
      z.object({
        metric: z.record(z.string(), z.string()),
        value: z.tuple([z.number(), z.string()]),
      }),
    ),
  }),
});

const promRangeResponseSchema = z.object({
  status: z.string(),
  data: z.object({
    result: z.array(
      z.object({
        metric: z.record(z.string(), z.string()),
        values: z.array(z.tuple([z.number(), z.string()])),
      }),
    ),
  }),
});

const lokiQueryResponseSchema = z.object({
  status: z.string(),
  data: z.object({
    result: z.array(
      z.object({
        stream: z.record(z.string(), z.string()).optional(),
        values: z.array(z.tuple([z.string(), z.string()])),
      }),
    ),
  }),
});

async function fetchJsonWithBearer(url: string, token: string): Promise<Response> {
  return fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
}

async function queryPrometheus(
  grafanaUrl: string,
  grafanaToken: string,
  promql: string,
) {
  const base = grafanaUrl.replace(/\/+$/, "");
  const url = `${base}/api/datasources/proxy/uid/${PROM_DATASOURCE_UID}/api/v1/query?query=${encodeURIComponent(promql)}`;
  const res = await fetchJsonWithBearer(url, grafanaToken);
  if (!res.ok) return null;
  const parsed = promQueryResponseSchema.safeParse(await res.json());
  if (!parsed.success || parsed.data.status !== "success") return null;
  return parsed.data.data.result;
}

async function queryPrometheusRange(
  grafanaUrl: string,
  grafanaToken: string,
  promql: string,
  startSec: number,
  endSec: number,
  stepSec: number,
) {
  const base = grafanaUrl.replace(/\/+$/, "");
  const url =
    `${base}/api/datasources/proxy/uid/${PROM_DATASOURCE_UID}/api/v1/query_range` +
    `?query=${encodeURIComponent(promql)}&start=${startSec}&end=${endSec}&step=${stepSec}`;
  const res = await fetchJsonWithBearer(url, grafanaToken);
  if (!res.ok) return null;
  const parsed = promRangeResponseSchema.safeParse(await res.json());
  if (!parsed.success || parsed.data.status !== "success") return null;
  return parsed.data.data.result;
}

async function fetchLatestFailureLog(
  grafanaUrl: string,
  grafanaToken: string,
  jobName: string,
  probeName: string,
  fallbackIso: string,
): Promise<SyntheticsFailureSummary> {
  try {
    const base = grafanaUrl.replace(/\/+$/, "");
    const logql = `{job="${jobName.replace(/"/g, '\\"')}"}`;
    const endSec = Math.floor(Date.now() / 1000);
    const startSec = endSec - 4 * 3600;
    const url =
      `${base}/api/datasources/proxy/uid/${LOKI_DATASOURCE_UID}/loki/api/v1/query_range` +
      `?query=${encodeURIComponent(logql)}&start=${startSec}&end=${endSec}&limit=10&direction=backward`;
    const res = await fetchJsonWithBearer(url, grafanaToken);
    if (!res.ok) {
      return { probe: probeName, startedAt: fallbackIso, errorMessage: null };
    }
    const parsed = lokiQueryResponseSchema.safeParse(await res.json());
    if (!parsed.success || parsed.data.status !== "success") {
      return { probe: probeName, startedAt: fallbackIso, errorMessage: null };
    }
    for (const stream of parsed.data.data.result) {
      for (const [tsNs, line] of stream.values) {
        if (/error|failed|exit status|expected:/i.test(line)) {
          const ms = tsNs.length > 6 ? Number(tsNs.slice(0, -6)) : Number.NaN;
          return {
            probe: stream.stream?.probe || probeName,
            startedAt: Number.isFinite(ms) ? new Date(ms).toISOString() : fallbackIso,
            errorMessage: truncateSyntheticsError(line),
          };
        }
      }
    }
  } catch {
    // Ignore log lookup failures and fall back to metric-level summary
  }
  return { probe: probeName, startedAt: fallbackIso, errorMessage: null };
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const smToken = process.env.GRAFANA_SM_TOKEN?.trim();
  const smApiUrl = process.env.GRAFANA_SM_API_URL?.trim().replace(/\/+$/, "");
  const grafanaUrl = process.env.GRAFANA_URL?.trim().replace(/\/+$/, "");
  const grafanaToken = process.env.GRAFANA_API_TOKEN?.trim();

  if (!smToken || !smApiUrl || !grafanaUrl) {
    return Response.json({ data: { configured: false } satisfies SyntheticsStatusData }, { headers: HEADERS });
  }

  try {
    const endHourSec = Math.floor(Date.now() / 3600_000) * 3600;
    const startHourSec = endHourSec - 23 * 3600;

    const [checksRes, probesRes, successMetrics, durationMetrics, uptime24hMetrics, rangeMetrics] = await Promise.all([
      fetchJsonWithBearer(`${smApiUrl}/api/v1/check/list`, smToken),
      fetchJsonWithBearer(`${smApiUrl}/api/v1/probe/list`, smToken),
      grafanaToken ? queryPrometheus(grafanaUrl, grafanaToken, "last_over_time(probe_success[4h])") : Promise.resolve(null),
      grafanaToken ? queryPrometheus(grafanaUrl, grafanaToken, "last_over_time(probe_duration_seconds[4h])") : Promise.resolve(null),
      grafanaToken ? queryPrometheus(grafanaUrl, grafanaToken, "avg_over_time(probe_success[24h])") : Promise.resolve(null),
      grafanaToken
        ? queryPrometheusRange(grafanaUrl, grafanaToken, "min_over_time(probe_success[1h])", startHourSec, endHourSec, 3600)
        : Promise.resolve(null),
    ]);

    if (!checksRes.ok || !probesRes.ok) {
      console.warn("[synthetics-status] Grafana SM API returned an error", {
        checksStatus: checksRes.status,
        probesStatus: probesRes.status,
      });
      return unavailableResponse();
    }

    const parsedChecks = z.array(smCheckSchema).safeParse(await checksRes.json());
    const parsedProbes = z.array(smProbeSchema).safeParse(await probesRes.json());
    if (!parsedChecks.success || !parsedProbes.success) {
      console.warn("[synthetics-status] Invalid Grafana SM API response");
      return unavailableResponse();
    }

    const probeNameById = new Map(parsedProbes.data.map((p) => [p.id, p.name]));

    const statusByJob = new Map<
      string,
      { hasFailures: boolean; failingProbe: string; lastCheckedAt: string | null }
    >();
    if (successMetrics) {
      for (const sample of successMetrics) {
        const job = sample.metric.job;
        if (!job) continue;
        const val = Number(sample.value[1]);
        const tsIso = new Date(sample.value[0] * 1000).toISOString();
        const probe = sample.metric.probe ?? "unknown";
        const existing = statusByJob.get(job);
        const failed = Number.isFinite(val) && val < 1;
        if (!existing) {
          statusByJob.set(job, {
            hasFailures: failed,
            failingProbe: failed ? probe : "",
            lastCheckedAt: tsIso,
          });
        } else {
          if (failed) {
            existing.hasFailures = true;
            if (!existing.failingProbe) existing.failingProbe = probe;
          }
          if (!existing.lastCheckedAt || tsIso > existing.lastCheckedAt) {
            existing.lastCheckedAt = tsIso;
          }
        }
      }
    }

    const avgLatencyByJob = new Map<string, number>();
    if (durationMetrics) {
      const accum = new Map<string, { sum: number; count: number }>();
      for (const sample of durationMetrics) {
        const job = sample.metric.job;
        const sec = Number(sample.value[1]);
        if (!job || !Number.isFinite(sec)) continue;
        const prev = accum.get(job) ?? { sum: 0, count: 0 };
        prev.sum += sec * 1000;
        prev.count += 1;
        accum.set(job, prev);
      }
      for (const [job, { sum, count }] of accum) {
        avgLatencyByJob.set(job, Math.round(sum / count));
      }
    }

    const uptime24hByJob = new Map<string, number>();
    if (uptime24hMetrics) {
      const accum = new Map<string, { sum: number; count: number }>();
      for (const sample of uptime24hMetrics) {
        const job = sample.metric.job;
        const ratio = Number(sample.value[1]);
        if (!job || !Number.isFinite(ratio)) continue;
        const prev = accum.get(job) ?? { sum: 0, count: 0 };
        prev.sum += ratio * 100;
        prev.count += 1;
        accum.set(job, prev);
      }
      for (const [job, { sum, count }] of accum) {
        uptime24hByJob.set(job, Math.round((sum / count) * 10) / 10);
      }
    }

    const timelineByJob = new Map<string, SyntheticsTimelineSlot[]>();
    if (rangeMetrics) {
      const bucketStatesByJob = new Map<string, Map<number, { up: number; down: number }>>();
      for (const series of rangeMetrics) {
        const job = series.metric.job;
        if (!job) continue;
        let byBucket = bucketStatesByJob.get(job);
        if (!byBucket) {
          byBucket = new Map();
          bucketStatesByJob.set(job, byBucket);
        }
        for (const [tsSec, valStr] of series.values) {
          const val = Number(valStr);
          if (!Number.isFinite(val)) continue;
          const bucket = Math.floor(tsSec / 3600) * 3600;
          const prev = byBucket.get(bucket) ?? { up: 0, down: 0 };
          if (val >= 1) prev.up += 1;
          else prev.down += 1;
          byBucket.set(bucket, prev);
        }
      }

      for (const [job, byBucket] of bucketStatesByJob) {
        const slots: SyntheticsTimelineSlot[] = [];
        for (let i = 0; i < 24; i += 1) {
          const bucketSec = startHourSec + i * 3600;
          const counts = byBucket.get(bucketSec);
          let status: SyntheticsSlotStatus = "unknown";
          if (counts) {
            if (counts.down === 0 && counts.up > 0) status = "up";
            else if (counts.up === 0 && counts.down > 0) status = "down";
            else if (counts.up > 0 && counts.down > 0) status = "degraded";
          }
          slots.push({
            timestamp: new Date(bucketSec * 1000).toISOString(),
            status,
          });
        }
        timelineByJob.set(job, slots);
      }
    }

    const scopedChecks = parsedChecks.data.filter(
      (c) => c.job.toLowerCase().includes("born2smile") || c.target.toLowerCase().includes("born2smile"),
    );

    const failingChecks = grafanaToken
      ? scopedChecks.filter((c) => statusByJob.get(c.job)?.hasFailures).slice(0, MAX_FAILURE_LOG_FETCHES)
      : [];

    const failureDetails = new Map<string, SyntheticsFailureSummary>();
    if (grafanaToken && failingChecks.length > 0) {
      const results = await Promise.all(
        failingChecks.map(async (c) => {
          const st = statusByJob.get(c.job);
          const detail = await fetchLatestFailureLog(
            grafanaUrl,
            grafanaToken,
            c.job,
            st?.failingProbe || "unknown",
            st?.lastCheckedAt || new Date().toISOString(),
          );
          return [c.job, detail] as const;
        }),
      );
      for (const [job, detail] of results) {
        failureDetails.set(job, detail);
      }
    }

    const metricsAvailable = Boolean(grafanaToken && successMetrics !== null);
    if (!metricsAvailable) {
      console.warn("[synthetics-status] Prometheus metrics unavailable (check GRAFANA_API_TOKEN)");
    }

    const checks: SyntheticsCheckSummary[] = scopedChecks
      .map((check) => {
        const st = statusByJob.get(check.job);
        const probeNames = check.probes
          .map((id) => probeNameById.get(id))
          .filter((name): name is string => Boolean(name));

        return {
          id: check.id,
          name: check.job,
          target: check.target,
          checkType: inferSyntheticsCheckType(check.settings),
          enabled: check.enabled,
          frequencyMs: check.frequency,
          probes: probeNames,
          statusKnown: Boolean(metricsAvailable && st),
          hasFailures: st?.hasFailures ?? false,
          lastCheckedAt: st?.lastCheckedAt ?? null,
          avgLatencyMs: avgLatencyByJob.get(check.job) ?? null,
          uptime24hPct: uptime24hByJob.get(check.job) ?? null,
          timeline24h: timelineByJob.get(check.job) ?? [],
          href: buildGrafanaCheckHref(grafanaUrl, check.id),
          latestFailure: failureDetails.get(check.job) ?? null,
        };
      })
      .sort((a, b) => {
        const aFail = a.hasFailures ? 1 : 0;
        const bFail = b.hasFailures ? 1 : 0;
        if (aFail !== bFail) return bFail - aFail;
        return a.name.localeCompare(b.name);
      });

    const data: SyntheticsStatusData = {
      configured: true,
      metricsAvailable,
      checks,
      fetchedAt: new Date().toISOString(),
    };
    return Response.json({ data }, { headers: HEADERS });
  } catch {
    console.warn("[synthetics-status] Grafana API request failed");
    return unavailableResponse();
  }
}

function unavailableResponse() {
  return Response.json(
    { message: "Grafana Synthetic Monitoring 상태를 불러오지 못했습니다." },
    { status: 503, headers: HEADERS },
  );
}
