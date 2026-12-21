import type { LodgingItem } from "../../data/trip";
import { formatDate, formatWeekdayDayMonth } from "../dateFormat";
import { ItemStatusBadge } from "../ItemStatusBadge";
import { MapLinkButton } from "../MapLinkButton";
import { MoneyAmount } from "../MoneyAmount";
import { WarningNotice } from "../WarningNotice";
import styles from "./BookingCard.module.css";

function DateCell({ label, date }: { label: string; date: LodgingItem["checkin"] }) {
  return (
    <div className={styles.cell}>
      <dt>{label}</dt>
      <dd>{date ? <time title={formatDate(date)}>{formatWeekdayDayMonth(date)}</time> : formatWeekdayDayMonth(date)}</dd>
    </div>
  );
}

export function LodgingSection({ lodging }: { lodging: LodgingItem[] }) {
  return (
    <section>
      <h2>Hospedagem</h2>
      {lodging.length === 0 ? (
        <p>Hospedagem a definir.</p>
      ) : (
        <ul className={styles.list}>
          {lodging.map((item) => (
            <li key={item.id} className={styles.item}>
              <div className={styles.head}>
                <strong className={styles.name}>{item.title}</strong>
                <span className={styles.status}>
                  <ItemStatusBadge status={item.status} />
                  <MoneyAmount value={item.value} currency={item.currency} />
                </span>
              </div>
              {item.address && <p className={styles.secondary}>{item.address}</p>}
              <dl className={styles.cells}>
                <DateCell label="Check-in" date={item.checkin} />
                <DateCell label="Check-out" date={item.checkout} />
              </dl>
              {item.inconsistentDates && <WarningNotice warnings={["Check-out anterior ao check-in."]} />}
              {item.mapUrl && (
                <div className={styles.actions}>
                  <MapLinkButton url={item.mapUrl} label={item.title} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
