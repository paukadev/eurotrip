import { useEffect } from "react";
import styles from "./Toast.module.css";

export interface MensagemToast {
  /** Muda a cada mensagem nova, para reiniciar o tempo e a animação mesmo com o mesmo texto. */
  id: number;
  texto: string;
}

const DURACAO_MS = 4000;

/**
 * Confirmação breve no pé da tela: um lampião que acende e apaga sozinho.
 * A região viva fica sempre montada, para o leitor de tela anunciar o texto novo.
 */
export function Toast({ mensagem, onFechar }: { mensagem: MensagemToast | null; onFechar: () => void }) {
  const id = mensagem?.id;

  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(onFechar, DURACAO_MS);
    return () => clearTimeout(timer);
  }, [id, onFechar]);

  return (
    <div role="status" aria-label="Notificações" className={styles.regiao}>
      {mensagem && (
        <button key={mensagem.id} type="button" className={styles.toast} onClick={onFechar}>
          <span className={styles.lampada} aria-hidden="true" />
          {mensagem.texto}
        </button>
      )}
    </div>
  );
}
