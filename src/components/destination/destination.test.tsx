import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { date, makeActivity, makeStay, makeTransferItem } from "../../test/fixtures";
import { ItineraryByDay } from "./ItineraryByDay";
import { StayNav } from "./StayNav";
import { TransferSection } from "./TransferSection";

describe("ItineraryByDay", () => {
  const stay = makeStay({
    startDate: date("2027-01-02"),
    endDate: date("2027-01-03"),
    itinerary: [
      makeActivity({ id: "a1", date: date("2027-01-02"), time: "09:00", title: "Trem", kind: "viagem" }),
      makeActivity({
        id: "a2",
        date: date("2027-01-03"),
        time: "10:00",
        title: "Castelo",
        kind: "atracao",
        status: "comprado",
      }),
    ],
  });

  it("labels each day with the weekday and date", () => {
    render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
    expect(screen.getByRole("heading", { level: 3, name: /sáb.*02\/01/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: /dom.*03\/01/ })).toBeInTheDocument();
  });

  it("lights up only today's day group", () => {
    const { container } = render(<ItineraryByDay stay={stay} today={date("2027-01-03")} />);
    const current = container.querySelectorAll('[aria-current="date"]');
    expect(current).toHaveLength(1);
    expect(within(current[0] as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent(/03\/01.*hoje/);
  });

  it("lights nothing before the trip starts", () => {
    const { container } = render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
    expect(container.querySelector('[aria-current="date"]')).toBeNull();
  });

  it("gives each activity glyph a spoken kind label", () => {
    render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
    expect(screen.getByTitle("Deslocamento")).toBeInTheDocument();
    expect(screen.getByTitle("Atração")).toBeInTheDocument();
  });

  it("offers a bell that opens Google Calendar at the activity's day and time", () => {
    render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
    const bell = screen.getByRole("link", { name: "Criar lembrete de Castelo no Google Agenda" });
    expect(bell).toHaveAttribute("target", "_blank");
    const url = new URL(bell.getAttribute("href")!);
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20270103T100000/20270103T110000");
    expect(url.searchParams.get("location")).toBe(stay.name);
  });

  it("shows no bell for an activity it cannot place on the calendar", () => {
    const freeForm = makeStay({
      startDate: date("2027-01-02"),
      endDate: date("2027-01-02"),
      itinerary: [makeActivity({ id: "f1", date: date("2027-01-02"), time: "06:23 → 10:21", title: "Trem" })],
    });
    render(<ItineraryByDay stay={freeForm} today={date("2026-12-21")} />);
    expect(screen.queryByRole("link", { name: /Criar lembrete/ })).toBeNull();
  });

  describe("on a phone", () => {
    afterEach(() => vi.restoreAllMocks());

    const useUserAgent = (ua: string) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);

    it("sends the Android bell to Google Calendar, which the Google Calendar app picks up", () => {
      useUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36");
      render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
      const bell = screen.getByRole("link", { name: "Criar lembrete de Castelo no Google Agenda" });
      const url = new URL(bell.getAttribute("href")!);
      expect(url.hostname).toBe("calendar.google.com");
      expect(url.searchParams.get("dates")).toBe("20270103T100000/20270103T110000");
    });

    it("hands the iPhone bell a calendar file for the Calendar app, in the same tab", () => {
      useUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile/15E148 Safari/604.1");
      render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
      const bell = screen.getByRole("link", { name: "Criar lembrete de Castelo na agenda" });
      expect(bell.getAttribute("href")).toMatch(/^data:text\/calendar;/);
      expect(bell).not.toHaveAttribute("target");
    });
  });
});

describe("TransferSection", () => {
  it("shows the route from the stay to the arrival city and keeps the 'translado para' wording for assistive tech", () => {
    render(
      <TransferSection
        from="Praga"
        transfer={[makeTransferItem({ arrival: "Pilsen", mode: "trem", time: "05/01 08:35 → 09:57 · RJ 251" })]}
      />,
    );
    const item = screen.getByRole("listitem");
    expect(item).toHaveTextContent(/Praga.*→.*Pilsen/);
    expect(item).toHaveTextContent(/translado de praga.*para pilsen/i);
    expect(screen.getByText("05/01 08:35 → 09:57")).toBeInTheDocument();
    expect(screen.getByText("RJ 251")).toBeInTheDocument();
  });
});

describe("StayNav", () => {
  it("names the neighbouring cities next to Anterior/Próximo", () => {
    render(
      <MemoryRouter>
        <StayNav
          info={{
            slug: "praga",
            name: "Praga",
            inconsistentDates: false,
            hasPrev: true,
            hasNext: true,
            prevSlug: "berlin",
            nextSlug: "viena",
            prevName: "Berlin",
            nextName: "Viena",
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /anterior.*berlin/i })).toHaveAttribute("href", "/destino/berlin");
    expect(screen.getByRole("link", { name: /próximo.*viena/i })).toHaveAttribute("href", "/destino/viena");
  });
});
