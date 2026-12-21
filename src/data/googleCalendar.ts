import type { CalendarDate } from "./calendar";
import { calendarDateToUTCMillis } from "./calendar";

/** Every stop on the route (Berlim, Praga, Viena, Budapeste, Cracóvia) runs on CET. */
const TRIP_TIME_ZONE = "Europe/Berlin";
const DEFAULT_DURATION_MS = 60 * 60 * 1000;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC components of `millis` read as wall-clock time (the zone comes from `ctz`). */
function stamp(millis: number, withTime: boolean): string {
  const t = new Date(millis);
  const day = `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
  return withTime ? `${day}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00` : day;
}

function parseTime(time: string): { hours: number; minutes: number } | undefined {
  const match = TIME_PATTERN.exec(time.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : undefined;
}

/**
 * Google Calendar "new event" link pre-filled for an itinerary activity, so the
 * traveller can add a reminder for that day and time. A timed activity becomes a
 * one-hour event; an untimed one an all-day event. Returns undefined when the
 * activity cannot be placed (no date, or a free-form time like "06:23 → 10:21").
 */
export function googleCalendarUrl({
  title,
  date,
  time,
  location,
}: {
  title: string;
  date?: CalendarDate;
  time?: string;
  location?: string;
}): string | undefined {
  if (!date) return undefined;

  const dayStart = calendarDateToUTCMillis(date);
  let dates: string;
  if (time) {
    const parsed = parseTime(time);
    if (!parsed) return undefined;
    const start = dayStart + (parsed.hours * 60 + parsed.minutes) * 60 * 1000;
    dates = `${stamp(start, true)}/${stamp(start + DEFAULT_DURATION_MS, true)}`;
  } else {
    dates = `${stamp(dayStart, false)}/${stamp(dayStart + 24 * 60 * 60 * 1000, false)}`;
  }

  const params = new URLSearchParams({ action: "TEMPLATE", text: title, dates, ctz: TRIP_TIME_ZONE });
  if (location) params.set("location", location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
