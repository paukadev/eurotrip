import { useEffect, useState } from "react";
import { eventoDoCalendario, podeAgendar, type EventoCalendario } from "../../data/calendarReminder";
import { documentosConfigurado } from "../../data/driveConfig";
import { idsNaAgenda } from "../../data/googleCalendarApi";
import { ouvirToken, tokenValido } from "../../data/googleToken";
import type { Activity } from "../../data/trip";

const diaDoEvento = (evento: EventoCalendario) =>
  "date" in evento.start ? evento.start.date : evento.start.dateTime.slice(0, 10);

/**
 * Ids dos itens do roteiro cujo evento já está na agenda de quem está logado, para o sino
 * já nascer aceso. Confere quando abre e a cada token novo; sem token válido não confere
 * (pedir um abriria a janela do Google sem toque). Falhas deixam os sinos apagados, sem aviso.
 */
export function useNaAgenda(activities: Activity[], slug: string): Set<string> {
  const [acesos, setAcesos] = useState<Set<string>>(() => new Set());
  // Chave em texto: o array pode mudar de referência a cada render sem mudar de conteúdo.
  const chave = activities.map((a) => `${a.id}|${a.date?.year}-${a.date?.month}-${a.date?.day}|${a.time ?? ""}|${a.title}`).join("\n");

  useEffect(() => {
    if (!documentosConfigurado()) return;
    let vivo = true;

    async function conferir() {
      if (!tokenValido()) return;
      try {
        const pares = await Promise.all(
          activities
            .filter((a) => podeAgendar({ title: a.title, date: a.date, time: a.time }))
            .map(async (a) => [a.id, await eventoDoCalendario({ slug, title: a.title, date: a.date, time: a.time })] as const),
        );
        const eventos = pares.filter((par): par is readonly [string, EventoCalendario] => par[1] !== undefined);
        if (eventos.length === 0) return;
        const dias = eventos.map(([, evento]) => diaDoEvento(evento)).sort();
        const ids = await idsNaAgenda(dias[0], dias[dias.length - 1]);
        if (vivo) setAcesos(new Set(eventos.filter(([, evento]) => ids.has(evento.id)).map(([id]) => id)));
      } catch {
        // sem acesso ou rede: os sinos ficam como estão
      }
    }

    void conferir();
    const parar = ouvirToken(() => void conferir());
    return () => {
      vivo = false;
      parar();
    };
    // `activities` entra pela `chave`, que muda só quando o conteúdo muda.
  }, [chave, slug]);

  return acesos;
}
