import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  buildSeasonThemeHeadScript,
  defaultSiteThemeConfig,
  isValidSeasonMonthDay,
  normalizeSiteThemeConfig,
  resolveActiveSeasonTheme,
  type SiteThemeConfig,
} from "../components/themes/season-schedules";
import { siteThemeSchema } from "../lib/blog-validation";

function runHeadScript(
  config: SiteThemeConfig,
  options: {
    pathname?: string;
    search?: string;
    isAdmin?: boolean;
    throwStorage?: boolean;
    initialTheme?: string;
    dateIso?: string;
  } = {},
): string | undefined {
  const dataset: Record<string, string> = {};
  if (options.initialTheme) dataset.seasonTheme = options.initialTheme;
  const RealDate = Date;
  const fixedIso = options.dateIso;
  let MockDate: DateConstructor = RealDate;
  if (fixedIso) {
    const fixedTime = new RealDate(fixedIso).getTime();
    MockDate = class extends RealDate {
      constructor() {
        super(fixedTime);
      }
    } as DateConstructor;
  }

  const script = buildSeasonThemeHeadScript(config);
  runInNewContext(script, {
    Date: MockDate,
    Intl,
    URLSearchParams,
    location: {
      pathname: options.pathname ?? "/",
      search: options.search ?? "",
    },
    document: {
      documentElement: { dataset },
    },
    localStorage: {
      getItem: (key: string) => {
        if (options.throwStorage) throw new Error("SecurityError");
        if (key === "born2smile-admin") return options.isAdmin ? "1" : null;
        return null;
      },
    },
  });
  return dataset.seasonTheme;
}

describe("season theme config & validation", () => {
  test("유효하지 않은 입력은 기본 설정으로 안전하게 정규화한다", () => {
    const defaults = defaultSiteThemeConfig();
    assert.deepEqual(normalizeSiteThemeConfig(null), defaults);
    assert.deepEqual(
      normalizeSiteThemeConfig({
        mode: "unknown",
        forcedTheme: "spring",
        schedules: {
          "winter-night": { startMonth: 2, startDay: 30, endMonth: 12, endDay: 31 },
        },
      }),
      defaults,
    );

    assert.equal(isValidSeasonMonthDay(2, 29), true);
    assert.equal(isValidSeasonMonthDay(2, 30), false);
    assert.equal(isValidSeasonMonthDay(4, 31), false);
    assert.equal(siteThemeSchema.safeParse(defaults).success, true);
    assert.equal(
      siteThemeSchema.safeParse({
        ...defaults,
        schedules: {
          ...defaults.schedules,
          "winter-night": { startMonth: 2, startDay: 30, endMonth: 3, endDay: 1 },
        },
      }).success,
      false,
    );

    // 기존 DB에 winter-night만 저장된 구버전 데이터도 신규 계절 기본 일정으로 안전하게 보완
    const legacyNormalized = normalizeSiteThemeConfig({
      mode: "auto",
      forcedTheme: "winter-night",
      schedules: {
        "winter-night": { startMonth: 12, startDay: 10, endMonth: 12, endDay: 31 },
      },
    });
    assert.deepEqual(legacyNormalized.schedules["spring-blossom"], {
      startMonth: 3,
      startDay: 25,
      endMonth: 4,
      endDay: 15,
    });
    assert.deepEqual(legacyNormalized.schedules["summer-ocean"], {
      startMonth: 7,
      startDay: 20,
      endMonth: 8,
      endDay: 20,
    });
    assert.deepEqual(legacyNormalized.schedules["autumn-foliage"], {
      startMonth: 10,
      startDay: 15,
      endMonth: 11,
      endDay: 10,
    });
  });

  test("자동·강제 활성·강제 비활성 및 연말~연초 기간을 KST 기준으로 정확히 판별한다", () => {
    const defaults = defaultSiteThemeConfig();
    // 2026-12-15 00:30 KST = 2026-12-14 15:30 UTC
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-12-14T15:30:00Z")), "winter-night");
    // 2026-12-14 23:30 KST = 2026-12-14 14:30 UTC
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-12-14T14:30:00Z")), "default");
    // 봄 벚꽃 기간 (3/25 ~ 4/15 KST)
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-03-25T00:10:00+09:00")), "spring-blossom");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-04-15T23:50:00+09:00")), "spring-blossom");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-04-16T00:10:00+09:00")), "default");
    // 한여름 바다 윤슬 기간 (7/20 ~ 8/20 KST)
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-07-20T00:10:00+09:00")), "summer-ocean");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-08-20T23:50:00+09:00")), "summer-ocean");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-08-21T00:10:00+09:00")), "default");
    // 만추 단풍·은행잎 기간 (10/15 ~ 11/10 KST)
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-10-15T00:10:00+09:00")), "autumn-foliage");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-11-10T23:50:00+09:00")), "autumn-foliage");
    assert.equal(resolveActiveSeasonTheme(defaults, new Date("2026-11-11T00:10:00+09:00")), "default");

    const yearWrap: SiteThemeConfig = {
      ...defaults,
      schedules: {
        ...defaults.schedules,
        "winter-night": { startMonth: 12, startDay: 20, endMonth: 1, endDay: 5 },
      },
    };
    assert.equal(resolveActiveSeasonTheme(yearWrap, new Date("2027-01-03T12:00:00+09:00")), "winter-night");
    assert.equal(resolveActiveSeasonTheme(yearWrap, new Date("2027-01-06T12:00:00+09:00")), "default");

    assert.equal(
      resolveActiveSeasonTheme({ ...defaults, mode: "force-active" }, new Date("2026-07-01T12:00:00+09:00")),
      "winter-night",
    );
    assert.equal(
      resolveActiveSeasonTheme(
        { ...defaults, mode: "force-active", forcedTheme: "spring-blossom" },
        new Date("2026-07-01T12:00:00+09:00"),
      ),
      "spring-blossom",
    );
    assert.equal(
      resolveActiveSeasonTheme(
        { ...defaults, mode: "force-active", forcedTheme: "summer-ocean" },
        new Date("2026-01-15T12:00:00+09:00"),
      ),
      "summer-ocean",
    );
    assert.equal(
      resolveActiveSeasonTheme(
        { ...defaults, mode: "force-active", forcedTheme: "autumn-foliage" },
        new Date("2026-01-15T12:00:00+09:00"),
      ),
      "autumn-foliage",
    );
    assert.equal(
      resolveActiveSeasonTheme({ ...defaults, mode: "force-off" }, new Date("2026-12-25T12:00:00+09:00")),
      "default",
    );
  });

  test("head 인라인 스크립트는 모드·KST 기간·관리자 경로·관리자 미리보기를 첫 페인트 전에 적용한다", () => {
    const defaults = defaultSiteThemeConfig();

    // auto 모드: 기간 내/외 (사계절 4종)
    assert.equal(
      runHeadScript(defaults, { dateIso: "2026-12-25T10:00:00+09:00" }),
      "winter-night",
    );
    assert.equal(
      runHeadScript(defaults, { dateIso: "2026-04-05T10:00:00+09:00" }),
      "spring-blossom",
    );
    assert.equal(
      runHeadScript(defaults, { dateIso: "2026-08-05T10:00:00+09:00" }),
      "summer-ocean",
    );
    assert.equal(
      runHeadScript(defaults, { dateIso: "2026-10-25T10:00:00+09:00" }),
      "autumn-foliage",
    );
    assert.equal(
      runHeadScript(defaults, { dateIso: "2026-07-10T10:00:00+09:00", initialTheme: "winter-night" }),
      undefined,
    );

    // force-active / force-off
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-active" }, { dateIso: "2026-07-10T10:00:00+09:00" }),
      "winter-night",
    );
    assert.equal(
      runHeadScript(
        { ...defaults, mode: "force-active", forcedTheme: "spring-blossom" },
        { dateIso: "2026-07-10T10:00:00+09:00" },
      ),
      "spring-blossom",
    );
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-off" }, { dateIso: "2026-12-25T10:00:00+09:00", initialTheme: "winter-night" }),
      undefined,
    );

    // /admin 및 /staff 경로에서는 절대 적용하지 않음
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-active" }, { pathname: "/admin/operations/settings/theme" }),
      undefined,
    );
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-active" }, { pathname: "/staff" }),
      undefined,
    );

    // 미리보기 파라미터는 관리자 브라우저에서만 동작
    assert.equal(
      runHeadScript(defaults, {
        dateIso: "2026-07-10T10:00:00+09:00",
        search: "?theme-preview=winter-night",
        isAdmin: false,
      }),
      undefined,
    );
    assert.equal(
      runHeadScript(defaults, {
        dateIso: "2026-07-10T10:00:00+09:00",
        search: "?theme-preview=winter-night",
        isAdmin: true,
      }),
      "winter-night",
    );
    assert.equal(
      runHeadScript(defaults, {
        dateIso: "2026-07-10T10:00:00+09:00",
        search: "?theme-preview=spring-blossom",
        isAdmin: true,
      }),
      "spring-blossom",
    );
    assert.equal(
      runHeadScript(defaults, {
        dateIso: "2026-07-10T10:00:00+09:00",
        search: "?theme-preview=summer-ocean",
        isAdmin: true,
      }),
      "summer-ocean",
    );
    assert.equal(
      runHeadScript(defaults, {
        dateIso: "2026-07-10T10:00:00+09:00",
        search: "?theme-preview=autumn-foliage",
        isAdmin: true,
      }),
      "autumn-foliage",
    );
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-active" }, {
        dateIso: "2026-12-25T10:00:00+09:00",
        search: "?theme-preview=default",
        isAdmin: true,
      }),
      undefined,
    );

    // localStorage 접근이 차단되어도 일반 테마 판별은 정상 동작
    assert.equal(
      runHeadScript({ ...defaults, mode: "force-active" }, { throwStorage: true }),
      "winter-night",
    );
  });
});
