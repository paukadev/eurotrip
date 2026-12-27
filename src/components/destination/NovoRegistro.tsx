import { useId, type ReactNode, type RefObject } from "react";
import styles from "./NovoRegistro.module.css";

export { styles as estilosNovoRegistro };

/**
 * Collapse "Novo …" no topo de um card do destino: uma estação apagada (tracejada)
 * que abre e fecha o formulário de um item novo.
 */
export function NovoRegistro({
  rotulo,
  aberto,
  onAlternar,
  alternarRef,
  editando = false,
  children,
}: {
  rotulo: string;
  aberto: boolean;
  onAlternar: () => void;
  alternarRef: RefObject<HTMLButtonElement>;
  /** Editando um item que já existe: a borda deixa de ser tracejada (a parada já está na linha). */
  editando?: boolean;
  children: ReactNode;
}) {
  const painelId = useId();

  return (
    <div className={`${styles.novo} ${aberto ? styles.aberto : ""} ${editando ? styles.editando : ""}`}>
      <button
        ref={alternarRef}
        type="button"
        className={styles.alternar}
        aria-expanded={aberto}
        aria-controls={painelId}
        onClick={onAlternar}
      >
        <span className={styles.estacao} aria-hidden="true">
          <span className={styles.mais} />
        </span>
        <span className={styles.rotulo}>{rotulo}</span>
        <span className={styles.caret} aria-hidden="true">
          ▸
        </span>
      </button>
      <div id={painelId} hidden={!aberto}>
        {aberto && children}
      </div>
    </div>
  );
}
