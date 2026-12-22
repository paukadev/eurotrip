import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as conexao from "../../data/conectarAgenda";
import * as config from "../../data/driveConfig";
import * as token from "../../data/googleToken";
import { AgendaBar } from "./AgendaBar";

vi.mock("../../data/driveConfig", () => ({ documentosConfigurado: vi.fn(() => true) }));
vi.mock("../../data/googleToken", () => ({
  ERRO_SCRIPT_GIS: "Não foi possível carregar o login do Google.",
  prepararToken: vi.fn(),
  tokenValido: vi.fn(() => false),
  ouvirToken: vi.fn(() => () => {}),
}));
vi.mock("../../data/conectarAgenda", async (original) => ({
  ...(await original<typeof import("../../data/conectarAgenda")>()),
  conectarAgenda: vi.fn(),
}));

const mConexao = vi.mocked(conexao);
const mConfig = vi.mocked(config);
const mToken = vi.mocked(token);

const barra = () => screen.queryByRole("complementary", { name: "Agenda Google" });
const conectar = () => screen.getByRole("button", { name: "Conectar agenda" });

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  mConfig.documentosConfigurado.mockReturnValue(true);
  mToken.tokenValido.mockReturnValue(false);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AgendaBar", () => {
  it("sem sessão da agenda: pede para conectar", () => {
    render(<AgendaBar />);
    expect(barra()).toHaveTextContent("Agenda desconectada");
    expect(conectar()).toBeEnabled();
    expect(mToken.prepararToken).toHaveBeenCalled();
  });

  it("com sessão, sem configuração ou sem internet: não aparece", () => {
    mToken.tokenValido.mockReturnValue(true);
    const { unmount } = render(<AgendaBar />);
    expect(barra()).toBeNull();
    unmount();

    mToken.tokenValido.mockReturnValue(false);
    mConfig.documentosConfigurado.mockReturnValue(false);
    render(<AgendaBar />).unmount();
    expect(barra()).toBeNull();

    mConfig.documentosConfigurado.mockReturnValue(true);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<AgendaBar />);
    expect(barra()).toBeNull();
  });

  it("conectar: abre a sessão e some", async () => {
    mConexao.conectarAgenda.mockImplementation(async () => {
      mToken.tokenValido.mockReturnValue(true);
    });
    render(<AgendaBar />);
    fireEvent.click(conectar());

    await waitFor(() => expect(barra()).toBeNull());
    expect(mConexao.conectarAgenda).toHaveBeenCalledTimes(1);
  });

  it("janela fechada: a barra fica para tentar de novo", async () => {
    mConexao.conectarAgenda.mockRejectedValue(new Error("popup_closed"));
    render(<AgendaBar />);
    fireEvent.click(conectar());

    await waitFor(() => expect(conectar()).toBeEnabled());
    expect(barra()).not.toBeNull();
  });

  it("falha de rede ao conectar: some e deixa o conteúdo", async () => {
    mConexao.conectarAgenda.mockRejectedValue(Object.assign(new Error("x"), { code: "auth/network-request-failed" }));
    render(<AgendaBar />);
    fireEvent.click(conectar());

    await waitFor(() => expect(barra()).toBeNull());
  });

  it("agora não: some até fechar a aba", () => {
    const { unmount } = render(<AgendaBar />);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(barra()).toBeNull();
    unmount();

    render(<AgendaBar />);
    expect(barra()).toBeNull();
  });

  it("token novo vindo de outro lugar (sino, Documentos): some", () => {
    render(<AgendaBar />);
    const avisar = mToken.ouvirToken.mock.calls[0][0] as () => void;
    act(() => avisar());
    expect(barra()).toBeNull();
  });

  it("perdeu a internet com a barra aberta: some", () => {
    render(<AgendaBar />);
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(barra()).toBeNull();
  });
});
