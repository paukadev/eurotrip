import type { CountdownState, StayArrival, TripMilestone } from "../../data/derive";
import { formatWeekdayDayMonth, isoDate } from "../dateFormat";
import styles from "./CountdownBanner.module.css";

export function CountdownBanner({ state, milestone }: { state: CountdownState; milestone?: TripMilestone }) {
  const text = describe(state);
  if (!text) return null;
  const hasDetail = milestone && (milestone.phase === "before" || milestone.current || milestone.next);
  const detail = hasDetail ? <Milestone milestone={milestone} /> : null;
  return (
    <div className={styles.banner} role="status">
      <span className={styles.lead}>{text}</span>
      {detail && (
        <>
          {" "}
          <span className={styles.detail}>{detail}</span>
        </>
      )}
    </div>
  );
}

function Milestone({ milestone }: { milestone: TripMilestone }) {
  if (milestone.phase === "before") {
    return <Arrival prefix="chegada em" arrival={milestone.arrival} />;
  }
  const { current, next } = milestone;
  return (
    <>
      {current && <>em {current.name}</>}
      {current && next && <span className={styles.sep}> · </span>}
      {next && <Arrival prefix="próxima parada" arrival={next} />}
    </>
  );
}

/** "chegada em Berlin qua 30/12 16:50" — the time only when the itinerary has one. */
function Arrival({ prefix, arrival }: { prefix: string; arrival: StayArrival }) {
  return (
    <>
      {prefix} {arrival.name}
      {arrival.date && (
        <>
          {" "}
          <time className={styles.when} dateTime={dateTimeOf(arrival)}>
            {formatWeekdayDayMonth(arrival.date)}
            {arrival.time ? ` ${arrival.time}` : ""}
          </time>
        </>
      )}
    </>
  );
}

function describe(state: CountdownState): string | null {
  switch (state.phase) {
    case "before":
      return state.days === 0 ? "Começa hoje" : `Faltam ${state.days} dias`;
    case "during":
      return `Dia ${state.dayN} de ${state.total}`;
    case "after":
      return "Viagem concluída";
    case "unknown":
      return "Sem datas definidas";
    default:
      return null;
  }
}

function dateTimeOf(arrival: StayArrival): string | undefined {
  if (!arrival.date) return undefined;
  const day = isoDate(arrival.date);
  return arrival.time && /^\d{2}:\d{2}$/.test(arrival.time) ? `${day}T${arrival.time}` : day;
}
