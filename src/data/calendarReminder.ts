import type { CalendarDate } from "./calendar";
import { calendarDateToUTCMillis } from "./calendar";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

export interface ReminderInput {
  title: string;
  date?: CalendarDate;
  time?: string;
  location?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

function parseTime(time: string): { hours: number; minutes: number } | undefined {
  const match = TIME_PATTERN.exec(time.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : undefined;
}

export type Momento = { dateTime: string; timeZone: string } | { date: string };

export interface EventoCalendario {
  id: string;
  summary: string;
  location?: string;
  start: Momento;
  end: Momento;
  reminders: { useDefault: true } | { useDefault: false; overrides: { method: "popup"; minutes: number }[] };
}

const AVISO_MINUTOS = 40;

/** O item tem data e, se tiver hora, ela está no formato HH:MM. */
export function podeAgendar({ date, time }: ReminderInput): boolean {
  if (!date) return false;
  return time === undefined || time === "" || parseTime(time) !== undefined;
}

/** `millis` (hora de parede guardada como UTC) como "AAAA-MM-DD". */
function dataIso(millis: number): string {
  const t = new Date(millis);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** `millis` (hora de parede guardada como UTC) como "AAAA-MM-DDTHH:MM:00", sem fuso. */
function dataHoraIso(millis: number): string {
  const t = new Date(millis);
  return `${dataIso(millis)}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:00`;
}

/** SHA-256 em hex: só 0-9a-f, que o Calendar aceita como id (base32hex). */
async function idDoEvento(chave: string): Promise<string> {
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave));
  return Array.from(new Uint8Array(resumo), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Corpo do `events.insert` para um item do roteiro, sem convidados (quem chama acrescenta).
 * O id vem do destino, da data, da hora e do título: o `activity.id` é posicional e muda
 * quando o roteiro é reordenado.
 * A hora do roteiro vai sem conversão: o evento fica nessa hora no fuso do aparelho de
 * quem toca (10:00 no roteiro = 10:00 na agenda).
 */
export async function eventoDoCalendario(
  input: ReminderInput & { slug: string },
  fuso: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): Promise<EventoCalendario | undefined> {
  const { slug, title, date, time, location } = input;
  if (!date || !podeAgendar(input)) return undefined;

  const inicioDoDia = calendarDateToUTCMillis(date);
  const hora = time ? parseTime(time) : undefined;
  const horaNormal = hora ? `${pad(hora.hours)}:${pad(hora.minutes)}` : "";
  const id = await idDoEvento(`${slug}|${dataIso(inicioDoDia)}|${horaNormal}|${title}`);
  const base = { id, summary: title, ...(location ? { location } : {}) };

  if (!hora) {
    return {
      ...base,
      start: { date: dataIso(inicioDoDia) },
      end: { date: dataIso(inicioDoDia + DAY_MS) },
      reminders: { useDefault: true },
    };
  }

  const inicio = inicioDoDia + (hora.hours * 60 + hora.minutes) * 60 * 1000;
  return {
    ...base,
    start: { dateTime: dataHoraIso(inicio), timeZone: fuso },
    end: { dateTime: dataHoraIso(inicio + HOUR_MS), timeZone: fuso },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: AVISO_MINUTOS }] },
  };
}
