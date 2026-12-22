import { useState } from "react";
import type { Anexo } from "../../data/anexos";
import { baixarArquivo } from "../../data/drive";
import { obterToken, tokenValido } from "../../data/googleToken";
import { Glyph, anexoGlyph } from "./glyphs";
import styles from "./DocumentsSection.module.css";

const VIDA_URL_MS = 60_000;

function liberarDepois(url: string) {
  setTimeout(() => URL.revokeObjectURL(url), VIDA_URL_MS);
}

export function DocumentList({ anexos }: { anexos: Anexo[] }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (anexos.length === 0) return <p className={styles.vazio}>Nenhum documento anexado.</p>;

  async function visualizar(anexo: Anexo) {
    setErro(null);
    setAviso(null);
    // O GIS também abre uma janela; o navegador libera só uma por toque.
    if (!tokenValido()) {
      try {
        await obterToken();
        setAviso("Acesso ao Drive liberado. Toque em Visualizar de novo.");
      } catch {
        setErro("Não foi possível acessar o Drive.");
      }
      return;
    }
    // Abre a aba ainda dentro do toque: o Safari do iPhone bloqueia janelas abertas depois de um await.
    const aba = window.open("", "_blank");
    setOcupado(`${anexo.id}:ver`);
    try {
      const url = URL.createObjectURL(await baixarArquivo(anexo.driveId));
      if (aba) aba.location.href = url;
      else window.open(url, "_blank");
      liberarDepois(url);
    } catch {
      aba?.close();
      setErro("Não foi possível abrir o documento.");
    } finally {
      setOcupado(null);
    }
  }

  async function baixar(anexo: Anexo) {
    setErro(null);
    setAviso(null);
    setOcupado(`${anexo.id}:baixar`);
    try {
      const url = URL.createObjectURL(await baixarArquivo(anexo.driveId));
      const link = document.createElement("a");
      link.href = url;
      link.download = anexo.nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      liberarDepois(url);
    } catch {
      setErro("Não foi possível baixar o documento.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <ul className={styles.lista}>
        {anexos.map((anexo) => (
          <li key={anexo.id} className={styles.item}>
            <span className={styles.chip}>
              <Glyph name={anexoGlyph(anexo.tipo)} />
            </span>
            <span className={styles.nome}>{anexo.nome}</span>
            <span className={styles.tipo}>{anexo.tipo}</span>
            <span className={styles.acoes}>
              <button
                type="button"
                className={styles.acao}
                aria-label={`Visualizar ${anexo.nome}`}
                aria-busy={ocupado === `${anexo.id}:ver`}
                disabled={ocupado !== null}
                onClick={() => void visualizar(anexo)}
              >
                <Glyph name="eye" />
              </button>
              <button
                type="button"
                className={styles.acao}
                aria-label={`Baixar ${anexo.nome}`}
                aria-busy={ocupado === `${anexo.id}:baixar`}
                disabled={ocupado !== null}
                onClick={() => void baixar(anexo)}
              >
                <Glyph name="download" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {aviso && (
        <p className={styles.aviso} role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </>
  );
}
