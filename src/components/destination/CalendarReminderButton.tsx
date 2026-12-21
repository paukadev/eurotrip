import type { CalendarPlatform } from "../../data/calendarReminder";
import { calendarPlatform, reminderHref } from "../../data/calendarReminder";
import type { Activity } from "../../data/trip";
import { Glyph } from "./glyphs";
import styles from "./CalendarReminderButton.module.css";

function currentPlatform(): CalendarPlatform {
  if (typeof navigator === "undefined") return "desktop";
  return calendarPlatform(navigator.userAgent, navigator.maxTouchPoints);
}

/**
 * Bell that opens a "new event" form at the activity's day and time so the
 * traveller can set a reminder: the phone's calendar app on Android and iOS,
 * Google Calendar on the web elsewhere. Renders nothing when the activity
 * cannot be placed on the calendar.
 */
export function CalendarReminderButton({ activity, location }: { activity: Activity; location?: string }) {
  const platform = currentPlatform();
  const href = reminderHref({ title: activity.title, date: activity.date, time: activity.time, location }, platform);
  if (!href) return null;

  const isDesktop = platform === "desktop";
  const label = `Criar lembrete de ${activity.title} ${isDesktop ? "no Google Agenda" : "na agenda"}`;
  return (
    <a
      className={styles.bell}
      href={href}
      target={isDesktop ? "_blank" : undefined}
      rel={isDesktop ? "noopener noreferrer" : undefined}
      aria-label={label}
      title={label}
    >
      <Glyph name="bell" />
    </a>
  );
}
