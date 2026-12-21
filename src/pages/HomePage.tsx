import { Suspense, lazy } from "react";
import { todayCalendarDate } from "../data/calendar";
import { countdownState, currentStay, orderedStays, tripDuration, tripMilestone } from "../data/derive";
import { useTrip } from "../app/TripProvider";
import { CountdownBanner } from "../components/home/CountdownBanner";
import { Timeline } from "../components/home/Timeline";
import { ExchangeSection } from "../components/home/ExchangeSection";
import { ConsolidatedChecklist } from "../components/home/ConsolidatedChecklist";
import { GeneralItems } from "../components/home/GeneralItems";
import styles from "./HomePage.module.css";

const FinanceSection = lazy(() =>
  import("../components/home/FinanceSection").then((m) => ({ default: m.FinanceSection })),
);

export function HomePage() {
  const result = useTrip();
  if (!result.ok) return null;
  const { trip } = result;

  const today = todayCalendarDate();
  const ordered = orderedStays(trip.stays);
  const duration = tripDuration(trip.stays);
  const countdown = countdownState(trip, today);
  const milestone = tripMilestone(trip, today);
  const current = countdown.phase === "during" ? currentStay(trip.stays, today) : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>Roteiro de fim de ano</p>
        <h1>{trip.title}</h1>
        <CountdownBanner state={countdown} milestone={milestone} />
      </header>

      <Timeline stays={ordered} totalDuration={duration} currentSlug={current?.slug} />
      <ExchangeSection />
      <Suspense fallback={null}>
        <FinanceSection />
      </Suspense>
      <ConsolidatedChecklist trip={trip} />
      <GeneralItems items={trip.generalItems} />
    </div>
  );
}
