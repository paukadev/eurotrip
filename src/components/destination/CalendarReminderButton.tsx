import { useEffect, useState } from "react";
import { entrar, usuarioAtual } from "../../data/auth";
import { lerAutorizados } from "../../data/autorizados";
import { eventoDoCalendario, podeAgendar } from "../../data/calendarReminder";
import { documentosConfigurado } from "../../data/driveConfig";
import { ErroLembrete, criarLembrete } from "../../data/googleCalendarApi";
import { obterToken, prepararToken, tokenValido } from "../../data/googleToken";
import type { Activity } from "../../data/trip";
import { formatWeekdayDayMonth } from "../dateFormat";
import { Glyph } from "./glyphs";
import styles from "./CalendarReminderButton.module.css";

export interface Aviso {
  texto: string;
  tom: "info" | "warn";
}

type Estado = "ocioso" | "trabalhando" | "aceso";

const LIBERAR: Aviso = { texto: "Libere o acesso à agenda: toque no sino de novo.", tom: "info" };
const FALHOU: Aviso = { texto: "Não foi possível criar o lembrete. Tente de novo.", tom: "info" };

/**
 * Sino que cria o lembrete do item na agenda de quem toca, convidando os outros
 * autorizados, com aviso 40 min antes. Tudo num toque: o login já pede a agenda, e o
 * evento é criado logo depois.
 */
export function CalendarReminderButton({
  activity,
  slug,
  location,
  onAviso,
  onCriado,
  naAgenda = false,
}: {
  activity: Activity;
  slug: string;
  location?: string;
  onAviso: (aviso: Aviso | null) => void;
  /** Recebe a confirmação para o toast, só quando o evento é novo. */
  onCriado?: (texto: string) => void;
  /** O evento já está na agenda (conferido ao abrir o roteiro): o sino nasce aceso. */
  naAgenda?: boolean;
}) {
  const [estado, setEstado] = useState<Estado>("ocioso");
  const visivel = documentosConfigurado() && podeAgendar({ title: activity.title, date: activity.date, time: activity.time });

  useEffect(() => {
    if (visivel) prepararToken();
  }, [visivel]);

  useEffect(() => {
    if (naAgenda) setEstado((atual) => (atual === "ocioso" ? "aceso" : atual));
  }, [naAgenda]);

  if (!visivel) return null;

  async function tocar() {
    onAviso(null);
    // Um toque faz tudo: login (que já libera a agenda), a janela do token se ainda faltar, e cria.
    if (!usuarioAtual()) {
      try {
        await entrar();
      } catch (erro) {
        const codigo = (erro as { code?: string }).code;
        if (codigo !== "auth/popup-closed-by-user" && codigo !== "auth/cancelled-popup-request") onAviso(FALHOU);
        return;
      }
    }
    const usuario = usuarioAtual();
    if (!usuario) {
      onAviso(FALHOU);
      return;
    }

    if (!tokenValido()) {
      try {
        await obterToken();
      } catch (erro) {
        const mensagem = (erro as Error).message;
        // Janela bloqueada (fora do gesto, depois do login) ou escopo desmarcado: o próximo toque resolve.
        if (mensagem === "escopo_negado" || mensagem === "popup_failed_to_open") onAviso(LIBERAR);
        else if (mensagem !== "popup_closed") onAviso(FALHOU);
        return;
      }
    }

    // Um segundo toque num sino aceso que falhe deve deixá-lo aceso.
    const voltar: Estado = estado === "aceso" ? "aceso" : "ocioso";
    setEstado("trabalhando");
    try {
      const evento = await eventoDoCalendario({
        slug,
        title: activity.title,
        date: activity.date,
        time: activity.time,
        location,
      });
      if (!evento) {
        setEstado(voltar);
        return;
      }
      const convidados = await lerAutorizados();
      const resultado = await criarLembrete(evento, convidados, usuario.email);
      setEstado("aceso");
      if (resultado === "ja-existia") onAviso({ texto: "Já está na sua agenda.", tom: "info" });
      else onCriado?.(textoCriado(activity));
    } catch (erro) {
      setEstado(voltar);
      const semAcesso = erro instanceof ErroLembrete && erro.motivo === "sem-acesso";
      const semEscopo = erro instanceof ErroLembrete && erro.motivo === "sem-escopo";
      onAviso(semAcesso ? { texto: "Sua conta não tem acesso.", tom: "warn" } : semEscopo ? LIBERAR : FALHOU);
    }
  }

  const aceso = estado === "aceso";
  const label = aceso ? `Lembrete de ${activity.title} criado na agenda` : `Criar lembrete de ${activity.title} na agenda`;
  return (
    <button
      type="button"
      className={`${styles.bell} ${aceso ? styles.aceso : ""} ${estado === "trabalhando" ? styles.trabalhando : ""}`}
      aria-label={label}
      title={label}
      aria-busy={estado === "trabalhando" ? true : undefined}
      disabled={estado === "trabalhando"}
      onClick={() => void tocar()}
    >
      <Glyph name="bell" />
    </button>
  );
}

/** "Lembrete criado · Castelo, dom 03/01 10:00" — sem a hora quando o item não tem horário. */
function textoCriado(activity: Activity): string {
  const quando = [formatWeekdayDayMonth(activity.date), activity.time].filter(Boolean).join(" ");
  return `Lembrete criado · ${activity.title}, ${quando}`;
}
