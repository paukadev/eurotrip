import { beforeEach, describe, expect, it, vi } from "vitest";

type Callback = (user: { email: string | null } | null) => void;

const estado = vi.hoisted(() => ({
  callback: null as null | ((user: { email: string | null } | null) => void),
  auth: {} as { currentUser?: { email: string | null } | null },
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: vi.fn(),
  getAuth: vi.fn(() => estado.auth),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn((_auth: unknown, cb: Callback) => {
    estado.callback = cb;
    return () => {};
  }),
}));
vi.mock("./firebase", () => ({ app: {} }));
vi.mock("./googleToken", () => ({ esquecerToken: vi.fn(), definirDicaDeLogin: vi.fn() }));

import { ouvirUsuario, usuarioAtual } from "./auth";
import * as token from "./googleToken";

const mToken = vi.mocked(token);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ouvirUsuario", () => {
  it("esquece o token do Drive quando a conta muda ou sai", () => {
    const cb = vi.fn();
    ouvirUsuario(cb);
    const emitir = estado.callback!;

    emitir({ email: "a@example.com" });
    expect(mToken.definirDicaDeLogin).toHaveBeenLastCalledWith("a@example.com");
    mToken.esquecerToken.mockClear();

    emitir({ email: "a@example.com" });
    expect(mToken.esquecerToken).not.toHaveBeenCalled();

    emitir({ email: "b@example.com" });
    expect(mToken.esquecerToken).toHaveBeenCalledTimes(1);
    expect(mToken.definirDicaDeLogin).toHaveBeenLastCalledWith("b@example.com");
    expect(cb).toHaveBeenLastCalledWith({ email: "b@example.com" });

    emitir(null);
    expect(mToken.esquecerToken).toHaveBeenCalledTimes(2);
    expect(cb).toHaveBeenLastCalledWith(null);
  });
});

describe("usuarioAtual", () => {
  it("lê o usuário logado agora, sem abrir listener", () => {
    estado.auth = { currentUser: { email: "ana@example.com" } };
    expect(usuarioAtual()).toEqual({ email: "ana@example.com" });
    estado.auth = { currentUser: null };
    expect(usuarioAtual()).toBeNull();
  });
});
