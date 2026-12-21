import type { CalendarDate } from "../data/calendar";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDate(date?: CalendarDate): string {
  if (!date) return "data a definir";
  return `${pad(date.day)}/${pad(date.month)}/${date.year}`;
}

export function formatDateRange(start?: CalendarDate, end?: CalendarDate): string {
  if (!start && !end) return "datas a definir";
  return `${formatDate(start)} — ${formatDate(end)}`;
}

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

/** Abbreviated pt-BR weekday ("sáb"), computed in UTC so it never shifts with the timezone. */
export function weekdayShort(date: CalendarDate): string {
  return WEEKDAYS[new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()];
}

/** "02/01" — day and month only, for places where the year is already in context. */
export function formatDayMonth(date: CalendarDate): string {
  return `${pad(date.day)}/${pad(date.month)}`;
}

/** "sáb 02/01" — weekday plus day/month, for check-in/out and other short date cells. */
export function formatWeekdayDayMonth(date?: CalendarDate): string {
  if (!date) return "a definir";
  return `${weekdayShort(date)} ${formatDayMonth(date)}`;
}

/** "sáb 02/01/2027 — qua 06/01/2027" — like formatDateRange, with weekdays. */
export function formatWeekdayDateRange(start?: CalendarDate, end?: CalendarDate): string {
  if (!start && !end) return "datas a definir";
  const part = (date?: CalendarDate) => (date ? `${weekdayShort(date)} ${formatDate(date)}` : formatDate(date));
  return `${part(start)} — ${part(end)}`;
}

export function isSameCalendarDate(a?: CalendarDate, b?: CalendarDate): boolean {
  if (!a || !b) return false;
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** "2026-12-30" — machine-readable value for a <time dateTime>. */
export function isoDate(date: CalendarDate): string {
  return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
}
