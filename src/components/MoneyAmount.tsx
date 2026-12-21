import styles from "./MoneyAmount.module.css";

const formatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "1.234,50" — pt-BR amount with two decimals, no currency. */
export function formatAmount(value: number): string {
  return formatter.format(value);
}

export function MoneyAmount({ value, currency, className }: { value?: number; currency?: string; className?: string }) {
  if (value === undefined) return null;
  return (
    <span className={className ? `${styles.amount} ${className}` : styles.amount}>
      {formatAmount(value)}
      {currency ? ` ${currency}` : ""}
    </span>
  );
}
