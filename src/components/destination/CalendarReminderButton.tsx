import type { CalendarPlatform } from "../../data/calendarReminder";
import { calendarPlatform, reminderHref } from "../../data/calendarReminder";
import type { Activity } from "../../data/trip";
import { Glyph } from "./glyphs";
import styles from "./CalendarReminderButton.module.css";

function currentPlatform(): CalendarPlatform {
  if (typeof navigator === "undefined") return "web";
  return calendarPlatform(navigator.userAgent, navigator.maxTouchPoints);
}

/**
 * Bell that opens a "new event" form at the activity's day and time so the
 * traveller can set a reminder: the Calendar app on iPhone/iPad, Google
 * Calendar elsewhere (its app on Android, the web form on desktop). Renders
 * nothing when the activity cannot be placed on the calendar.
 */
export function CalendarReminderButton({ activity, location }: { activity: Activity; location?: string }) {
  const platform = currentPlatform();
  const href = reminderHref({ title: activity.title, date: activity.date, time: activity.time, location }, platform);
  if (!href) return null;

  const isIos = platform === "ios";
  const label = `Criar lembrete de ${activity.title} ${isIos ? "na agenda" : "no Google Agenda"}`;
  return (
    <a
      className={styles.bell}
      href={href}
      target={isIos ? undefined : "_blank"}
      rel={isIos ? undefined : "noopener noreferrer"}
      aria-label={label}
      title={label}
    >
      <Glyph name="bell" />
    </a>
  );
}
