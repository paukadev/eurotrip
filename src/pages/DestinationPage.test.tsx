import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HashRouter } from "react-router";
import { TripProvider } from "../app/TripProvider";
import { AppRoutes } from "../app/routes";

function stubFetch(body: string, status = 200) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

function renderApp() {
  return render(
    <HashRouter>
      <TripProvider>
        <AppRoutes />
      </TripProvider>
    </HashRouter>,
  );
}

const twoStayTrip = JSON.stringify({
  title: "Eurotrip",
  destinos: [
    { name: "Viena", slug: "viena-1", inicioData: "2026-12-15", fimData: "2026-12-16" },
    { name: "Viena", slug: "viena-2", inicioData: "2026-12-17", fimData: "2026-12-18" },
  ],
});

describe("DestinationPage", () => {
  it("IT-006: first stay has no 'anterior', last has no 'próximo'", async () => {
    stubFetch(twoStayTrip);
    window.location.hash = "#/destino/viena-1";
    renderApp();

    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("link", { name: /anterior/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /próximo/i })).toBeInTheDocument();
  });

  it("IT-006: last stay has no 'próximo'", async () => {
    stubFetch(twoStayTrip);
    window.location.hash = "#/destino/viena-2";
    renderApp();

    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("link", { name: /anterior/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /próximo/i })).not.toBeInTheDocument();
  });

  it("renders a map button for lodging and for itinerary activities that have 'mapa'", async () => {
    stubFetch(
      JSON.stringify({
        title: "Eurotrip",
        destinos: [
          {
            name: "Berlin",
            slug: "berlin-1",
            inicioData: "2026-12-30",
            fimData: "2027-01-02",
            hospedagens: [
              {
                nome: "Leonardo Hotel",
                mapa: "https://maps.google.com/?q=leonardo",
                checkin: "2026-12-30",
                checkout: "2027-01-02",
              },
            ],
            roteiro: [
              { data: "2026-12-30", titulo: "Portão de Brandemburgo", mapa: "https://maps.google.com/?q=tor" },
              { data: "2026-12-31", titulo: "Dia livre" },
            ],
          },
        ],
      }),
    );
    window.location.hash = "#/destino/berlin-1";
    renderApp();

    await screen.findByRole("heading", { level: 1 });
    const links = screen.getAllByRole("link", { name: /no mapa/i });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "https://maps.google.com/?q=leonardo");
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0]).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(links[1]).toHaveAttribute("href", "https://maps.google.com/?q=tor");
  });

  it("IT-010: mounting directly at /#/destino/viena-2 renders that stay without visiting home", async () => {
    stubFetch(twoStayTrip);
    window.location.hash = "#/destino/viena-2";
    renderApp();

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("Viena");
    expect(screen.getByRole("link", { name: /anterior/i })).toBeInTheDocument();
  });

  it("termina com a seção Documentos (sem configuração nos testes)", async () => {
    stubFetch(twoStayTrip);
    window.location.hash = "#/destino/viena-1";
    renderApp();

    const titulo = await screen.findByRole("heading", { name: "Documentos" });
    expect(titulo.closest("section")).toHaveTextContent("Documentos não configurados");
  });
});
