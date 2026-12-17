import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildDesiredSpecialHours,
  parseTimeRangeToGoogleTimes,
  reconcileSpecialHourPeriods,
} from "../lib/business-profile-special-hours";

test("단축·예외 진료 시간 문자열을 Google TimeOfDay 형식으로 파싱한다", () => {
  assert.deepEqual(parseTimeRangeToGoogleTimes("09:30 - 13:00"), {
    openTime: { hours: 9, minutes: 30 },
    closeTime: { hours: 13, minutes: 0 },
    openLabel: "09:30",
    closeLabel: "13:00",
  });
  assert.deepEqual(parseTimeRangeToGoogleTimes("10:00~14:30"), {
    openTime: { hours: 10, minutes: 0 },
    closeTime: { hours: 14, minutes: 30 },
    openLabel: "10:00",
    closeLabel: "14:30",
  });
  assert.equal(parseTimeRangeToGoogleTimes("14:00 - 10:00"), null);
  assert.equal(parseTimeRangeToGoogleTimes("휴진"), null);
});

test("공휴일은 기본 휴진으로 잡고 같은 날 병원 예외 일정이 있으면 우선 반영한다", () => {
  const desired = buildDesiredSpecialHours({
    today: "2026-12-18",
    horizonDays: 30,
    holidays: {
      "2026-12-10": "과거 공휴일",
      "2026-12-25": "성탄절",
      "2027-01-01": "신정",
      "2027-03-01": "범위 밖 공휴일",
    },
    exceptions: [
      { date: "2026-12-25", open: true, time: "10:00 - 14:00", note: "성탄절 단축진료" },
      { date: "2026-12-31", open: false, time: "휴진", note: "연말 휴진" },
    ],
  });

  assert.deepEqual(desired, [
    {
      date: "2026-12-25",
      closed: false,
      openTime: "10:00",
      closeTime: "14:00",
      label: "성탄절 단축진료",
      source: "exception",
    },
    {
      date: "2026-12-31",
      closed: true,
      label: "연말 휴진",
      source: "exception",
    },
    {
      date: "2027-01-01",
      closed: true,
      label: "신정",
      source: "holiday",
    },
  ]);
});

test("과거·범위 밖 기존 구글 일정은 보존하고 범위 내 추가·변경·삭제만 diff로 계산한다", () => {
  const desiredItems = buildDesiredSpecialHours({
    today: "2026-12-18",
    horizonDays: 30,
    holidays: {
      "2026-12-25": "성탄절",
      "2027-01-01": "신정",
    },
    exceptions: [
      { date: "2026-12-31", open: true, time: "09:30 - 13:00", note: "연말 단축" },
    ],
  });

  const result = reconcileSpecialHourPeriods({
    today: "2026-12-18",
    horizonEnd: "2027-01-17",
    existingPeriods: [
      // 과거 일정: 보존되어야 함
      { startDate: { year: 2026, month: 6, day: 6 }, endDate: { year: 2026, month: 6, day: 6 }, closed: true },
      // 범위 내 일치: diff에 포함되지 않아야 함
      { startDate: { year: 2026, month: 12, day: 25 }, endDate: { year: 2026, month: 12, day: 25 }, closed: true },
      // 범위 내 변경: 휴진 -> 단축진료
      { startDate: { year: 2026, month: 12, day: 31 }, endDate: { year: 2026, month: 12, day: 31 }, closed: true },
      // 범위 내 구글 단독 등록: 삭제 대상
      { startDate: { year: 2027, month: 1, day: 5 }, endDate: { year: 2027, month: 1, day: 5 }, closed: true },
      // 범위 밖 미래 일정: 보존되어야 함
      { startDate: { year: 2027, month: 9, day: 15 }, endDate: { year: 2027, month: 9, day: 15 }, closed: true },
    ],
    desiredItems,
  });

  assert.equal(result.hasChanges, true);
  assert.equal(result.googleCountInWindow, 3);
  assert.deepEqual(
    result.diffs.map((d) => ({ date: d.date, action: d.action })),
    [
      { date: "2026-12-31", action: "update" },
      { date: "2027-01-01", action: "add" },
      { date: "2027-01-05", action: "remove" },
    ],
  );
  // 2개 보존(과거 + 범위밖) + 3개 목표 = 5개
  assert.equal(result.nextPeriods.length, 5);
});
