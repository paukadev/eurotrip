import type { ItemStatus } from "../data/trip";
import styles from "./ItemStatusBadge.module.css";

const CONFIG: Record<ItemStatus, { label: string; icon: string }> = {
  comprado: { label: "Comprado", icon: "✓" },
  gratuito: { label: "Gratuito", icon: "★" },
  pendente: { label: "Pendente", icon: "○" },
};

/**
 * Selo de status. Pendente com `onMarcar` vira botão: um toque acende (marca como comprado).
 */
export function ItemStatusBadge({
  status,
  onMarcar,
  ocupado = false,
  nome,
}: {
  status: ItemStatus;
  onMarcar?: () => void;
  ocupado?: boolean;
  /** Para o leitor de tela: "marcar Castelo de Praga como comprado". */
  nome?: string;
}) {
  const { label, icon } = CONFIG[status];

  if (status === "pendente" && onMarcar) {
    return (
      <button
        type="button"
        className={`${styles.badge} ${styles.pendente} ${styles.acionavel}`}
        onClick={onMarcar}
        disabled={ocupado}
        aria-busy={ocupado || undefined}
        title="Marcar como comprado"
      >
        <span className={styles.lampada} aria-hidden="true" />
        <span>{label}</span>
        <span className="sr-only">: marcar {nome ?? "item"} como comprado</span>
      </button>
    );
  }

  return (
    <span className={`${styles.badge} ${styles[status]}`}>
      <span aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </span>
  );
}
