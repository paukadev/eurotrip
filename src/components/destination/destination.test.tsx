import { describe, expect, it } from "vitest";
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
});

describe("TransferSection", () => {
  it("shows the route from the stay to the arrival city and keeps the 'translado para' wording for assistive tech", () => {
    render(
      <TransferSection
        from="Praga"
        transfer={[makeTransferItem({ arrival: "Pilsen", mode: "trem", time: "05/01 08:35 → 09:57 · RJ 251" })]}
      />,
    );
    const item = screen.getAllByRole("listitem")[0];
    expect(item).toHaveTextContent(/Praga.*→.*Pilsen/);
    expect(item).toHaveTextContent(/translado de praga.*para pilsen/i);
    expect(screen.getByText("Partida · 05/01").nextElementSibling).toHaveTextContent("08:35");
    expect(screen.getByText("Chegada").nextElementSibling).toHaveTextContent("09:57");
    expect(item).toHaveTextContent("duração 1h22");
    expect(within(screen.getByRole("list", { name: "Detalhes" })).getByText("RJ 251")).toBeInTheDocument();
  });

  it("keeps a schedule in another shape as plain text", () => {
    render(<TransferSection from="Praga" transfer={[makeTransferItem({ arrival: "Pilsen", time: "manhã, a confirmar" })]} />);
    expect(screen.getByText("manhã, a confirmar")).toBeInTheDocument();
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
