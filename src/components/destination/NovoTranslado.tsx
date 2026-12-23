import { useRef, useState, type FormEvent } from "react";
import { parseValor } from "../../data/acerto";
import type { CalendarDate } from "../../data/calendar";
import {
  LIMITE_LOCAL,
  MODOS_TRANSLADO,
  MOEDAS_TRANSLADO,
  incluirTranslado,
  type ModoTranslado,
} from "../../data/translados";
import { formatDayMonth, formatWeekdayDayMonth, isoDate } from "../dateFormat";
import { Glyph, transferModeGlyph } from "./glyphs";
import { NovoRegistro, estilosNovoRegistro as styles } from "./NovoRegistro";

const ROTULO_MODO: Record<ModoTranslado, string> = {
  trem: "Trem",
  onibus: "Ônibus",
  voo: "Voo",
  carro: "Carro",
  barco: "Barco",
  outro: "Outro",
};

function diaSeguinte(dia: CalendarDate): CalendarDate {
  const d = new Date(Date.UTC(dia.year, dia.month - 1, dia.day + 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Monta o texto que o card de translado já lê ("05/01 09:00 → 13:20"); chegada antes da
 * saída vira o dia seguinte ("13/01 23:35 → 14/01 06:25").
 */
export function montarHorario(dia: CalendarDate | undefined, saida: string, chegada: string): string {
  if (!saida) return "";
  const inicio = dia ? `${formatDayMonth(dia)} ${saida}` : saida;
  if (!chegada) return inicio;
  const virou = dia && chegada < saida ? `${formatDayMonth(diaSeguinte(dia))} ` : "";
  return `${inicio} → ${virou}${chegada}`;
}

/** "Novo translado": o mesmo collapse do roteiro, com os campos de um trecho. */
export function NovoTranslado({
  docId,
  dias,
  origem,
  proximo,
  onSalvo,
}: {
  /** Documento do destino em `destinos`, onde o translado é acrescentado. */
  docId: string;
  dias: CalendarDate[];
  origem: string;
  proximo?: string;
  onSalvo: (texto: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<ModoTranslado>("trem");
  const [partida, setPartida] = useState(origem);
  const [chegada, setChegada] = useState(proximo ?? "");
  const [data, setData] = useState(dias.length > 0 ? isoDate(dias[dias.length - 1]) : "");
  const [saida, setSaida] = useState("");
  const [horaChegada, setHoraChegada] = useState("");
  const [valorTexto, setValorTexto] = useState("");
  const [moeda, setMoeda] = useState<string>("EUR");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const chegadaRef = useRef<HTMLInputElement>(null);
  const alternarRef = useRef<HTMLButtonElement>(null);

  function alternar() {
    setAberto((atual) => !atual);
    setErro(null);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const de = partida.trim();
    const para = chegada.trim();
    if (!para) {
      setErro("Informe a chegada.");
      chegadaRef.current?.focus();
      return;
    }
    if (horaChegada && !saida) return setErro("Informe também o horário de saída.");
    const valor = valorTexto.trim() ? parseValor(valorTexto) : undefined;
    if (valor === null) return setErro("Valor inválido. Use 29,90 ou 1.500,00.");

    const dia = dias.find((d) => isoDate(d) === data);
    setErro(null);
    setSalvando(true);
    try {
      await incluirTranslado(docId, {
        modo,
        partida: de,
        chegada: para,
        horario: montarHorario(dia, saida, horaChegada),
        ...(valor !== undefined ? { valor, moeda } : {}),
      });
      const quando = [dia ? formatWeekdayDayMonth(dia) : "", saida].filter(Boolean).join(" ");
      onSalvo(`Translado incluído · ${de ? `${de} → ` : ""}${para}${quando ? `, ${quando}` : ""}`);
      setSaida("");
      setHoraChegada("");
      setValorTexto("");
      setAberto(false);
      alternarRef.current?.focus();
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <NovoRegistro rotulo="Novo translado" aberto={aberto} onAlternar={alternar} alternarRef={alternarRef}>
      <form className={styles.form} onSubmit={salvar} noValidate aria-label="Novo translado">
        <label className={styles.campo}>
          <span>Tipo</span>
          <span className={styles.tipo}>
            <span className={styles.tipoGlifo} aria-hidden="true">
              <Glyph name={transferModeGlyph(modo)} />
            </span>
            <select value={modo} onChange={(e) => setModo(e.target.value as ModoTranslado)}>
              {MODOS_TRANSLADO.map((m) => (
                <option key={m} value={m}>
                  {ROTULO_MODO[m]}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className={styles.campo}>
          <span>Partida</span>
          <input value={partida} maxLength={LIMITE_LOCAL} onChange={(e) => setPartida(e.target.value)} />
        </label>
        <label className={styles.campo}>
          <span>Chegada</span>
          <input
            ref={chegadaRef}
            value={chegada}
            maxLength={LIMITE_LOCAL}
            autoFocus
            onChange={(e) => setChegada(e.target.value)}
          />
        </label>
        {dias.length > 0 && (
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
          <span>Saída</span>
          <input type="time" value={saida} onChange={(e) => setSaida(e.target.value)} />
        </label>
        <label className={`${styles.campo} ${styles.campoHorario}`}>
          <span>Chegada às</span>
          <input type="time" value={horaChegada} onChange={(e) => setHoraChegada(e.target.value)} />
        </label>
        <label className={`${styles.campo} ${styles.campoValor}`}>
          <span>Valor</span>
          <input
            inputMode="decimal"
            placeholder="29,90"
            value={valorTexto}
            onChange={(e) => setValorTexto(e.target.value)}
          />
        </label>
        <label className={`${styles.campo} ${styles.campoHorario}`}>
          <span>Moeda</span>
          <select value={moeda} onChange={(e) => setMoeda(e.target.value)}>
            {MOEDAS_TRANSLADO.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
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
    </NovoRegistro>
  );
}
