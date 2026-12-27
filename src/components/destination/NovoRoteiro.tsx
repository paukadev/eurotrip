import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CalendarDate } from "../../data/calendar";
import {
  LIMITE_TITULO,
  RoteiroMudou,
  TIPOS_ROTEIRO,
  editarRoteiro,
  incluirRoteiro,
  type TipoRoteiro,
} from "../../data/roteiroExtra";
import type { Activity } from "../../data/trip";
import { formatWeekdayDayMonth, isSameCalendarDate, isoDate } from "../dateFormat";
import { Glyph, activityKindGlyph } from "./glyphs";
import { NovoRegistro, estilosNovoRegistro as styles } from "./NovoRegistro";

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

const ehTipo = (valor: string): valor is TipoRoteiro => TIPOS_ROTEIRO.some((t) => t.valor === valor);

/**
 * "Novo roteiro": um botão que abre e fecha o formulário de uma parada nova.
 * Fechado, é uma estação apagada (tracejada) no topo da linha; salvo, o toast acende.
 * Com `edicao`, o mesmo formulário abre já preenchido com o item tocado e salva a edição.
 */
export function NovoRoteiro({
  slug,
  docId,
  dias: diasDaEstadia,
  today,
  onSalvo,
  edicao,
  onFimEdicao,
}: {
  slug: string;
  /** Documento do destino em `destinos`, onde mora a lista `roteiro`. */
  docId?: string;
  dias: CalendarDate[];
  today: CalendarDate;
  onSalvo: (texto: string) => void;
  edicao?: Activity;
  /** Edição salva ou cancelada: o pai volta ao "Novo roteiro". */
  onFimEdicao?: () => void;
}) {
  // Um item fora do período continua editável no seu próprio dia.
  const dias =
    edicao?.date && !diasDaEstadia.some((d) => isSameCalendarDate(d, edicao.date))
      ? [...diasDaEstadia, edicao.date]
      : diasDaEstadia;
  const [aberto, setAberto] = useState(Boolean(edicao));
  const diaPadrao = isoDate(
    edicao?.date ?? dias.find((dia) => isSameCalendarDate(dia, today)) ?? dias[0] ?? today,
  );
  const [data, setData] = useState(diaPadrao);
  const [horario, setHorario] = useState(edicao?.time ?? "");
  const [tipo, setTipo] = useState<TipoRoteiro>(edicao && ehTipo(edicao.kind) ? edicao.kind : edicao ? "atividade" : "passeio");
  const [titulo, setTitulo] = useState(edicao?.title ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const tituloRef = useRef<HTMLInputElement>(null);
  const alternarRef = useRef<HTMLButtonElement>(null);

  // Ao tocar num item, o formulário sobe para a vista já preenchido.
  useEffect(() => {
    if (!edicao) return;
    const suave = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    alternarRef.current?.scrollIntoView?.({ block: "start", behavior: suave ? "smooth" : "auto" });
    tituloRef.current?.focus({ preventScroll: true });
  }, [edicao]);

  function alternar() {
    setErro(null);
    if (edicao) return onFimEdicao?.();
    setAberto((atual) => !atual);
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
    const novo = { data, horario, tipo, titulo: texto };
    try {
      if (edicao?.ref && docId) {
        await editarRoteiro(
          { slug, docId, ref: edicao.ref, original: { titulo: edicao.title, data: edicao.date && isoDate(edicao.date) } },
          novo,
        );
      } else {
        await incluirRoteiro(slug, novo);
      }
      const dia = dias.find((d) => isoDate(d) === data);
      const quando = [dia ? formatWeekdayDayMonth(dia) : "", horario].filter(Boolean).join(" ");
      onSalvo(`Roteiro ${edicao ? "atualizado" : "incluído"} · ${texto}${quando ? `, ${quando}` : ""}`);
      setSalvando(false);
      if (edicao) return onFimEdicao?.();
      setTitulo("");
      setHorario("");
      setAberto(false);
      alternarRef.current?.focus();
    } catch (e) {
      setErro(
        e instanceof RoteiroMudou
          ? "Este item mudou no banco enquanto você editava. Feche e toque nele de novo."
          : "Não foi possível salvar. Tente de novo.",
      );
      setSalvando(false);
    }
  }

  return (
    <NovoRegistro
      rotulo={edicao ? "Editar roteiro" : "Novo roteiro"}
      aberto={aberto}
      onAlternar={alternar}
      alternarRef={alternarRef}
      editando={Boolean(edicao)}
    >
      <form className={styles.form} onSubmit={salvar} noValidate aria-label={edicao ? "Editar roteiro" : "Novo roteiro"}>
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
            autoFocus={!edicao}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </label>
        {edicao && (
          <button type="button" className={styles.cancelar} onClick={onFimEdicao}>
            Cancelar
          </button>
        )}
        <button type="submit" className={styles.salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
        {erro && (
          <p className={styles.erro} role="alert">
            {erro}
          </p>
        )}
      </form>
    </NovoRegistro>
  );
}
