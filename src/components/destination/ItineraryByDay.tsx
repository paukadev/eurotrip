import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CalendarDate } from "../../data/calendar";
import { todayCalendarDate } from "../../data/calendar";
import { groupItineraryByDay } from "../../data/derive";
import { ouvirRoteiroExtra, roteiroConfigurado } from "../../data/roteiroExtra";
import { marcarComprado } from "../../data/translados";
import type { Activity, Stay } from "../../data/trip";
import { formatDate, isSameCalendarDate, weekdayShort } from "../dateFormat";
import { ItemStatusBadge } from "../ItemStatusBadge";
import { MapLinkButton } from "../MapLinkButton";
import { MoneyAmount } from "../MoneyAmount";
import { Toast, type MensagemToast } from "../Toast";
import { CalendarReminderButton, type Aviso } from "./CalendarReminderButton";
import { NovoRoteiro } from "./NovoRoteiro";
import { Glyph, activityKindGlyph } from "./glyphs";
import { useNaAgenda } from "./useNaAgenda";
import styles from "./ItineraryByDay.module.css";

/** Lit = a bought attraction; unlit = an attraction still pending; everything else neutral. */
function glyphTone(activity: Activity): string {
  if (activity.kind !== "atracao") return styles.glyphNeutral;
  if (activity.status === "comprado") return styles.glyphLit;
  if (activity.status === "pendente") return styles.glyphUnlit;
  return styles.glyphNeutral;
}

function ActivityRow({
  activity,
  city,
  slug,
  showDate,
  onCriado,
  naAgenda,
  editavel,
  onEditar,
}: {
  activity: Activity;
  city: string;
  slug: string;
  showDate?: boolean;
  onCriado: (texto: string) => void;
  naAgenda: boolean;
  /** Pendente vira botão que marca como comprado. */
  editavel: boolean;
  /** Tocar no texto abre o item no formulário, para edição. */
  onEditar?: (activity: Activity) => void;
}) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [comprando, setComprando] = useState(false);

  async function comprar() {
    setAviso(null);
    setComprando(true);
    try {
      await marcarComprado(activity.id);
      onCriado(`Roteiro comprado · ${activity.title}`);
    } catch {
      setAviso({ texto: "Não foi possível marcar como comprado. Tente de novo.", tom: "warn" });
      setComprando(false);
    }
  }
  const { glyph, label } = activityKindGlyph(activity.kind);
  const hasMeta = Boolean(activity.status || activity.value !== undefined || activity.mapUrl);

  return (
    <li className={styles.activity}>
      <span className={styles.bell}>
        <CalendarReminderButton
          activity={activity}
          slug={slug}
          location={city}
          onAviso={setAviso}
          onCriado={onCriado}
          naAgenda={naAgenda}
        />
      </span>
      <span className={styles.time}>{activity.time ?? ""}</span>
      <span className={`${styles.glyph} ${glyphTone(activity)}`} title={label}>
        <Glyph name={glyph} />
        <span className="sr-only">{label}: </span>
      </span>
      <span className={styles.title}>
        {showDate && activity.date && <span className={styles.date}>{formatDate(activity.date)}</span>}
        {onEditar && activity.ref ? (
          <button type="button" className={styles.editar} onClick={() => onEditar(activity)}>
            <span className="sr-only">Editar: </span>
            {activity.title}
          </button>
        ) : (
          activity.title
        )}
      </span>
      {hasMeta && (
        <span className={styles.meta}>
          {activity.status && (
            <ItemStatusBadge
              status={activity.status}
              onMarcar={editavel ? () => void comprar() : undefined}
              ocupado={comprando}
              nome={activity.title}
            />
          )}
          <MoneyAmount value={activity.value} currency={activity.currency} />
          <MapLinkButton url={activity.mapUrl} label={activity.title} />
        </span>
      )}
      {/* Região viva sempre montada: o leitor de tela só anuncia texto inserido numa região que já existia. */}
      <span role="status" className={`${styles.aviso} ${aviso?.tom === "warn" ? styles.avisoWarn : ""}`}>
        {aviso?.texto ?? ""}
      </span>
    </li>
  );
}

/** Itens incluídos pelo app (subcoleção `destinos/{slug}/roteiro`), em tempo real. Vazio sem Firebase ou com falha. */
function useRoteiroExtra(slug: string): Activity[] {
  const [extra, setExtra] = useState<{ slug: string; atividades: Activity[] }>({ slug, atividades: [] });

  useEffect(() => {
    if (!roteiroConfigurado()) return;
    return ouvirRoteiroExtra(
      slug,
      (atividades) => setExtra({ slug, atividades }),
      () => setExtra({ slug, atividades: [] }),
    );
  }, [slug]);

  return extra.slug === slug ? extra.atividades : [];
}

export function ItineraryByDay({ stay, today = todayCalendarDate() }: { stay: Stay; today?: CalendarDate }) {
  const extra = useRoteiroExtra(stay.slug);
  const completo = useMemo(
    () => (extra.length > 0 ? { ...stay, itinerary: [...stay.itinerary, ...extra] } : stay),
    [stay, extra],
  );
  const groups = groupItineraryByDay(completo);
  const dias = groups.filter((group) => !group.outOfRange && group.date).map((group) => group.date!);
  const [mensagem, setMensagem] = useState<MensagemToast | null>(null);
  const proximoId = useRef(0);
  const mostrar = useCallback((texto: string) => setMensagem({ id: ++proximoId.current, texto }), []);
  const fechar = useCallback(() => setMensagem(null), []);
  const naAgenda = useNaAgenda(completo.itinerary, stay.slug);

  const editavel = roteiroConfigurado() && Boolean(stay.docId);
  const [editando, setEditando] = useState<Activity | null>(null);
  const editar = useCallback((activity: Activity) => setEditando(activity), []);
  const fimEdicao = useCallback(() => setEditando(null), []);

  const novo = roteiroConfigurado() && (
    <NovoRoteiro
      // Nova chave a cada item tocado: o formulário recomeça preenchido com ele.
      key={`${stay.slug}:${editando?.id ?? "novo"}`}
      slug={stay.slug}
      docId={stay.docId}
      dias={dias}
      today={today}
      onSalvo={mostrar}
      edicao={editando ?? undefined}
      onFimEdicao={fimEdicao}
    />
  );

  if (groups.length === 0) {
    return (
      <section>
        <h2>Roteiro</h2>
        {novo}
        <p>Livre.</p>
        <Toast mensagem={mensagem} onFechar={fechar} />
      </section>
    );
  }

  return (
    <section>
      <h2>Roteiro</h2>
      {novo}
      {groups.map((group) => {
        const timed = group.activities.filter((activity) => activity.time);
        const untimed = group.activities.filter((activity) => !activity.time);
        const isToday = !group.outOfRange && isSameCalendarDate(group.date, today);
        const classes = [styles.day, group.outOfRange && styles.outOfRange, isToday && styles.today]
          .filter(Boolean)
          .join(" ");

        return (
          <div key={group.label} className={classes} aria-current={isToday ? "date" : undefined}>
            <h3 className={styles.dayHeader}>
              <span className={styles.tick} aria-hidden="true" />
              {group.date && !group.outOfRange ? (
                <span className={styles.dayLabel}>
                  <span className={styles.weekday}>{weekdayShort(group.date)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">, </span>
                  {group.label}
                </span>
              ) : (
                <span className={styles.dayLabel}>{group.label}</span>
              )}
              {isToday && <span className={styles.todayLabel}>hoje</span>}
              {group.activities.length > 0 && (
                <span className={styles.paradas}>
                  {group.activities.length} {group.activities.length === 1 ? "parada" : "paradas"}
                </span>
              )}
            </h3>
            {group.activities.length === 0 ? (
              <p className={styles.free}>Livre.</p>
            ) : (
              <>
                {timed.length > 0 && (
                  <ul className={styles.list}>
                    {timed.map((activity) => (
                      <ActivityRow key={activity.id} activity={activity} city={stay.name} slug={stay.slug} showDate={group.outOfRange} onCriado={mostrar} naAgenda={naAgenda.has(activity.id)} editavel={editavel} onEditar={editavel ? editar : undefined} />
                    ))}
                  </ul>
                )}
                {untimed.length > 0 && (
                  <>
                    <p className={styles.untimed}>Sem horário definido</p>
                    <ul className={styles.list}>
                      {untimed.map((activity) => (
                        <ActivityRow key={activity.id} activity={activity} city={stay.name} slug={stay.slug} showDate={group.outOfRange} onCriado={mostrar} naAgenda={naAgenda.has(activity.id)} editavel={editavel} onEditar={editavel ? editar : undefined} />
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </div>
        );
      })}
      <Toast mensagem={mensagem} onFechar={fechar} />
    </section>
  );
}
