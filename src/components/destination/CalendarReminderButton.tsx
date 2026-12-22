import { googleCalendarUrl } from "../../data/calendarReminder";
import type { Activity } from "../../data/trip";
import { Glyph } from "./glyphs";
import styles from "./CalendarReminderButton.module.css";

/**
 * Bell that opens Google Calendar's "new event" form at the activity's day and
 * time so the traveller can set a reminder (the Google Calendar app on Android,
 * the web form elsewhere). Renders nothing when the activity cannot be placed
 * on the calendar.
 */
export function CalendarReminderButton({ activity, location }: { activity: Activity; location?: string }) {
  const url = googleCalendarUrl({ title: activity.title, date: activity.date, time: activity.time, location });
  if (!url) return null;

  const label = `Criar lembrete de ${activity.title} no Google Agenda`;
  return (
    <a className={styles.bell} href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
      <Glyph name="bell" />
    </a>
  );
}
