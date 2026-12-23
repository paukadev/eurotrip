import { useId, useRef, useState, type FormEvent } from "react";
import type { CalendarDate } from "../../data/calendar";
import { LIMITE_TITULO, TIPOS_ROTEIRO, incluirRoteiro, type TipoRoteiro } from "../../data/roteiroExtra";
import { formatWeekdayDayMonth, isSameCalendarDate, isoDate } from "../dateFormat";
import { Glyph, activityKindGlyph } from "./glyphs";
import styles from "./NovoRoteiro.module.css";

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * "Novo roteiro": um botão que abre e fecha o formulário de uma parada nova.
 * Fechado, é uma estação apagada (tracejada) no topo da linha; salvo, o toast acende.
 */
export function NovoRoteiro({
  slug,
  dias,
  today,
  onSalvo,
}: {
  slug: string;
  dias: CalendarDate[];
  today: CalendarDate;
  onSalvo: (texto: string) => void;
}) {
  const painelId = useId();
  const [aberto, setAberto] = useState(false);
  const diaPadrao = isoDate(dias.find((dia) => isSameCalendarDate(dia, today)) ?? dias[0] ?? today);
  const [data, setData] = useState(diaPadrao);
  const [horario, setHorario] = useState("");
  const [tipo, setTipo] = useState<TipoRoteiro>("passeio");
  const [titulo, setTitulo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const tituloRef = useRef<HTMLInputElement>(null);
  const alternarRef = useRef<HTMLButtonElement>(null);

  function alternar() {
    setAberto((atual) => !atual);
    setErro(null);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const texto = titulo.trim();
    if (horario && !HORARIO.test(horario)) return setErro("Horário inválido. Use HH:MM.");
    if (!texto) {
      setErro("Informe a descrição.");
      tituloRef.current?.focus();
      return;
    }

    setErro(null);
    setSalvando(true);
    try {
      await incluirRoteiro(slug, { data, horario, tipo, titulo: texto });
      const dia = dias.find((d) => isoDate(d) === data);
      const quando = [dia ? formatWeekdayDayMonth(dia) : "", horario].filter(Boolean).join(" ");
      onSalvo(`Roteiro incluído · ${texto}${quando ? `, ${quando}` : ""}`);
      setTitulo("");
      setHorario("");
      setAberto(false);
      alternarRef.current?.focus();
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className={`${styles.novo} ${aberto ? styles.aberto : ""}`}>
      <button
        ref={alternarRef}
        type="button"
        className={styles.alternar}
        aria-expanded={aberto}
        aria-controls={painelId}
        onClick={alternar}
      >
        <span className={styles.estacao} aria-hidden="true">
          <span className={styles.mais} />
        </span>
        <span className={styles.rotulo}>Novo roteiro</span>
        <span className={styles.caret} aria-hidden="true">
          ▸
        </span>
      </button>

      <div id={painelId} hidden={!aberto}>
        {aberto && (
          <form className={styles.form} onSubmit={salvar} noValidate aria-label="Novo roteiro">
            {dias.length > 1 && (
              <label className={styles.campo}>
                <span>Dia</span>
                <select value={data} onChange={(e) => setData(e.target.value)}>
                  {dias.map((dia) => (
                    <option key={isoDate(dia)} value={isoDate(dia)}>
                      {formatWeekdayDayMonth(dia)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={`${styles.campo} ${styles.campoHorario}`}>
              <span>Horário</span>
              <input type="time" value={horario} onChange={(e) => setHorario(e.target.value)} />
            </label>
            <label className={styles.campo}>
              <span>Tipo</span>
              <span className={styles.tipo}>
                <span className={styles.tipoGlifo} aria-hidden="true">
                  <Glyph name={activityKindGlyph(tipo).glyph} />
                </span>
                <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoRoteiro)}>
                  {TIPOS_ROTEIRO.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <label className={`${styles.campo} ${styles.campoLargo}`}>
              <span>Descrição</span>
              <input
                ref={tituloRef}
                value={titulo}
                maxLength={LIMITE_TITULO}
                placeholder="Ex.: Mercado de Natal de Gendarmenmarkt"
                autoFocus
                onChange={(e) => setTitulo(e.target.value)}
              />
            </label>
            <button type="submit" className={styles.salvar} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </button>
            {erro && (
              <p className={styles.erro} role="alert">
                {erro}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
