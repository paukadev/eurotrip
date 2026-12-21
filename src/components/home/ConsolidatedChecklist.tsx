import { useState } from "react";
import { collectItems, consolidatedTotals } from "../../data/derive";
import type { BookingItem, Trip } from "../../data/trip";
import { MoneyAmount, formatAmount } from "../MoneyAmount";
import styles from "./ConsolidatedChecklist.module.css";

type Panel = "comprado" | "pendente";

export function ConsolidatedChecklist({ trip }: { trip: Trip }) {
  const totals = consolidatedTotals(trip);
  const currencies = Object.entries(totals.byCurrency);
  const items = collectItems(trip);
  const bought = items.filter((item) => item.status === "comprado");
  const pending = items.filter((item) => item.status !== "comprado");

  const [open, setOpen] = useState<Panel | null>(null);
  const toggle = (panel: Panel) => setOpen((cur) => (cur === panel ? null : panel));

  return (
    <section className={styles.wrapper}>
      <h2>Comprado x pendente</h2>
      <div className={styles.counts}>
        <button
          type="button"
          className={`${styles.count} ${styles.bought}`}
          aria-expanded={open === "comprado"}
          aria-controls="checklist-comprado"
          onClick={() => toggle("comprado")}
        >
          <span>{totals.bought} comprado(s)</span>
          <span className={styles.caret} aria-hidden="true">
            ▸
          </span>
        </button>
        <button
          type="button"
          className={`${styles.count} ${styles.pending}`}
          aria-expanded={open === "pendente"}
          aria-controls="checklist-pendente"
          onClick={() => toggle("pendente")}
        >
          <span>{totals.pending} pendente(s)</span>
          <span className={styles.caret} aria-hidden="true">
            ▸
          </span>
        </button>
      </div>

      {open === "comprado" && <Breakdown id="checklist-comprado" tone="bought" items={bought} />}
      {open === "pendente" && <Breakdown id="checklist-pendente" tone="pending" items={pending} />}

      {currencies.length > 0 && (
        <div className={styles.currencies}>
          <div className={`${styles.currencyGrid} ${styles.legend}`} aria-hidden="true">
            <span className={styles.legendLit}>comprado</span>
            <span className={styles.legendUnlit}>pendente</span>
          </div>
          <ul className={styles.currencyList}>
            {currencies.map(([currency, amounts]) => (
              <CurrencyRow key={currency} currency={currency} bought={amounts.bought} pending={amounts.pending} />
            ))}
          </ul>
        </div>
      )}
      <p className={styles.note}>
        Total considera {totals.valuedItems} de {totals.totalItems} itens com valor informado.
      </p>
    </section>
  );
}

function Breakdown({
  id,
  tone,
  items,
}: {
  id: string;
  tone: "bought" | "pending";
  items: BookingItem[];
}) {
  if (items.length === 0) {
    return (
      <p id={id} className={styles.breakdownEmpty}>
        Nenhum item {tone === "bought" ? "comprado" : "pendente"}.
      </p>
    );
  }

  return (
    <ul id={id} className={`${styles.breakdown} ${styles[tone]}`}>
      {items.map((item) => (
        <li key={item.id} className={styles.row}>
          <span className={styles.rowTitle}>{item.title}</span>
          {item.value === undefined ? (
            <span className={styles.rowNoValue}>sem valor</span>
          ) : (
            <MoneyAmount value={item.value} currency={item.currency} />
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * One currency: code, a proportion bar (comprado lit amber, pendente the
 * unlit dashed remainder) and both amounts. The visual row is decorative;
 * assistive tech reads one sentence instead.
 */
function CurrencyRow({ currency, bought, pending }: { currency: string; bought: number; pending: number }) {
  const total = bought + pending;
  const share = total > 0 ? (bought / total) * 100 : 0;
  return (
    <li className={styles.currencyGrid}>
      <span className="sr-only">{`${currency}: comprado ${formatAmount(bought)} · pendente ${formatAmount(pending)}`}</span>
      <span className={styles.code} aria-hidden="true">
        {currency}
      </span>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.barLit} style={{ width: `${share}%` }} />
      </span>
      <span className={styles.amountCell} aria-hidden="true">
        <MoneyAmount value={bought} className={bought > 0 ? styles.amountLit : styles.amountZero} />
      </span>
      <span className={styles.amountCell} aria-hidden="true">
        <MoneyAmount value={pending} className={pending > 0 ? styles.amountUnlit : styles.amountZero} />
      </span>
    </li>
  );
}
