import { describe, expect, it } from "vitest";
import { currentStay, pendingItemCount, stayArrival, tripMilestone } from "./derive";
import { date, makeActivity, makeLodgingItem, makeStay, makeTransferItem, makeTrip } from "../test/fixtures";

const berlin = makeStay({
  slug: "berlin",
  name: "Berlin",
  startDate: date("2026-12-30"),
  endDate: date("2027-01-02"),
  itinerary: [
    makeActivity({ id: "a1", date: date("2026-12-30"), time: "15:00", title: "Check-in no hotel" }),
    makeActivity({ id: "a2", date: date("2026-12-30"), time: "16:50", title: "Chegada em Berlin" }),
    makeActivity({ id: "a3", date: date("2026-12-31"), time: "09:00", title: "Passeio" }),
  ],
});
const praga = makeStay({
  slug: "praga",
  name: "Praga",
  startDate: date("2027-01-02"),
  endDate: date("2027-01-06"),
  itinerary: [makeActivity({ id: "p1", date: date("2027-01-02"), time: "14:30", title: "Praça" })],
});
const viena = makeStay({ slug: "viena", name: "Viena", startDate: date("2027-01-06"), endDate: date("2027-01-10") });
const trip = makeTrip({ stays: [praga, berlin, viena] });

describe("stayArrival", () => {
  it("prefers the 'Chegada…' item on the first day over earlier timed items", () => {
    expect(stayArrival(berlin)).toEqual({ slug: "berlin", name: "Berlin", date: date("2026-12-30"), time: "16:50" });
  });

  it("falls back to the earliest timed item on the first day", () => {
    expect(stayArrival(praga).time).toBe("14:30");
  });

  it("uses only the start date when the first day has no timed item", () => {
    expect(stayArrival(viena)).toEqual({ slug: "viena", name: "Viena", date: date("2027-01-06"), time: undefined });
  });

  it("ignores timed items on later days", () => {
    const stay = makeStay({
      startDate: date("2027-01-01"),
      itinerary: [makeActivity({ date: date("2027-01-02"), time: "08:00", title: "Chegada" })],
    });
    expect(stayArrival(stay)).toMatchObject({ date: date("2027-01-01"), time: undefined });
  });

  it("has no date when the stay has none", () => {
    expect(stayArrival(makeStay({ name: "X" })).date).toBeUndefined();
  });
});

describe("currentStay", () => {
  it("returns the stay containing today, the destination on a travel day", () => {
    expect(currentStay(trip.stays, date("2026-12-31"))?.slug).toBe("berlin");
    expect(currentStay(trip.stays, date("2027-01-02"))?.slug).toBe("praga");
  });

  it("returns undefined outside every stay", () => {
    expect(currentStay(trip.stays, date("2026-12-01"))).toBeUndefined();
  });
});

describe("tripMilestone", () => {
  it("before the trip: arrival in the first city", () => {
    expect(tripMilestone(trip, date("2026-12-21"))).toEqual({
      phase: "before",
      arrival: { slug: "berlin", name: "Berlin", date: date("2026-12-30"), time: "16:50" },
    });
  });

  it("during the trip: current city and arrival in the next one", () => {
    expect(tripMilestone(trip, date("2027-01-03"))).toEqual({
      phase: "during",
      current: { slug: "praga", name: "Praga" },
      next: { slug: "viena", name: "Viena", date: date("2027-01-06"), time: undefined },
    });
  });

  it("during the last city there is no next stop", () => {
    expect(tripMilestone(trip, date("2027-01-08"))).toMatchObject({ phase: "during", next: undefined });
  });

  it("after the trip or without dates: undefined", () => {
    expect(tripMilestone(trip, date("2027-02-01"))).toBeUndefined();
    expect(tripMilestone(makeTrip({ stays: [makeStay()] }), date("2027-02-01"))).toBeUndefined();
  });
});

describe("pendingItemCount", () => {
  it("counts only 'pendente' lodging, transfers and attractions", () => {
    const stay = makeStay({
      lodging: [makeLodgingItem({ id: "l1", status: "pendente" }), makeLodgingItem({ id: "l2", status: "comprado" })],
      transfer: [makeTransferItem({ id: "t1", status: "pendente" })],
      itinerary: [
        makeActivity({ id: "a1", kind: "atracao", status: "pendente" }),
        makeActivity({ id: "a2", kind: "atracao", status: "gratuito" }),
        makeActivity({ id: "a3", kind: "passeio" }),
      ],
    });
    expect(pendingItemCount(stay)).toBe(3);
  });
});
