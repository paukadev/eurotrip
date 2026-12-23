import { useId, useState, type FormEvent } from "react";
import { TIPOS_ANEXO, registrarAnexo, type TipoAnexo } from "../../data/anexos";
import { LIMITE_BYTES, enviarArquivo } from "../../data/drive";
import { Glyph } from "./glyphs";
import styles from "./DocumentsSection.module.css";

function formatarTamanho(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function DocumentForm({ slug }: { slug: string }) {
  const [tipo, setTipo] = useState<TipoAnexo | "">("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [campoArquivo, setCampoArquivo] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idArquivo = useId();

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!tipo) return setErro("Escolha o tipo do documento.");
    if (!arquivo) return setErro("Escolha um arquivo.");
    if (arquivo.size > LIMITE_BYTES) return setErro("O arquivo passa de 25 MB.");

    setErro(null);
    setEnviando(true);
    let driveId: string;
    try {
      ({ driveId } = await enviarArquivo(arquivo));
    } catch (causa) {
      console.error("Falha ao enviar ao Drive:", causa);
      const detalhe = causa instanceof Error && causa.message ? ` (${causa.message})` : "";
      setErro(`Não foi possível enviar o arquivo ao Drive.${detalhe}`);
      setEnviando(false);
      return;
    }
    try {
      await registrarAnexo(slug, { nome: arquivo.name, tipo, driveId });
      setTipo("");
      setArquivo(null);
      setCampoArquivo((n) => n + 1); // nova key zera o <input type="file">
    } catch {
      setErro("O arquivo foi para o Drive, mas não foi registrado. Avise quem cuida do banco.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar} noValidate aria-labelledby={`${idArquivo}-titulo`}>
      <h3 id={`${idArquivo}-titulo`} className={styles.subtitulo}>
        Anexar documento
      </h3>
      <label className={styles.campo}>
        <span>Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAnexo | "")}>
          <option value="">Escolha…</option>
          {TIPOS_ANEXO.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <div className={`${styles.campo} ${styles.campoLargo}`}>
        <label htmlFor={idArquivo}>Arquivo</label>
        <input
          key={campoArquivo}
          id={idArquivo}
          className={styles.arquivoInput}
          type="file"
          accept=".pdf,image/*"
          onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
        />
        <label htmlFor={idArquivo} className={`${styles.arquivo} ${arquivo ? styles.arquivoEscolhido : ""}`}>
          <span className={styles.arquivoChip} aria-hidden="true">
            <Glyph name={arquivo ? "doc" : "upload"} />
          </span>
          <span className={styles.arquivoTexto}>
            <span className={styles.arquivoNome}>{arquivo ? arquivo.name : "Escolher arquivo"}</span>
            <span className={styles.arquivoDica}>
              {arquivo ? formatarTamanho(arquivo.size) : "PDF ou imagem · até 25 MB"}
            </span>
          </span>
        </label>
      </div>
      <button type="submit" className={styles.botao} disabled={enviando}>
        {enviando ? "Enviando…" : "Anexar"}
      </button>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </form>
  );
}
