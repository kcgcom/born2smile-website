import assert from "node:assert/strict";
import { test } from "node:test";
import { getClinicStatus, getTodayKST } from "../lib/date";
import { getNextPublishDate } from "../lib/publish-schedule";
import { HOURS } from "../lib/constants";
import type { SiteHours } from "../lib/site-config-supabase";

const hours = (): SiteHours => ({ ...HOURS, schedule: HOURS.schedule.map((day) => ({ ...day })), exceptions: [] });

test("KST 새벽에도 실제 발행 요일과 예약 점유를 지킨다", () => {
  const today = getTodayKST(new Date("2026-11-12T01:00:00+09:00"));
  assert.equal(today, "2026-11-12");
  assert.equal(getNextPublishDate({ today, publishDays: [1, 3, 5], posts: [] }), "2026-11-13");
  assert.equal(getNextPublishDate({ today, publishDays: [1, 3, 5], posts: [
    { date: "2026-11-13", published: true }, { date: "2026-11-16", published: false },
  ] }), "2026-11-16");
});

test("KST 연도 경계와 브라우저 시간대에 무관한 날짜 계산", () => {
  const original = process.env.TZ;
  try {
    for (const tz of ["UTC", "Asia/Seoul", "America/Los_Angeles"]) {
      process.env.TZ = tz;
      const today = getTodayKST(new Date("2026-12-31T15:01:00Z"));
      assert.equal(today, "2027-01-01");
      assert.equal(getNextPublishDate({ today, publishDays: [1], posts: [] }), "2027-01-04");
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("설정 누락이나 예약 포화는 임의의 다음 날로 대체하지 않는다", () => {
  assert.equal(getNextPublishDate({ today: "2026-11-12", posts: [] }), "");
  assert.equal(getNextPublishDate({ today: "2026-11-12", publishDays: [], posts: [] }), "");
  const start = Date.parse("2026-11-12T00:00:00Z");
  const posts = Array.from({ length: 90 }, (_, index) => ({ published: true, date: new Date(start + index * 86400000).toISOString().slice(0, 10) }));
  assert.equal(getNextPublishDate({ today: "2026-11-12", publishDays: [1, 3, 5], posts }), "");
});

test("진료시간 변경과 점심시간·마감 경계를 운영 설정으로 계산한다", () => {
  const value = hours();
  value.schedule.find((day) => day.day === "목요일")!.time = "11:00 - 17:00";
  value.lunchTime = "12:00 - 13:00";
  assert.equal(getClinicStatus(value, new Date("2026-11-12T10:00:00+09:00")).message, "오늘 오전 11:00 진료 시작");
  assert.equal(getClinicStatus(value, new Date("2026-11-12T11:00:00+09:00")).status, "open");
  assert.deepEqual(getClinicStatus(value, new Date("2026-11-12T12:00:00+09:00")), { status: "lunch", message: "점심시간 · 오후 1:00 진료 재개" });
  assert.equal(getClinicStatus(value, new Date("2026-11-12T13:00:00+09:00")).status, "open");
  assert.equal(getClinicStatus(value, new Date("2026-11-12T17:00:00+09:00")).status, "closed");
});

test("예외 휴진·변경진료와 다음 진료일을 반영한다", () => {
  const value = hours();
  value.exceptions = [
    { date: "2026-11-12", open: false, time: "휴진" },
    { date: "2026-11-13", open: false, time: "휴진" },
    { date: "2026-11-14", open: true, time: "10:00 - 15:00" },
  ];
  assert.deepEqual(getClinicStatus(value, new Date("2026-11-12T11:00:00+09:00")), { status: "closed", message: "11월 14일 오전 10:00 진료 시작" });
  assert.equal(getClinicStatus(value, new Date("2026-11-14T13:15:00+09:00")).status, "open");
  value.exceptions = [{ date: "2026-11-11", open: true, time: "10:00 - 16:00" }];
  assert.equal(getClinicStatus(value, new Date("2026-11-11T11:00:00+09:00")).status, "open");
});

test("해석할 수 없는 시간은 상담 가능이라고 추측하지 않는다", () => {
  const value = hours();
  value.schedule.find((day) => day.day === "목요일")!.time = "예약 문의";
  assert.deepEqual(getClinicStatus(value, new Date("2026-11-12T11:00:00+09:00")), { status: "closed", message: "진료 시간을 확인해 주세요" });
});
