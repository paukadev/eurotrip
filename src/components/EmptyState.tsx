import styles from "./EmptyState.module.css";

export function EmptyState({ message }: { message: string }) {
  return (
    <div className={styles.empty} role="status">
      <span className={styles.station} aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
