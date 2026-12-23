/**
 * The transfer's `horario` is free text, e.g.
 * "13/01 23:35 → 14/01 06:25 (Kraków MDA, plataforma G14-G17) · FlixBus N911 · lugares 10C".
 * The first " · " segment is the schedule; the rest are notes (train, seats…).
 */

export interface Ponta {
  /** "13/01", when the text gives it. */
  data?: string;
  /** "23:35", or "~09:57" when approximate. */
  hora: string;
}

export interface HorarioTranslado {
  partida: Ponta;
  chegada: Ponta;
  /** Station in the parentheses after the arrival time. */
  estacaoChegada?: string;
  /** "3h58", "~1h22", "45min"; absent when it can't be worked out. */
  duracao?: string;
}

const PONTA = String.raw`(?:(\d{1,2}\/\d{1,2})\s+)?(~?\d{1,2}:\d{2})`;
const AGENDA = new RegExp(String.raw`^${PONTA}\s*(?:→|->)\s*${PONTA}(?:\s*\((.+)\))?$`);

/** Splits the free text into the schedule segment and the notes. */
export function separarHorario(texto: string): { quando: string; notas: string[] } {
  const [quando, ...notas] = texto.split(/\s+·\s+/);
  return { quando: quando.trim(), notas: notas.map((nota) => nota.trim()).filter(Boolean) };
}

function minutos(hora: string): number {
  const [h, m] = hora.replace("~", "").split(":").map(Number);
  return h * 60 + m;
}

/** Days from `de` to `ate` ("dd/mm"), across a year end. */
function diasEntre(de: string, ate: string): number {
  const dia = (texto: string) => {
    const [d, m] = texto.split("/").map(Number);
    return Date.UTC(2001, m - 1, d);
  };
  let dias = Math.round((dia(ate) - dia(de)) / 86_400_000);
  if (dias < 0) dias += 365;
  return dias;
}

function formatarDuracao(total: number, aproximada: boolean): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  const texto = h === 0 ? `${m}min` : `${h}h${String(m).padStart(2, "0")}`;
  return aproximada ? `~${texto}` : texto;
}

/** Reads "dd/mm hh:mm → [dd/mm] hh:mm (estação)"; undefined when the text has another shape. */
export function lerHorario(quando: string): HorarioTranslado | undefined {
  const achado = AGENDA.exec(quando.trim());
  if (!achado) return undefined;
  const [, dataPartida, horaPartida, dataChegada, horaChegada, estacao] = achado;

  let dias = 0;
  if (dataPartida && dataChegada) dias = diasEntre(dataPartida, dataChegada);
  else if (minutos(horaChegada) < minutos(horaPartida)) dias = 1;
  const total = dias * 1440 + minutos(horaChegada) - minutos(horaPartida);
  const aproximada = horaPartida.startsWith("~") || horaChegada.startsWith("~");

  return {
    partida: { data: dataPartida, hora: horaPartida },
    chegada: { data: dataChegada, hora: horaChegada },
    estacaoChegada: estacao?.trim() || undefined,
    duracao: total > 0 && total < 7 * 1440 ? formatarDuracao(total, aproximada) : undefined,
  };
}
