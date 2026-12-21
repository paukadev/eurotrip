import type { StayHeaderInfo } from "../../data/derive";
import { formatWeekdayDateRange } from "../dateFormat";
import { WarningNotice } from "../WarningNotice";
import styles from "./StayHeader.module.css";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function StayHeader({ info }: { info: StayHeaderInfo }) {
  return (
    <header className={styles.header}>
      <h1>
        {info.name}
        {info.label ? ` — ${info.label}` : ""}
      </h1>
      <p className={styles.dates}>{formatWeekdayDateRange(info.startDate, info.endDate)}</p>
      {info.durationDays !== undefined && (
        <p className={styles.length}>
          {plural(info.durationDays - 1, "noite", "noites")}
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          {plural(info.durationDays, "dia", "dias")}
        </p>
      )}
      {info.inconsistentDates && <WarningNotice warnings={["Datas inconsistentes."]} />}
    </header>
  );
}
