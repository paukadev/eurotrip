import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { date } from "../../test/fixtures";
import { CountdownBanner } from "./CountdownBanner";

describe("CountdownBanner", () => {
  it("before the trip: days left and the arrival in the first city", () => {
    render(
      <CountdownBanner
        state={{ phase: "before", days: 9 }}
        milestone={{ phase: "before", arrival: { slug: "berlin", name: "Berlin", date: date("2026-12-30"), time: "16:50" } }}
      />,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Faltam 9 dias");
    expect(status).toHaveTextContent("chegada em Berlin qua 30/12 16:50");
    expect(status.querySelector("time")).toHaveAttribute("datetime", "2026-12-30T16:50");
  });

  it("during the trip: current city and next stop", () => {
    render(
      <CountdownBanner
        state={{ phase: "during", dayN: 5, total: 21 }}
        milestone={{
          phase: "during",
          current: { slug: "praga", name: "Praga" },
          next: { slug: "viena", name: "Viena", date: date("2027-01-06") },
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Dia 5 de 21 em Praga · próxima parada Viena qua 06/01");
  });

  it("after the trip: unchanged message, no milestone", () => {
    render(<CountdownBanner state={{ phase: "after" }} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^Viagem concluída$/);
  });
});
