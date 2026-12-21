import { describe, expect, it } from "vitest";
import {
  isoDate,
  formatWeekdayDateRange,
  formatWeekdayDayMonth,
  isSameCalendarDate,
  weekdayShort,
} from "./dateFormat";

const d = (year: number, month: number, day: number) => ({ year, month, day });

describe("dateFormat — weekdays", () => {
  it("abbreviates the pt-BR weekday of a calendar date", () => {
    expect(weekdayShort(d(2027, 1, 2))).toBe("sáb");
    expect(weekdayShort(d(2027, 1, 6))).toBe("qua");
    expect(weekdayShort(d(2026, 12, 27))).toBe("dom");
  });

  it("formats weekday + day/month, with a fallback when the date is missing", () => {
    expect(formatWeekdayDayMonth(d(2027, 1, 2))).toBe("sáb 02/01");
    expect(formatWeekdayDayMonth(undefined)).toBe("a definir");
  });

  it("formats a range with weekdays and keeps the 'a definir' fallbacks", () => {
    expect(formatWeekdayDateRange(d(2027, 1, 2), d(2027, 1, 6))).toBe("sáb 02/01/2027 — qua 06/01/2027");
    expect(formatWeekdayDateRange(undefined, undefined)).toBe("datas a definir");
    expect(formatWeekdayDateRange(d(2027, 1, 2), undefined)).toBe("sáb 02/01/2027 — data a definir");
  });

  it("compares calendar dates by value and treats missing dates as different", () => {
    expect(isSameCalendarDate(d(2027, 1, 2), d(2027, 1, 2))).toBe(true);
    expect(isSameCalendarDate(d(2027, 1, 2), d(2027, 1, 3))).toBe(false);
    expect(isSameCalendarDate(undefined, d(2027, 1, 2))).toBe(false);
  });
});

describe("dateFormat — ISO", () => {
  it("formats an ISO date for <time dateTime>", () => {
    expect(isoDate(d(2027, 1, 2))).toBe("2027-01-02");
  });
});
