import { useState, type FormEvent } from "react";
import { TIPOS_ANEXO, registrarAnexo, type TipoAnexo } from "../../data/anexos";
import { LIMITE_BYTES, enviarArquivo } from "../../data/drive";
import styles from "./DocumentsSection.module.css";

export function DocumentForm({ slug }: { slug: string }) {
  const [tipo, setTipo] = useState<TipoAnexo | "">("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [campoArquivo, setCampoArquivo] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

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
    } catch {
      setErro("Não foi possível enviar o arquivo ao Drive.");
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
    <form className={styles.form} onSubmit={enviar} noValidate>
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
      <label className={`${styles.campo} ${styles.campoLargo}`}>
        <span>Arquivo</span>
        <input
          key={campoArquivo}
          type="file"
          accept=".pdf,image/*"
          onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
        />
      </label>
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
