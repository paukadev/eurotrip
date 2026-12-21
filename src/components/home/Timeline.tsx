import { Link } from "react-router";
import { pendingItemCount, stayNights, type OrderedStay } from "../../data/derive";
import type { CalendarDate } from "../../data/calendar";
import { formatDayMonth, isoDate } from "../dateFormat";
import { EmptyState } from "../EmptyState";
import { WarningNotice } from "../WarningNotice";
import styles from "./Timeline.module.css";

/** Visual cap for pending dots; the rest collapse into "+N". */
const MAX_DOTS = 5;

export function Timeline({
  stays,
  totalDuration,
  currentSlug,
}: {
  stays: OrderedStay[];
  totalDuration?: number;
  /** Stay the traveller is in today (during the trip): its station is lit. */
  currentSlug?: string;
}) {
  if (stays.length === 0) {
    return <EmptyState message="Nenhum destino cadastrado." />;
  }

  return (
    <section className={styles.wrapper}>
      <h2>Roteiro</h2>
      {totalDuration !== undefined && <p>Duração total: {totalDuration} dias</p>}
      <ol className={styles.list} data-testid="timeline-list">
        {stays.map((stay) => {
          const nights = stayNights(stay);
          const pending = pendingItemCount(stay);
          const isCurrent = stay.slug === currentSlug;
          return (
            <li key={stay.slug}>
              <Link
                className={`${styles.item} ${isCurrent ? styles.current : ""}`}
                to={`/destino/${stay.slug}`}
                aria-current={isCurrent ? "step" : undefined}
              >
                <span className={styles.body}>
                  <span className={styles.name}>{stay.name}</span>
                  <span className={styles.meta}>
                    <span className={styles.dates}>
                      <span className={styles.sep}>{" — "}</span>
                      <ShortRange start={stay.startDate} end={stay.endDate} />
                    </span>
                    {nights !== undefined && (
                      <span className={styles.nights}> · {nights} {nights === 1 ? "noite" : "noites"}</span>
                    )}
                    {isCurrent && <span className={styles.here}> · agora</span>}
                  </span>
                </span>
                {pending > 0 && <PendingDots count={pending} />}
                <svg className={styles.chevron} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {stay.overlap && (
                  <span className={styles.warning}>
                    <WarningNotice warnings={["Datas sobrepostas com o próximo destino."]} />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** "30/12 – 02/01", each end a <time> carrying the full date. */
function ShortRange({ start, end }: { start?: CalendarDate; end?: CalendarDate }) {
  if (!start && !end) return <>datas a definir</>;
  const part = (date?: CalendarDate) =>
    date ? <time dateTime={isoDate(date)}>{formatDayMonth(date)}</time> : <>a definir</>;
  return (
    <>
      {part(start)} – {part(end)}
    </>
  );
}

/** One unlit dot per item still to buy (capped), read out as a count. */
function PendingDots({ count }: { count: number }) {
  const shown = Math.min(count, MAX_DOTS);
  return (
    <span className={styles.dots}>
      <span className="sr-only">{` · ${count} ${count === 1 ? "item" : "itens"} em aberto`}</span>
      <span className={styles.dotRow} aria-hidden="true">
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} className={styles.dot} />
        ))}
        {count > MAX_DOTS && <span className={styles.more}>+{count - MAX_DOTS}</span>}
      </span>
    </span>
  );
}
