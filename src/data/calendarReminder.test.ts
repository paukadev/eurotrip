import { describe, expect, it } from "vitest";
import { parseCalendarDate } from "./calendar";
import { calendarPlatform, googleCalendarUrl, icsDataUrl, reminderHref, wallClockToUtc } from "./calendarReminder";

const d = (iso: string) => parseCalendarDate(iso)!;
const params = (url: string) => new URL(url).searchParams;
const NOW = new Date(Date.UTC(2026, 11, 21, 12, 0, 0));

const UA = {
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  ipadAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

describe("wallClockToUtc", () => {
  it("reads Berlin winter time as UTC+1", () => {
    expect(wallClockToUtc(Date.UTC(2027, 0, 3, 10, 0), "Europe/Berlin")).toBe(Date.UTC(2027, 0, 3, 9, 0));
  });

  it("reads Berlin summer time as UTC+2", () => {
    expect(wallClockToUtc(Date.UTC(2027, 6, 3, 10, 0), "Europe/Berlin")).toBe(Date.UTC(2027, 6, 3, 8, 0));
  });
});

describe("icsDataUrl", () => {
  const ics = (url: string) =>
    new TextDecoder().decode(Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0)));

  it("builds a base64 calendar file with the event in UTC (iOS Safari ignores the percent-encoded form)", () => {
    const url = icsDataUrl({ title: "Castelo", date: d("2027-01-03"), time: "10:00", location: "Praga" }, NOW)!;
    expect(url).toMatch(/^data:text\/calendar;charset=utf-8;base64,[A-Za-z0-9+/]+=*$/);
    const text = ics(url);
    expect(text).toContain("BEGIN:VCALENDAR\r\n");
    expect(text).toContain("BEGIN:VEVENT\r\n");
    expect(text).toContain("DTSTART:20270103T090000Z\r\n");
    expect(text).toContain("DTEND:20270103T100000Z\r\n");
    expect(text).toContain("DTSTAMP:20261221T120000Z\r\n");
    expect(text).toContain("SUMMARY:Castelo\r\n");
    expect(text).toContain("LOCATION:Praga\r\n");
    expect(text).toMatch(/UID:[^\r]+@eurotrip\r\n/);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("uses date-only values for an all-day event", () => {
    const text = ics(icsDataUrl({ title: "Museu", date: d("2027-01-31") }, NOW)!);
    expect(text).toContain("DTSTART;VALUE=DATE:20270131\r\n");
    expect(text).toContain("DTEND;VALUE=DATE:20270201\r\n");
  });

  it("escapes iCalendar special characters in text", () => {
    const text = ics(icsDataUrl({ title: "Ópera; jantar, vinho", date: d("2027-01-02"), time: "19:30" }, NOW)!);
    expect(text).toContain("SUMMARY:Ópera\\; jantar\\, vinho\r\n");
  });

  it("returns undefined when the activity cannot be placed", () => {
    expect(icsDataUrl({ title: "Trem", date: d("2027-01-02"), time: "06:23 → 10:21" })).toBeUndefined();
  });
});

describe("calendarPlatform", () => {
  it("recognises iPhone and an iPad posing as a Mac", () => {
    expect(calendarPlatform(UA.iphone)).toBe("ios");
    expect(calendarPlatform(UA.ipadAsMac, 5)).toBe("ios");
  });

  it("treats Android, a real Mac and Windows as web", () => {
    expect(calendarPlatform(UA.android)).toBe("web");
    expect(calendarPlatform(UA.ipadAsMac, 0)).toBe("web");
    expect(calendarPlatform(UA.windows)).toBe("web");
  });
});

describe("reminderHref", () => {
  const input = { title: "Castelo", date: d("2027-01-03"), time: "10:00" };

  it("gives iOS the calendar file and everyone else the Google Calendar link", () => {
    expect(reminderHref(input, "ios")?.startsWith("data:text/calendar")).toBe(true);
    expect(reminderHref(input, "web")).toBe(googleCalendarUrl(input));
  });
});

describe("googleCalendarUrl", () => {
  it("opens a one-hour event at the itinerary time in Central European time", () => {
    const url = googleCalendarUrl({ title: "Castelo", date: d("2027-01-03"), time: "10:00" })!;
    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    const p = params(url);
    expect(p.get("action")).toBe("TEMPLATE");
    expect(p.get("text")).toBe("Castelo");
    expect(p.get("dates")).toBe("20270103T100000/20270103T110000");
    expect(p.get("ctz")).toBe("Europe/Berlin");
  });

  it("rolls the end over midnight into the next month/year", () => {
    const p = params(googleCalendarUrl({ title: "Réveillon", date: d("2026-12-31"), time: "23:30" })!);
    expect(p.get("dates")).toBe("20261231T233000/20270101T003000");
  });

  it("accepts a single-digit hour", () => {
    const p = params(googleCalendarUrl({ title: "Café", date: d("2027-01-02"), time: "9:05" })!);
    expect(p.get("dates")).toBe("20270102T090500/20270102T100500");
  });

  it("creates an all-day event when there is no time", () => {
    const p = params(googleCalendarUrl({ title: "Museu", date: d("2027-01-31") })!);
    expect(p.get("dates")).toBe("20270131/20270201");
  });

  it("returns undefined without a date", () => {
    expect(googleCalendarUrl({ title: "Algo", time: "10:00" })).toBeUndefined();
  });

  it("returns undefined for a free-form time it cannot place", () => {
    expect(
      googleCalendarUrl({ title: "Trem", date: d("2027-01-02"), time: "02/01 06:23 → 10:21 · RJ 251" }),
    ).toBeUndefined();
    expect(googleCalendarUrl({ title: "Trem", date: d("2027-01-02"), time: "25:00" })).toBeUndefined();
  });

  it("encodes the title and carries the city as location", () => {
    const p = params(googleCalendarUrl({ title: "Ópera & jantar", date: d("2027-01-02"), time: "19:30", location: "Viena" })!);
    expect(p.get("text")).toBe("Ópera & jantar");
    expect(p.get("location")).toBe("Viena");
  });
});
