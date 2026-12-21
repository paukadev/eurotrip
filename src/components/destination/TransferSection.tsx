import type { TransferItem } from "../../data/trip";
import { ItemStatusBadge } from "../ItemStatusBadge";
import { MoneyAmount } from "../MoneyAmount";
import { Glyph, transferModeGlyph } from "./glyphs";
import styles from "./BookingCard.module.css";

/**
 * `horario` is free text like "05/01 08:35 → ~09:57 (Plzeň hl.n.) · volta ~15:00 · …".
 * The first " · " segment is the schedule itself; the rest are notes.
 */
function splitSchedule(time: string): { when: string; notes: string[] } {
  const [when, ...notes] = time.split(/\s+·\s+/);
  return { when, notes };
}

export function TransferSection({ transfer, from }: { transfer: TransferItem[]; from?: string }) {
  return (
    <section>
      <h2>Translado</h2>
      {transfer.length === 0 ? (
        <p>Sem translado registrado.</p>
      ) : (
        <ul className={styles.list}>
          {transfer.map((item) => {
            const origin = from ?? item.departure;
            const schedule = item.time ? splitSchedule(item.time) : undefined;
            const showStation = item.departure && item.departure !== origin;

            return (
              <li key={item.id} className={styles.item}>
                <div className={styles.head}>
                  <strong className={styles.name}>
                    <span className={styles.mode}>
                      <Glyph name={transferModeGlyph(item.mode)} />
                    </span>
                    {item.arrival ? (
                      <span>
                        <span className="sr-only">Translado {origin ? "de " : "para "}</span>
                        {origin && (
                          <>
                            {origin} <span className={styles.arrow} aria-hidden="true">→</span>
                            <span className="sr-only"> para</span>{" "}
                          </>
                        )}
                        {item.arrival}
                      </span>
                    ) : (
                      <span>{item.title}</span>
                    )}
                    {item.mode && <span className={styles.modeLabel}>{item.mode}</span>}
                  </strong>
                  <span className={styles.status}>
                    <ItemStatusBadge status={item.status} />
                    <MoneyAmount value={item.value} currency={item.currency} />
                  </span>
                </div>
                {showStation && <p className={styles.secondary}>Saída: {item.departure}</p>}
                {schedule ? (
                  <p>
                    <span className={styles.when}>{schedule.when}</span>
                    {schedule.notes.length > 0 && (
                      <span className={styles.details}>
                        <br />
                        {schedule.notes.join(" · ")}
                      </span>
                    )}
                  </p>
                ) : (
                  <p className={styles.secondary}>Horário a definir</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
