import type { CalendarDate } from "./calendar";
import { calendarDateToUTCMillis } from "./calendar";

/** Every stop on the route (Berlim, Praga, Viena, Budapeste, Cracóvia) runs on CET. */
const TRIP_TIME_ZONE = "Europe/Berlin";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

export type CalendarPlatform = "android" | "ios" | "desktop";

export interface ReminderInput {
  title: string;
  date?: CalendarDate;
  time?: string;
  location?: string;
}

/**
 * An itinerary activity placed on the calendar. `start`/`end` are wall-clock
 * times in the trip's time zone, stored as if they were UTC millis; an all-day
 * event spans its whole day (end exclusive).
 */
interface ReminderEvent {
  title: string;
  location?: string;
  allDay: boolean;
  start: number;
  end: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

function parseTime(time: string): { hours: number; minutes: number } | undefined {
  const match = TIME_PATTERN.exec(time.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : undefined;
}

/** Returns undefined when the activity cannot be placed (no date, or a free-form time like "06:23 → 10:21"). */
function toEvent({ title, date, time, location }: ReminderInput): ReminderEvent | undefined {
  if (!date) return undefined;
  const dayStart = calendarDateToUTCMillis(date);
  if (!time) return { title, location, allDay: true, start: dayStart, end: dayStart + DAY_MS };

  const parsed = parseTime(time);
  if (!parsed) return undefined;
  const start = dayStart + (parsed.hours * 60 + parsed.minutes) * 60 * 1000;
  return { title, location, allDay: false, start, end: start + HOUR_MS };
}

/** UTC components of `millis`, as `YYYYMMDD` or `YYYYMMDDTHHMMSS`. */
function stamp(millis: number, withTime: boolean): string {
  const t = new Date(millis);
  const day = `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
  return withTime ? `${day}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}${pad(t.getUTCSeconds())}` : day;
}

/** How far `timeZone`'s wall clock is ahead of UTC at the instant `utcMs`. */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** The real instant at which `timeZone`'s clock shows the wall time `wallMs` (stored as UTC millis). */
export function wallClockToUtc(wallMs: number, timeZone: string): number {
  const guess = wallMs - zoneOffsetMs(wallMs, timeZone);
  return wallMs - zoneOffsetMs(guess, timeZone);
}

/** Desktop: Google Calendar's web "new event" form, pre-filled. */
export function googleCalendarUrl(input: ReminderInput): string | undefined {
  const event = toEvent(input);
  if (!event) return undefined;

  const dates = `${stamp(event.start, !event.allDay)}/${stamp(event.end, !event.allDay)}`;
  const params = new URLSearchParams({ action: "TEMPLATE", text: event.title, dates, ctz: TRIP_TIME_ZONE });
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Android: Chrome intent asking the default calendar app for its "new event"
 * screen, pre-filled. Falls back to the Google web form when no app answers.
 */
export function androidCalendarIntent(input: ReminderInput): string | undefined {
  const event = toEvent(input);
  if (!event) return undefined;

  // CalendarContract reads all-day events as UTC midnight; timed ones as real instants.
  const begin = event.allDay ? event.start : wallClockToUtc(event.start, TRIP_TIME_ZONE);
  const end = event.allDay ? event.end : wallClockToUtc(event.end, TRIP_TIME_ZONE);
  const fields = [
    "action=android.intent.action.INSERT",
    "type=vnd.android.cursor.item/event",
    `S.title=${encodeURIComponent(event.title)}`,
    event.location && `S.eventLocation=${encodeURIComponent(event.location)}`,
    `l.beginTime=${begin}`,
    `l.endTime=${end}`,
    event.allDay && "B.allDay=true",
    `S.browser_fallback_url=${encodeURIComponent(googleCalendarUrl(input)!)}`,
  ].filter(Boolean);
  return `intent:#Intent;${fields.join(";")};end`;
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** iPhone/iPad: an .ics file that iOS offers to add to the Calendar app. */
export function icsDataUrl(input: ReminderInput, now: Date = new Date()): string | undefined {
  const event = toEvent(input);
  if (!event) return undefined;

  const when = event.allDay
    ? [`DTSTART;VALUE=DATE:${stamp(event.start, false)}`, `DTEND;VALUE=DATE:${stamp(event.end, false)}`]
    : [
        `DTSTART:${stamp(wallClockToUtc(event.start, TRIP_TIME_ZONE), true)}Z`,
        `DTEND:${stamp(wallClockToUtc(event.end, TRIP_TIME_ZONE), true)}Z`,
      ];
  const slug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//eurotrip//roteiro//PT",
    "BEGIN:VEVENT",
    `UID:${stamp(event.start, true)}-${slug || "item"}@eurotrip`,
    `DTSTAMP:${stamp(now.getTime(), true)}Z`,
    ...when,
    `SUMMARY:${escapeIcsText(event.title)}`,
    ...(event.location ? [`LOCATION:${escapeIcsText(event.location)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(`${lines.join("\r\n")}\r\n`)}`;
}

/** iPadOS reports a Mac user agent; touch support gives it away. */
export function calendarPlatform(userAgent: string, maxTouchPoints = 0): CalendarPlatform {
  if (/Android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  return "desktop";
}

/** The reminder link that opens the right calendar for the platform. */
export function reminderHref(input: ReminderInput, platform: CalendarPlatform): string | undefined {
  switch (platform) {
    case "android":
      return androidCalendarIntent(input);
    case "ios":
      return icsDataUrl(input);
    default:
      return googleCalendarUrl(input);
  }
}
