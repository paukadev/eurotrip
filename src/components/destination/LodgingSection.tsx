import { diffInDays } from "../../data/calendar";
import type { LodgingItem } from "../../data/trip";
import { formatDate, formatWeekdayDayMonth } from "../dateFormat";
import { ItemStatusBadge } from "../ItemStatusBadge";
import { MapLinkButton } from "../MapLinkButton";
import { MoneyAmount } from "../MoneyAmount";
import { WarningNotice } from "../WarningNotice";
import { Glyph } from "./glyphs";
import styles from "./Reserva.module.css";

function Data({ label, date, lado }: { label: string; date: LodgingItem["checkin"]; lado: "ida" | "volta" }) {
  return (
    <div className={`${styles.ponta} ${lado === "volta" ? styles.volta : ""}`}>
      <dt>{label}</dt>
      <dd>{date ? <time title={formatDate(date)}>{formatWeekdayDayMonth(date)}</time> : formatWeekdayDayMonth(date)}</dd>
    </div>
  );
}

function noites(item: LodgingItem): number | undefined {
  if (!item.checkin || !item.checkout || item.inconsistentDates) return undefined;
  const n = diffInDays(item.checkin, item.checkout);
  return n > 0 ? n : undefined;
}

/**
 * A stay as a short rail: check-in and check-out are the stations, the nights the track
 * between them. The track is lit once the booking is bought and dashed while pending.
 */
export function LodgingSection({ lodging }: { lodging: LodgingItem[] }) {
  return (
    <section>
      <h2>Hospedagem</h2>
      {lodging.length === 0 ? (
        <p>Hospedagem a definir.</p>
      ) : (
        <ul className={styles.lista}>
          {lodging.map((item) => {
            const total = noites(item);
            const aceso = item.status === "comprado";
            const temRodape = item.value !== undefined || Boolean(item.mapUrl);
            return (
              <li key={item.id} className={styles.item}>
                <div className={styles.topo}>
                  <span className={styles.chip} aria-hidden="true">
                    <Glyph name="bed" />
                  </span>
                  <div className={styles.titulo}>
                    <strong className={styles.nome}>{item.title}</strong>
                    {item.address && <p className={styles.endereco}>{item.address}</p>}
                  </div>
                  <span className={styles.status}>
                    <ItemStatusBadge status={item.status} />
                  </span>
                </div>

                <dl className={`${styles.trilho} ${aceso ? styles.aceso : ""}`}>
                  <Data label="Check-in" date={item.checkin} lado="ida" />
                  <div className={styles.linha}>
                    <span className={styles.estacao} aria-hidden="true" />
                    <span className={styles.trecho} aria-hidden="true" />
                    {total !== undefined && (
                      <span className={styles.meio}>
                        {total} {total === 1 ? "noite" : "noites"}
                      </span>
                    )}
                    <span className={styles.trecho} aria-hidden="true" />
                    <span className={styles.estacao} aria-hidden="true" />
                  </div>
                  <Data label="Check-out" date={item.checkout} lado="volta" />
                </dl>

                {item.inconsistentDates && <WarningNotice warnings={["Check-out anterior ao check-in."]} />}

                {temRodape && (
                  <div className={styles.rodape}>
                    <MoneyAmount value={item.value} currency={item.currency} />
                    <MapLinkButton url={item.mapUrl} label={item.title} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
