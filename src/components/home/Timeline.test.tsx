import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { orderedStays } from "../../data/derive";
import { date, makeActivity, makeLodgingItem, makeStay } from "../../test/fixtures";
import { Timeline } from "./Timeline";

function renderTimeline(currentSlug?: string) {
  const stays = orderedStays([
    makeStay({
      slug: "berlin",
      name: "Berlin",
      startDate: date("2026-12-30"),
      endDate: date("2027-01-02"),
      lodging: [makeLodgingItem({ id: "l1", status: "pendente" })],
      itinerary: Array.from({ length: 6 }, (_, i) =>
        makeActivity({ id: `a${i}`, kind: "atracao", status: "pendente" }),
      ),
    }),
    makeStay({ slug: "praga", name: "Praga", startDate: date("2027-01-02"), endDate: date("2027-01-06") }),
  ]);
  return render(
    <MemoryRouter>
      <Timeline stays={stays} currentSlug={currentSlug} />
    </MemoryRouter>,
  );
}

describe("Timeline", () => {
  it("shows short dates with the full date in <time>, and nights", () => {
    renderTimeline();
    const berlin = screen.getByRole("link", { name: /berlin/i });
    expect(berlin).toHaveTextContent("Berlin — 30/12 – 02/01 · 3 noites");
    expect(berlin.querySelector("time")).toHaveAttribute("datetime", "2026-12-30");
  });

  it("caps pending dots at 5 plus '+N' and reads the full count", () => {
    renderTimeline();
    const berlin = screen.getByRole("link", { name: /7 itens em aberto/i });
    expect(berlin).toHaveTextContent("+2");
    expect(screen.getByRole("link", { name: /praga/i })).not.toHaveTextContent(/em aberto/);
  });

  it("marks only the current city during the trip", () => {
    renderTimeline("praga");
    expect(screen.getByRole("link", { name: /praga/i })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("link", { name: /berlin/i })).not.toHaveAttribute("aria-current");
  });
});
