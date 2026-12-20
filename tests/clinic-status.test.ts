import assert from "node:assert/strict";
import { test } from "node:test";
import { HOURS } from "../lib/constants";
import {
  FOOTER_EXCEPTION_HORIZON_DAYS,
  getVisibleScheduleExceptions,
  isRedundantPublicHolidayClosure,
  resolveClinicStatus,
} from "../lib/clinic-status";
import { getClinicStatus } from "../lib/date";
import { normalizeHolidayDisplayName } from "../lib/korean-holidays";
import {
  mergeHolidaySnapshots,
  parseKasiHolidayResponse,
  parseKoreanHolidayIcs,
} from "../lib/korean-holidays-sync";
import type { PublicSiteHours } from "../lib/site-config-supabase";

function baseHours(overrides?: Partial<PublicSiteHours>): PublicSiteHours {
  return {
    schedule: HOURS.schedule.map((item) => ({ ...item })),
    exceptions: [],
    lunchTime: HOURS.lunchTime,
    closedDays: HOURS.closedDays,
    notice: HOURS.notice,
    ...overrides,
  };
}

function kstDate(isoWithoutOffset: string): Date {
  return new Date(`${isoWithoutOffset}+09:00`);
}

test("평일 진료 중·점심시간·준비 중·진료 종료를 KST 기준으로 판정한다", () => {
  const hours = baseHours();

  const beforeOpen = resolveClinicStatus(hours, kstDate("2026-12-07T08:30:00")); // 월요일 08:30
  assert.equal(beforeOpen.status, "closed");
  assert.equal(beforeOpen.reason, "before_open");
  assert.equal(beforeOpen.badgeLabel, "진료 종료");
  assert.equal(beforeOpen.todayWeekdayKo, "월요일");
  assert.equal(beforeOpen.summary, "오늘 오전 9:30 진료 시작");
  assert.equal(beforeOpen.isPhoneLikelyAvailable, false);

  const preparing = resolveClinicStatus(hours, kstDate("2026-12-07T09:05:00")); // 월요일 09:05 (개원 30분 전 준비 중)
  assert.equal(preparing.status, "closed");
  assert.equal(preparing.reason, "preparing");
  assert.equal(preparing.badgeLabel, "준비 중");
  assert.equal(preparing.summary, "오늘 오전 9:30 진료 시작");
  assert.equal(preparing.isPhoneLikelyAvailable, false);

  const openMorning = resolveClinicStatus(hours, kstDate("2026-12-07T10:30:00"));
  assert.equal(openMorning.status, "open");
  assert.equal(openMorning.badgeLabel, "진료 중");
  assert.equal(openMorning.isPhoneLikelyAvailable, true);
  assert.match(openMorning.summary, /오후 6:30 마감/);

  const lunch = resolveClinicStatus(hours, kstDate("2026-12-07T13:15:00"));
  assert.equal(lunch.status, "lunch");
  assert.equal(lunch.reason, "lunch");
  assert.equal(lunch.badgeLabel, "점심시간");
  assert.equal(lunch.summary, "오후 2:00 진료 재개");
  assert.equal(lunch.isPhoneLikelyAvailable, false);

  const afterClose = resolveClinicStatus(hours, kstDate("2026-12-07T19:00:00"));
  assert.equal(afterClose.status, "closed");
  assert.equal(afterClose.reason, "after_close");
  assert.equal(afterClose.badgeLabel, "진료 종료");
  assert.equal(afterClose.summary, "내일 오전 9:30 진료 시작");

  // 이번 주 요일별 진료·휴진(수·일 휴진, 화 야간, 월 오늘) 확인
  assert.equal(openMorning.weekSchedule.length, 7);
  assert.deepEqual(
    openMorning.weekSchedule.map((day) => `${day.dayShortKo}:${day.shortStatus}${day.isToday ? "*" : ""}`),
    ["월:진료*", "화:야간", "수:휴진", "목:진료", "금:진료", "토:진료", "일:휴진"],
  );
});

test("화요일 야간진료와 마감 30분 전 임박 상태를 구분한다", () => {
  const hours = baseHours();

  // 화요일 낮: 진료 중 + 야간진료 예고
  const tueDay = resolveClinicStatus(hours, kstDate("2026-12-08T10:30:00"));
  assert.equal(tueDay.status, "open");
  assert.equal(tueDay.reason, "regular_open");
  assert.equal(tueDay.badgeLabel, "진료 중");
  assert.equal(tueDay.summary, "오늘 야간진료 · 오후 8:30 마감");

  // 화요일 야간: 18:30 이후 야간진료 중
  const tueNight = resolveClinicStatus(hours, kstDate("2026-12-08T19:00:00"));
  assert.equal(tueNight.status, "open");
  assert.equal(tueNight.reason, "night_open");
  assert.equal(tueNight.badgeLabel, "야간진료 중");
  assert.equal(tueNight.summary, "오늘 오후 8:30 마감");

  // 화요일 마감 20분 전: 곧 마감
  const tueClosingSoon = resolveClinicStatus(hours, kstDate("2026-12-08T20:10:00"));
  assert.equal(tueClosingSoon.status, "closing_soon");
  assert.equal(tueClosingSoon.reason, "closing_soon");
  assert.equal(tueClosingSoon.badgeLabel, "곧 마감");
  assert.equal(tueClosingSoon.isPhoneLikelyAvailable, true);

  // 평일 점심시간 20분 전(12:40)은 진료 마감이 아니므로 일반 진료 중 유지
  const beforeLunch = resolveClinicStatus(hours, kstDate("2026-12-07T12:40:00"));
  assert.equal(beforeLunch.status, "open");
  assert.equal(beforeLunch.reason, "regular_open");

  // 평일 마감 25분 전(18:05) 및 토요일 마감 15분 전(13:15)
  const monClosingSoon = resolveClinicStatus(hours, kstDate("2026-12-07T18:05:00"));
  assert.equal(monClosingSoon.status, "closing_soon");
  assert.equal(monClosingSoon.badgeLabel, "곧 마감");

  const satClosingSoon = resolveClinicStatus(hours, kstDate("2026-12-12T13:15:00"));
  assert.equal(satClosingSoon.status, "closing_soon");
  assert.equal(satClosingSoon.badgeLabel, "곧 마감");
});

test("수요일 정기 휴진과 토요일 점심 없는 연속 진료를 판정한다", () => {
  const hours = baseHours();

  const wednesday = resolveClinicStatus(hours, kstDate("2026-12-09T11:00:00")); // 수요일
  assert.equal(wednesday.status, "closed");
  assert.equal(wednesday.reason, "regular_closed");
  assert.equal(wednesday.badgeLabel, "정기 휴진");
  assert.equal(wednesday.summary, "수요일 · 내일 오전 9:30 진료 시작");
  assert.equal(wednesday.todayIsOpen, false);
  assert.equal(wednesday.todayHasLunch, false);

  const saturdayNoLunch = resolveClinicStatus(hours, kstDate("2026-12-12T12:50:00")); // 토요일 12:50
  assert.equal(saturdayNoLunch.status, "open");
  assert.equal(saturdayNoLunch.isPhoneLikelyAvailable, true);
  assert.equal(saturdayNoLunch.todayIsOpen, true);
  assert.equal(saturdayNoLunch.todayHasLunch, false);
});

test("임시 휴진 예외와 향후 7일 이내 변경 일정 예고를 반영한다", () => {
  const hours = baseHours({
    exceptions: [
      { date: "2026-12-10", open: false, time: "휴진", note: "원내 세미나" },
    ],
  });

  const dayBefore = resolveClinicStatus(hours, kstDate("2026-12-09T10:00:00"));
  assert.equal(dayBefore.upcomingException?.date, "2026-12-10");
  assert.match(dayBefore.upcomingException?.label ?? "", /12월 10일\(목\) 휴진 \(원내 세미나\)/);

  const onExceptionDay = resolveClinicStatus(hours, kstDate("2026-12-10T11:00:00"));
  assert.equal(onExceptionDay.status, "closed");
  assert.equal(onExceptionDay.reason, "exception_closed");
  assert.equal(onExceptionDay.badgeLabel, "임시 휴진");
  assert.match(onExceptionDay.summary, /원내 세미나/);
});

test("needsVisitConfirmation 폴백 시 전화 확인 상태를 반환한다", () => {
  const hours = baseHours({ needsVisitConfirmation: true });
  const result = resolveClinicStatus(hours, kstDate("2026-12-07T10:30:00"));
  assert.equal(result.status, "unknown");
  assert.equal(result.reason, "unverified");
  assert.equal(result.badgeLabel, "전화 확인");
  assert.equal(result.isPhoneLikelyAvailable, false);
});

test("단일 원천 공휴일 맵으로 공휴일 자동 휴진을 판정하고 exceptions 정상진료가 우선한다", () => {
  const hours = baseHours();
  const dynamicHolidays = {
    "2026-03-02": "삼일절 대체공휴일",
    "2026-05-01": "노동절",
    "2026-07-17": "제헌절",
    "2026-10-02": "임시공휴일",
    "2026-12-25": "성탄절",
  };

  // 2026-12-25 (금요일, 성탄절)
  const christmas = resolveClinicStatus(hours, kstDate("2026-12-25T11:00:00"), { dynamicHolidays });
  assert.equal(christmas.status, "closed");
  assert.equal(christmas.reason, "holiday");
  assert.equal(christmas.badgeLabel, "공휴일 휴진");
  assert.equal(christmas.holidayName, "성탄절");
  assert.equal(christmas.summary, "성탄절 · 내일 오전 9:30 진료 시작");
  assert.equal(christmas.todayIsOpen, false);
  assert.equal(christmas.todayHasLunch, false);

  // 2026-05-01 (금요일, 노동절)
  const laborDay = resolveClinicStatus(hours, kstDate("2026-05-01T11:00:00"), { dynamicHolidays });
  assert.equal(laborDay.status, "closed");
  assert.equal(laborDay.reason, "holiday");
  assert.equal(laborDay.holidayName, "노동절");
  assert.match(laborDay.summary, /노동절/);

  // 2026-03-02 (월요일, 삼일절 대체공휴일)
  const subHoliday = resolveClinicStatus(hours, kstDate("2026-03-02T11:00:00"), { dynamicHolidays });
  assert.equal(subHoliday.status, "closed");
  assert.equal(subHoliday.reason, "holiday");
  assert.equal(subHoliday.holidayName, "삼일절 대체공휴일");

  // 임시공휴일(2026-10-02) 자동 휴진 반영
  const tempHoliday = resolveClinicStatus(hours, kstDate("2026-10-02T11:00:00"), { dynamicHolidays });
  assert.equal(tempHoliday.status, "closed");
  assert.equal(tempHoliday.reason, "holiday");
  assert.equal(tempHoliday.holidayName, "임시공휴일");

  // 공휴일 전날(12/24)에는 다가오는 일정으로 성탄절 예고
  const eve = resolveClinicStatus(hours, kstDate("2026-12-24T10:00:00"), { dynamicHolidays });
  assert.equal(eve.upcomingException?.date, "2026-12-25");
  assert.match(eve.upcomingException?.label ?? "", /성탄절 휴진/);

  // 공휴일에 단축진료 예외를 등록하면 exceptions가 우선
  const openOnHolidayHours = baseHours({
    exceptions: [{ date: "2026-12-25", open: true, time: "09:30 - 13:30", note: "성탄절 오전 진료" }],
  });
  const openOnHoliday = resolveClinicStatus(openOnHolidayHours, kstDate("2026-12-25T11:00:00"), { dynamicHolidays });
  assert.equal(openOnHoliday.status, "open");
  assert.equal(openOnHoliday.isPhoneLikelyAvailable, true);
});

test("정기 공휴일 휴진이 exceptions에 중복 등록되어도 공휴일 휴진으로 판정하고 푸터는 최근 30일 예외만 노출한다", () => {
  const dynamicHolidays = {
    "2026-12-25": "성탄절",
    "2027-01-01": "신정",
    "2027-02-06": "설날",
    "2027-02-09": "설날 대체공휴일",
    "2027-03-01": "삼일절",
    "2027-05-03": "노동절 대체공휴일",
    "2027-05-05": "어린이날",
  };
  const duplicateHolidayHours = baseHours({
    exceptions: [
      { date: "2026-12-10", open: false, time: "휴진", note: "지난 임시 휴진" },
      { date: "2026-12-25", open: false, time: "휴진", note: "성탄절" },
      { date: "2027-01-01", open: false, time: "휴진", note: "신정" },
      { date: "2027-01-15", open: false, time: "휴진", note: "원내 세미나" },
      { date: "2027-01-25", open: false, time: "휴진", note: "31일 이후 임시 휴진" },
      { date: "2027-02-06", open: false, time: "휴진", note: "설날" },
      { date: "2027-02-09", open: false, time: "휴진", note: "대체휴일" },
      { date: "2027-03-01", open: false, time: "휴진", note: "삼일절" },
      { date: "2027-05-03", open: false, time: "휴진", note: "노동절 대체공휴일" },
      { date: "2027-05-05", open: true, time: "09:30 - 13:30", note: "어린이날 오전 진료" },
    ],
  });

  // 성탄절 당일에는 임시 휴진이 아니라 공휴일 휴진으로 판정
  const onChristmas = resolveClinicStatus(duplicateHolidayHours, kstDate("2026-12-25T11:00:00"), { dynamicHolidays });
  assert.equal(onChristmas.status, "closed");
  assert.equal(onChristmas.reason, "holiday");
  assert.equal(onChristmas.badgeLabel, "공휴일 휴진");
  assert.equal(onChristmas.todayTimeLabel, "성탄절 휴진");

  // 성탄절 전날 다가오는 일정도 공휴일 휴진 형식으로 예고
  const beforeChristmas = resolveClinicStatus(duplicateHolidayHours, kstDate("2026-12-24T10:00:00"), { dynamicHolidays });
  assert.equal(beforeChristmas.upcomingException?.date, "2026-12-25");
  assert.equal(beforeChristmas.upcomingException?.label, "12월 25일(금) 성탄절 휴진");

  // 상세 페이지(/contact)용 목록: 과거 날짜와 정기 공휴일 휴진만 제외하고 미래 실제 예외 전체 유지
  const visibleAll = getVisibleScheduleExceptions(duplicateHolidayHours, {
    todayYmd: "2026-12-20",
    dynamicHolidays,
  });
  assert.deepEqual(
    visibleAll.map((item) => item.date),
    ["2027-01-15", "2027-01-25", "2027-05-05"],
  );

  // 푸터용 목록: 오늘 기준 30일 이내(2026-12-20 ~ 2027-01-19) 실제 예외만 노출
  const visibleFooter = getVisibleScheduleExceptions(duplicateHolidayHours, {
    todayYmd: "2026-12-20",
    dynamicHolidays,
    maxDaysAhead: FOOTER_EXCEPTION_HORIZON_DAYS,
  });
  assert.deepEqual(
    visibleFooter.map((item) => item.date),
    ["2027-01-15"],
  );

  // 공휴일 휴진 정책이 꺼져 있으면 공휴일 날짜 예외도 유지
  const openHolidayPolicy = baseHours({
    closedDays: "수요일, 일요일 휴진",
    exceptions: [{ date: "2026-12-25", open: false, time: "휴진", note: "성탄절 휴진" }],
  });
  assert.equal(
    isRedundantPublicHolidayClosure(openHolidayPolicy, { date: "2026-12-25", open: false }, dynamicHolidays),
    false,
  );
  assert.equal(
    getVisibleScheduleExceptions(openHolidayPolicy, { todayYmd: "2026-12-20", dynamicHolidays }).length,
    1,
  );
});

test("긴급 공지 statusOverride가 자동 진료 상태를 덮어쓰고 만료 시 복귀한다", () => {
  const hours = baseHours();
  const mondayOpen = kstDate("2026-12-07T10:30:00");

  const forcedClosed = resolveClinicStatus(hours, mondayOpen, {
    emergencyNotice: {
      message: "원내 사정으로 오늘 조기 마감합니다.",
      expiresAt: "2026-12-07T23:59:00+09:00",
      statusOverride: "closed",
    },
  });
  assert.equal(forcedClosed.status, "closed");
  assert.equal(forcedClosed.reason, "emergency_closed");
  assert.equal(forcedClosed.badgeLabel, "임시 휴진");
  assert.equal(forcedClosed.isPhoneLikelyAvailable, false);

  const forcedHidden = resolveClinicStatus(hours, mondayOpen, {
    emergencyNotice: {
      message: "점심시간이 임시 변경되었습니다.",
      expiresAt: "2026-12-07T15:00:00+09:00",
      statusOverride: "hide",
    },
  });
  assert.equal(forcedHidden.reason, "emergency_hidden");
  assert.equal(forcedHidden.hideBadge, true);

  const expiredNotice = resolveClinicStatus(hours, mondayOpen, {
    emergencyNotice: {
      message: "이미 만료된 공지",
      expiresAt: "2026-12-07T09:00:00+09:00",
      statusOverride: "closed",
    },
  });
  assert.equal(expiredNotice.status, "open");
});

test("KST 새벽(UTC 전날) 경계에서도 KST 기준 날짜와 요일로 판정한다", () => {
  const hours = baseHours();
  // 2026-12-09 01:30 KST === 2026-12-08 16:30 UTC (화요일이 아닌 수요일 정기 휴진이어야 함)
  const kstEarlyWednesday = resolveClinicStatus(hours, new Date("2026-12-08T16:30:00Z"));
  assert.equal(kstEarlyWednesday.todayYmd, "2026-12-09");
  assert.equal(kstEarlyWednesday.todayWeekdayKo, "수요일");
  assert.equal(kstEarlyWednesday.reason, "regular_closed");
});

test("천문연구원 API 응답과 Google 공휴일 ICS에서 공휴일·임시공휴일을 정규화해 파싱하고 스냅샷 병합 시 기존 연도를 보존한다", () => {
  const kasi = parseKasiHolidayResponse({
    response: {
      body: {
        items: {
          item: [
            { locdate: 20261001, dateName: "국군의 날 임시공휴일", isHoliday: "Y" },
            { locdate: 20270503, dateName: "대체공휴일(노동절)", isHoliday: "Y" },
            { locdate: 20260717, dateName: "제헌절", isHoliday: "N" },
          ],
        },
      },
    },
  });
  assert.deepEqual(kasi, {
    "2026-10-01": "국군의 날 임시공휴일",
    "2027-05-03": "노동절 대체공휴일",
  });

  // 단일 객체 응답도 친숙한 명칭으로 정규화
  const kasiSingle = parseKasiHolidayResponse({
    response: { body: { items: { item: { locdate: 20261225, dateName: "기독탄신일", isHoliday: "Y" } } } },
  });
  assert.deepEqual(kasiSingle, { "2026-12-25": "성탄절" });
  assert.equal(normalizeHolidayDisplayName("1월1일"), "신정");
  assert.equal(normalizeHolidayDisplayName("쉬는 날 노동절"), "노동절 대체공휴일");

  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20261002",
    "DTEND;VALUE=DATE:20261003",
    "SUMMARY:임시공휴일",
    "DESCRIPTION:공휴일",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20260717",
    "DTEND;VALUE=DATE:20260718",
    "SUMMARY:제헌절",
    "DESCRIPTION:기념일",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  assert.deepEqual(parseKoreanHolidayIcs(ics, [2026]), { "2026-10-02": "임시공휴일" });

  // 스냅샷 병합: 과거 연도는 정리, 새 응답에 포함된 연도는 갱신, 미포함 미래 연도는 보존
  assert.deepEqual(
    mergeHolidaySnapshots(
      {
        "2025-12-25": "성탄절",
        "2026-12-25": "성탄절",
        "2028-01-26": "설날",
      },
      {
        "2026-12-25": "성탄절",
        "2027-05-03": "노동절 대체공휴일",
      },
      2026,
    ),
    {
      "2026-12-25": "성탄절",
      "2027-05-03": "노동절 대체공휴일",
      "2028-01-26": "설날",
    },
  );
});

test("기존 getClinicStatus 헬퍼는 하위 호환 형식을 유지한다", () => {
  const hours = baseHours();
  const lunch = getClinicStatus(hours, kstDate("2026-12-07T13:30:00"));
  assert.equal(lunch.status, "lunch");
  assert.equal(lunch.message, "점심시간 · 오후 2:00 진료 재개");
});
