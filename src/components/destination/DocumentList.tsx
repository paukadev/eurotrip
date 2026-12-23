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

const TIPOS_SEGUROS = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/avif",
]);

function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  liberarDepois(url);
}

function extensao(nome: string): string | null {
  const ponto = nome.lastIndexOf(".");
  if (ponto <= 0 || ponto === nome.length - 1) return null;
  const ext = nome.slice(ponto + 1);
  return ext.length <= 5 ? ext.toUpperCase() : null;
}

export function DocumentList({ anexos }: { anexos: Anexo[] }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (anexos.length === 0)
    return (
      <div className={`${styles.painel} ${styles.painelVazio}`}>
        <span className={styles.estacao} aria-hidden="true" />
        <p>Nenhum documento anexado.</p>
      </div>
    );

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
      const blob = await baixarArquivo(anexo.driveId);
      if (!TIPOS_SEGUROS.has(blob.type)) {
        // SVG/HTML abertos na origem do app executariam script: só baixa.
        aba?.close();
        baixarBlob(blob, anexo.nome);
        return;
      }
      const url = URL.createObjectURL(blob);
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
      baixarBlob(await baixarArquivo(anexo.driveId), anexo.nome);
    } catch {
      setErro("Não foi possível baixar o documento.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <p className={styles.contagem}>
        {anexos.length} {anexos.length === 1 ? "documento" : "documentos"}
      </p>
      <ul className={styles.lista}>
        {anexos.map((anexo) => (
          <li key={anexo.id} className={styles.item}>
            <span className={styles.chip}>
              <Glyph name={anexoGlyph(anexo.tipo)} />
            </span>
            <span className={styles.texto}>
              <span className={styles.nome}>{anexo.nome}</span>
              <span className={styles.meta}>
                <span className={styles.tipo}>{anexo.tipo}</span>
                {extensao(anexo.nome) && <span className={styles.ext}>{extensao(anexo.nome)}</span>}
              </span>
            </span>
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
