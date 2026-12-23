import { diffInDays } from "./calendar";
import type { TransferEnd } from "./trip";

const HORA = /^~?([01]?\d|2[0-3]):[0-5]\d$/;

function minutos(hora: string): number {
  const [h, m] = hora.replace("~", "").split(":").map(Number);
  return h * 60 + m;
}

function formatarDuracao(total: number, aproximada: boolean): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  const texto = h === 0 ? `${m}min` : `${h}h${String(m).padStart(2, "0")}`;
  return aproximada ? `~${texto}` : texto;
}

/**
 * Duração do trecho ("3h58", "~1h22", "45min") a partir dos dias e horários das duas pontas.
 * Sem dias, chegada antes da partida conta como o dia seguinte. Indefinida sem os dois horários.
 */
export function duracaoTranslado(origem: TransferEnd, destino: TransferEnd): string | undefined {
  if (!origem.time || !destino.time || !HORA.test(origem.time) || !HORA.test(destino.time)) return undefined;
  let dias = 0;
  if (origem.date && destino.date) dias = diffInDays(origem.date, destino.date);
  else if (minutos(destino.time) < minutos(origem.time)) dias = 1;
  const total = dias * 1440 + minutos(destino.time) - minutos(origem.time);
  const aproximada = origem.time.startsWith("~") || destino.time.startsWith("~");
  return total > 0 && total < 7 * 1440 ? formatarDuracao(total, aproximada) : undefined;
}
