import { describe, expect, it } from "vitest";
import { parseCalendarDate } from "./calendar";
import {
  androidCalendarIntent,
  calendarPlatform,
  googleCalendarUrl,
  icsDataUrl,
  reminderHref,
  wallClockToUtc,
} from "./calendarReminder";

const d = (iso: string) => parseCalendarDate(iso)!;
const params = (url: string) => new URL(url).searchParams;
const NOW = new Date(Date.UTC(2026, 11, 21, 12, 0, 0));

const UA = {
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  ipadAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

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

describe("wallClockToUtc", () => {
  it("reads Berlin winter time as UTC+1", () => {
    expect(wallClockToUtc(Date.UTC(2027, 0, 3, 10, 0), "Europe/Berlin")).toBe(Date.UTC(2027, 0, 3, 9, 0));
  });

  it("reads Berlin summer time as UTC+2", () => {
    expect(wallClockToUtc(Date.UTC(2027, 6, 3, 10, 0), "Europe/Berlin")).toBe(Date.UTC(2027, 6, 3, 8, 0));
  });
});

describe("androidCalendarIntent", () => {
  it("asks Android to insert a pre-filled event, with the Google web form as fallback", () => {
    const url = androidCalendarIntent({ title: "Ópera & jantar", date: d("2027-01-02"), time: "19:30", location: "Viena" })!;
    expect(url.startsWith("intent:#Intent;")).toBe(true);
    expect(url.endsWith(";end")).toBe(true);
    expect(url).toContain("action=android.intent.action.INSERT");
    expect(url).toContain("type=vnd.android.cursor.item/event");
    expect(url).toContain(`S.title=${encodeURIComponent("Ópera & jantar")}`);
    expect(url).toContain("S.eventLocation=Viena");
    expect(url).toContain(`l.beginTime=${Date.UTC(2027, 0, 2, 18, 30)}`);
    expect(url).toContain(`l.endTime=${Date.UTC(2027, 0, 2, 19, 30)}`);
    expect(url).not.toContain("allDay");

    const fallback = /S\.browser_fallback_url=([^;]+)/.exec(url)![1];
    expect(new URL(decodeURIComponent(fallback)).hostname).toBe("calendar.google.com");
  });

  it("marks an untimed activity as all-day", () => {
    const url = androidCalendarIntent({ title: "Museu", date: d("2027-01-31") })!;
    expect(url).toContain("B.allDay=true");
    expect(url).toContain(`l.beginTime=${Date.UTC(2027, 0, 31)}`);
  });

  it("returns undefined when the activity cannot be placed", () => {
    expect(androidCalendarIntent({ title: "Algo" })).toBeUndefined();
  });
});

describe("icsDataUrl", () => {
  const ics = (url: string) => decodeURIComponent(url.slice(url.indexOf(",") + 1));

  it("builds a calendar file with the event in UTC", () => {
    const url = icsDataUrl({ title: "Castelo", date: d("2027-01-03"), time: "10:00", location: "Praga" }, NOW)!;
    expect(url.startsWith("data:text/calendar;charset=utf-8,")).toBe(true);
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
});

describe("calendarPlatform", () => {
  it("recognises Android, iPhone and iPad posing as a Mac", () => {
    expect(calendarPlatform(UA.android)).toBe("android");
    expect(calendarPlatform(UA.iphone)).toBe("ios");
    expect(calendarPlatform(UA.ipadAsMac, 5)).toBe("ios");
  });

  it("treats a real Mac and Windows as desktop", () => {
    expect(calendarPlatform(UA.ipadAsMac, 0)).toBe("desktop");
    expect(calendarPlatform(UA.windows)).toBe("desktop");
  });
});

describe("reminderHref", () => {
  const input = { title: "Castelo", date: d("2027-01-03"), time: "10:00" };

  it("picks the link that suits each platform", () => {
    expect(reminderHref(input, "desktop")).toBe(googleCalendarUrl(input));
    expect(reminderHref(input, "android")).toBe(androidCalendarIntent(input));
    expect(reminderHref(input, "ios")?.startsWith("data:text/calendar")).toBe(true);
  });
});
