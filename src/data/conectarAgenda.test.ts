import { beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "./auth";
import * as token from "./googleToken";
import { conectarAgenda, erroDeRede } from "./conectarAgenda";

vi.mock("./auth", () => ({ usuarioAtual: vi.fn(), entrar: vi.fn() }));
vi.mock("./googleToken", () => ({
  ERRO_SCRIPT_GIS: "Não foi possível carregar o login do Google.",
  obterToken: vi.fn(),
  tokenValido: vi.fn(),
}));

const mAuth = vi.mocked(auth);
const mToken = vi.mocked(token);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

describe("conectarAgenda", () => {
  it("anônimo: faz login, que já traz o token", async () => {
    mAuth.usuarioAtual.mockReturnValueOnce(null).mockReturnValue({ email: "ana@example.com" });
    mToken.tokenValido.mockReturnValue(true);
    await conectarAgenda();
    expect(mAuth.entrar).toHaveBeenCalledTimes(1);
    expect(mToken.obterToken).not.toHaveBeenCalled();
  });

  it("logado sem token: abre só a janela do Google", async () => {
    mAuth.usuarioAtual.mockReturnValue({ email: "ana@example.com" });
    mToken.tokenValido.mockReturnValue(false);
    await conectarAgenda();
    expect(mAuth.entrar).not.toHaveBeenCalled();
    expect(mToken.obterToken).toHaveBeenCalledTimes(1);
  });

  it("login sem usuário no fim: falha", async () => {
    mAuth.usuarioAtual.mockReturnValue(null);
    await expect(conectarAgenda()).rejects.toThrow("sem_usuario");
  });
});

describe("erroDeRede", () => {
  it("reconhece as falhas de internet", () => {
    expect(erroDeRede(Object.assign(new Error("x"), { code: "auth/network-request-failed" }))).toBe(true);
    expect(erroDeRede(new Error("Não foi possível carregar o login do Google."))).toBe(true);
    expect(erroDeRede(new TypeError("Failed to fetch"))).toBe(true);
    expect(erroDeRede(new Error("popup_closed"))).toBe(false);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(erroDeRede(new Error("popup_closed"))).toBe(true);
  });
});
