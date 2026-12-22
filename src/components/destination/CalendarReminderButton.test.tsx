import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as auth from "../../data/auth";
import * as autorizados from "../../data/autorizados";
import * as reminder from "../../data/calendarReminder";
import * as api from "../../data/googleCalendarApi";
import * as config from "../../data/driveConfig";
import * as token from "../../data/googleToken";
import type { EventoCalendario } from "../../data/calendarReminder";
import { date, makeActivity, makeStay } from "../../test/fixtures";
import { ItineraryByDay } from "./ItineraryByDay";

vi.mock("../../data/driveConfig", () => ({ documentosConfigurado: vi.fn(() => true) }));
vi.mock("../../data/auth", () => ({ usuarioAtual: vi.fn(), entrar: vi.fn() }));
vi.mock("../../data/googleToken", () => ({
  prepararToken: vi.fn(),
  tokenValido: vi.fn(() => true),
  obterToken: vi.fn(),
}));
vi.mock("../../data/autorizados", () => ({ lerAutorizados: vi.fn() }));
vi.mock("../../data/calendarReminder", async (original) => ({
  ...(await original<typeof import("../../data/calendarReminder")>()),
  eventoDoCalendario: vi.fn(),
}));
vi.mock("../../data/googleCalendarApi", async (original) => ({
  ...(await original<typeof import("../../data/googleCalendarApi")>()),
  criarLembrete: vi.fn(),
}));

const mAuth = vi.mocked(auth);
const mAutorizados = vi.mocked(autorizados);
const mReminder = vi.mocked(reminder);
const mApi = vi.mocked(api);
const mConfig = vi.mocked(config);
const mToken = vi.mocked(token);

const EVENTO = { id: "e1" } as EventoCalendario;
const stay = makeStay({
  slug: "praga",
  startDate: date("2027-01-03"),
  endDate: date("2027-01-03"),
  itinerary: [makeActivity({ id: "a1", date: date("2027-01-03"), time: "10:00", title: "Castelo" })],
});

const sino = () => screen.getByRole("button", { name: /lembrete de Castelo/i });
const renderizar = () => render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);
// O aviso da linha fica dentro da lista; o toast, fora dela.
const linha = () => within(screen.getAllByRole("list")[0]);
const toast = () => screen.getByRole("status", { name: "Notificações" });

beforeEach(() => {
  vi.clearAllMocks();
  mConfig.documentosConfigurado.mockReturnValue(true);
  mAuth.usuarioAtual.mockReturnValue({ email: "ana@example.com" });
  mToken.tokenValido.mockReturnValue(true);
  mReminder.eventoDoCalendario.mockResolvedValue(EVENTO);
  mAutorizados.lerAutorizados.mockResolvedValue(["ana@example.com", "bia@example.com"]);
  mApi.criarLembrete.mockResolvedValue("criado");
});

describe("CalendarReminderButton", () => {
  it("logado e com token: cria o lembrete e acende o sino", async () => {
    renderizar();
    expect(sino()).toHaveAccessibleName("Criar lembrete de Castelo na agenda");
    fireEvent.click(sino());

    await waitFor(() => expect(sino()).toHaveAccessibleName("Lembrete de Castelo criado na agenda"));
    expect(mReminder.eventoDoCalendario).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "praga", title: "Castelo", time: "10:00", location: stay.name }),
    );
    expect(mApi.criarLembrete).toHaveBeenCalledWith(EVENTO, ["ana@example.com", "bia@example.com"], "ana@example.com");
    expect(linha().getByRole("status")).toBeEmptyDOMElement();
  });

  it("lembrete criado: mostra o toast de sucesso com o item, o dia e a hora", async () => {
    renderizar();
    expect(toast()).toBeEmptyDOMElement();
    fireEvent.click(sino());

    await waitFor(() => expect(toast()).toHaveTextContent("Lembrete criado · Castelo, dom 03/01 10:00"));
  });

  it("evento que já existia: não mostra o toast", async () => {
    mApi.criarLembrete.mockResolvedValue("ja-existia");
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByText("Já está na sua agenda.")).toBeInTheDocument();
    expect(toast()).toBeEmptyDOMElement();
  });

  it("anônimo: o mesmo toque faz login e cria o lembrete", async () => {
    mAuth.usuarioAtual.mockReturnValueOnce(null);
    mAuth.entrar.mockResolvedValue(undefined);
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("button", { name: "Lembrete de Castelo criado na agenda" })).toBeInTheDocument();
    expect(mAuth.entrar).toHaveBeenCalledTimes(1);
    expect(mToken.obterToken).not.toHaveBeenCalled();
    expect(mApi.criarLembrete).toHaveBeenCalledWith(EVENTO, ["ana@example.com", "bia@example.com"], "ana@example.com");
  });

  it("login sem token guardado e janela do token bloqueada: pede outro toque", async () => {
    mAuth.usuarioAtual.mockReturnValueOnce(null);
    mAuth.entrar.mockResolvedValue(undefined);
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockRejectedValue(new Error("popup_failed_to_open"));
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Libere o acesso à agenda: toque no sino de novo.");
    expect(mApi.criarLembrete).not.toHaveBeenCalled();
  });

  it("login cancelado: volta ao normal sem mensagem", async () => {
    mAuth.usuarioAtual.mockReturnValue(null);
    mAuth.entrar.mockRejectedValue(Object.assign(new Error("x"), { code: "auth/popup-closed-by-user" }));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(mAuth.entrar).toHaveBeenCalled());
    expect(linha().getByRole("status")).toBeEmptyDOMElement();
    expect(sino()).not.toBeDisabled();
  });

  it("login com toque duplo: ignora o popup cancelado por outro pedido", async () => {
    mAuth.usuarioAtual.mockReturnValue(null);
    mAuth.entrar.mockRejectedValue(Object.assign(new Error("x"), { code: "auth/cancelled-popup-request" }));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(mAuth.entrar).toHaveBeenCalled());
    expect(linha().getByRole("status")).toBeEmptyDOMElement();
  });

  it("consentimento parcial na janela do token: pede para liberar de novo", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockRejectedValue(new Error("escopo_negado"));
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Libere o acesso à agenda: toque no sino de novo.");
  });

  it("API sem escopo da agenda: pede para liberar de novo", async () => {
    mApi.criarLembrete.mockRejectedValue(new api.ErroLembrete("sem-escopo", 403));
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Libere o acesso à agenda: toque no sino de novo.");
  });

  it("sem token: o mesmo toque libera a agenda e cria o lembrete", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockResolvedValue("t1");
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("button", { name: "Lembrete de Castelo criado na agenda" })).toBeInTheDocument();
    expect(mToken.obterToken).toHaveBeenCalledTimes(1);
    expect(mApi.criarLembrete).toHaveBeenCalledTimes(1);
  });

  it("janela do token fechada: volta ao normal sem mensagem", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockRejectedValue(new Error("popup_closed"));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(mToken.obterToken).toHaveBeenCalled());
    expect(linha().getByRole("status")).toBeEmptyDOMElement();
  });

  it("evento que já existia: acende e avisa", async () => {
    mApi.criarLembrete.mockResolvedValue("ja-existia");
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Já está na sua agenda.");
    expect(sino()).toHaveAccessibleName("Lembrete de Castelo criado na agenda");
  });

  it("conta fora da lista: avisa que não tem acesso", async () => {
    mAutorizados.lerAutorizados.mockRejectedValue(new api.ErroLembrete("sem-acesso"));
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Sua conta não tem acesso.");
    expect(mApi.criarLembrete).not.toHaveBeenCalled();
    expect(sino()).toHaveAccessibleName("Criar lembrete de Castelo na agenda");
  });

  it("erro da API: mensagem genérica", async () => {
    mApi.criarLembrete.mockRejectedValue(new api.ErroLembrete("falhou", 500));
    renderizar();
    fireEvent.click(sino());

    expect(await linha().findByRole("status")).toHaveTextContent("Não foi possível criar o lembrete. Tente de novo.");
  });

  it("fica ocupado enquanto cria", async () => {
    let concluir: (r: "criado") => void = () => {};
    mApi.criarLembrete.mockReturnValue(new Promise<"criado">((resolve) => (concluir = resolve)));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(sino()).toHaveAttribute("aria-busy", "true"));
    expect(sino()).toBeDisabled();
    concluir("criado");
    await waitFor(() => expect(sino()).not.toBeDisabled());
  });

  it("não aparece sem configuração nem para item sem data ou com hora em texto livre", () => {
    mConfig.documentosConfigurado.mockReturnValue(false);
    const { unmount } = renderizar();
    expect(screen.queryByRole("button", { name: /lembrete/ })).toBeNull();
    unmount();

    mConfig.documentosConfigurado.mockReturnValue(true);
    const livre = makeStay({
      startDate: date("2027-01-02"),
      endDate: date("2027-01-02"),
      itinerary: [makeActivity({ id: "f1", date: date("2027-01-02"), time: "06:23 → 10:21", title: "Trem" })],
    });
    render(<ItineraryByDay stay={livre} today={date("2026-12-21")} />);
    expect(screen.queryByRole("button", { name: /lembrete/ })).toBeNull();
  });

  it("carrega o script do Google ao montar", () => {
    renderizar();
    expect(mToken.prepararToken).toHaveBeenCalled();
  });
});
