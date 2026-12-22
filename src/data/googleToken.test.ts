import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./driveConfig", () => ({ driveConfig: { clientId: "cid", pastaId: "pasta" } }));

import {
  ESCOPOS_GOOGLE,
  aceitarTokenDoLogin,
  definirDicaDeLogin,
  descartarToken,
  esquecerToken,
  obterToken,
  ouvirToken,
  tokenValido,
} from "./googleToken";

type Resposta = { access_token?: string; expires_in?: number; error?: string; scope?: string };
let respostas: Resposta[];
const pedidos: { prompt?: string; login_hint?: string }[] = [];
const initTokenClient = vi.fn();

beforeEach(() => {
  respostas = [];
  pedidos.length = 0;
  initTokenClient.mockClear();
  initTokenClient.mockImplementation((config: { callback: (r: Resposta) => void }) => ({
    requestAccessToken: (opcoes: { prompt?: string; login_hint?: string }) => {
      pedidos.push(opcoes);
      config.callback(respostas.shift() ?? { error: "sem resposta" });
    },
  }));
  (window as unknown as { google: unknown }).google = { accounts: { oauth2: { initTokenClient } } };
});

afterEach(() => {
  esquecerToken();
  vi.useRealTimers();
  delete (window as unknown as { google?: unknown }).google;
});

describe("obterToken", () => {
  it("pede os escopos do Drive e da agenda sem forçar a tela de consentimento", async () => {
    definirDicaDeLogin("ana@example.com");
    respostas.push({ access_token: "t1", expires_in: 3600 });
    await expect(obterToken()).resolves.toBe("t1");
    expect(initTokenClient).toHaveBeenCalledWith(expect.objectContaining({ client_id: "cid", scope: ESCOPOS_GOOGLE }));
    expect(ESCOPOS_GOOGLE).toBe(
      "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events",
    );
    // O Google só mostra o consentimento (e o aviso de app não verificado) quando ainda falta concedê-lo.
    expect(pedidos[0]).toEqual({ prompt: "", login_hint: "ana@example.com" });
  });

  it("usa o cache enquanto o token vale", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600 });
    await obterToken();
    await expect(obterToken()).resolves.toBe("t1");
    expect(pedidos).toHaveLength(1);
    expect(tokenValido()).toBe(true);
  });

  it("renova sem janela de consentimento depois de descartar, com a dica de login", async () => {
    definirDicaDeLogin("ana@example.com");
    respostas.push({ access_token: "t1", expires_in: 3600 }, { access_token: "t2", expires_in: 3600 });
    await obterToken();
    descartarToken();
    expect(tokenValido()).toBe(false);
    await expect(obterToken()).resolves.toBe("t2");
    expect(pedidos[1]).toEqual({ prompt: "", login_hint: "ana@example.com" });
  });

  it("reaproveita o pedido em andamento para chamadas simultâneas", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600 });
    const [a, b] = await Promise.all([obterToken(), obterToken()]);
    expect(a).toBe("t1");
    expect(b).toBe("t1");
    expect(initTokenClient).toHaveBeenCalledTimes(1);
    expect(pedidos).toHaveLength(1);
  });

  it("considera vencido a menos de 60 s do fim", async () => {
    vi.useFakeTimers();
    respostas.push({ access_token: "t1", expires_in: 100 });
    await obterToken();
    vi.advanceTimersByTime(41_000);
    expect(tokenValido()).toBe(false);
  });

  it("rejeita quando o Google devolve erro", async () => {
    respostas.push({ error: "access_denied" });
    await expect(obterToken()).rejects.toThrow("access_denied");
    expect(tokenValido()).toBe(false);
  });

  it("rejeita sem guardar o token quando o consentimento veio parcial", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600, scope: "https://www.googleapis.com/auth/drive" });
    await expect(obterToken()).rejects.toThrow("escopo_negado");
    expect(tokenValido()).toBe(false);
  });

  it("aceita quando o Google confirma os dois escopos", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600, scope: ESCOPOS_GOOGLE });
    await expect(obterToken()).resolves.toBe("t1");
    expect(tokenValido()).toBe(true);
  });
});

describe("aceitarTokenDoLogin", () => {
  const responder = (corpo: object, ok = true) =>
    vi.fn(async () => ({ ok, json: async () => corpo }) as Response) as unknown as typeof fetch;

  it("guarda o token do login quando o Google confirma os dois escopos", async () => {
    const fetcher = responder({ scope: `openid ${ESCOPOS_GOOGLE}`, expires_in: "3599" });
    expect(await aceitarTokenDoLogin("tok", fetcher)).toBe(true);
    expect(fetcher).toHaveBeenCalledWith("https://oauth2.googleapis.com/tokeninfo?access_token=tok");
    expect(tokenValido()).toBe(true);
    expect(await obterToken()).toBe("tok");
    expect(initTokenClient).not.toHaveBeenCalled();
  });

  it("não guarda token parcial, vencido ou que o Google não reconhece", async () => {
    expect(await aceitarTokenDoLogin("t", responder({ scope: ESCOPOS_GOOGLE.split(" ")[0], expires_in: 3599 }))).toBe(false);
    expect(await aceitarTokenDoLogin("t", responder({ scope: ESCOPOS_GOOGLE, expires_in: 0 }))).toBe(false);
    expect(await aceitarTokenDoLogin("t", responder({}, false))).toBe(false);
    expect(await aceitarTokenDoLogin("t", vi.fn(async () => { throw new Error("rede"); }) as unknown as typeof fetch)).toBe(false);
    expect(tokenValido()).toBe(false);
  });
});

describe("token na aba", () => {
  it("guarda na aba, avisa quem ouve e apaga ao esquecer", async () => {
    const ouvinte = vi.fn();
    const parar = ouvirToken(ouvinte);
    respostas.push({ access_token: "tok", expires_in: 3600 });
    await obterToken();
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem("eurotrip.tokenGoogle")!).token).toBe("tok");

    esquecerToken();
    expect(sessionStorage.getItem("eurotrip.tokenGoogle")).toBeNull();
    expect(ouvinte).toHaveBeenCalledTimes(1);
    parar();
  });

  it("depois de recarregar, usa o token da aba enquanto vale", async () => {
    sessionStorage.setItem("eurotrip.tokenGoogle", JSON.stringify({ token: "salvo", expiraEm: Date.now() + 3_600_000 }));
    vi.resetModules();
    const recarregado = await import("./googleToken");
    expect(recarregado.tokenValido()).toBe(true);
    expect(await recarregado.obterToken()).toBe("salvo");
    recarregado.esquecerToken();
  });

  it("depois de recarregar, ignora token vencido ou estragado", async () => {
    sessionStorage.setItem("eurotrip.tokenGoogle", JSON.stringify({ token: "velho", expiraEm: Date.now() + 30_000 }));
    vi.resetModules();
    expect((await import("./googleToken")).tokenValido()).toBe(false);
    sessionStorage.setItem("eurotrip.tokenGoogle", "{estragado");
    vi.resetModules();
    expect((await import("./googleToken")).tokenValido()).toBe(false);
    sessionStorage.clear();
  });
});
