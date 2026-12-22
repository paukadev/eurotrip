import type { Anexo } from "../../data/anexos";
import { Glyph, anexoGlyph } from "./glyphs";
import styles from "./DocumentsSection.module.css";

export function DocumentList({ anexos }: { anexos: Anexo[] }) {
  if (anexos.length === 0) return <p className={styles.vazio}>Nenhum documento anexado.</p>;

  return (
    <ul className={styles.lista}>
      {anexos.map((anexo) => (
        <li key={anexo.id} className={styles.item}>
          <span className={styles.chip}>
            <Glyph name={anexoGlyph(anexo.tipo)} />
          </span>
          <span className={styles.nome}>{anexo.nome}</span>
          <span className={styles.tipo}>{anexo.tipo}</span>
          <span className={styles.acoes}>
            <button type="button" className={styles.acao} aria-label={`Visualizar ${anexo.nome}`}>
              <Glyph name="eye" />
            </button>
            <button type="button" className={styles.acao} aria-label={`Baixar ${anexo.nome}`}>
              <Glyph name="download" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
