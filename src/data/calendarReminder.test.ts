import { describe, expect, it } from "vitest";
import { parseCalendarDate } from "./calendar";
import { googleCalendarUrl } from "./calendarReminder";

const d = (iso: string) => parseCalendarDate(iso)!;
const params = (url: string) => new URL(url).searchParams;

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
