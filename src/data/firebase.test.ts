import { describe, expect, it } from "vitest";
import { db, lerConfig } from "./firebase";

const completo = {
  VITE_FIREBASE_API_KEY: "chave",
  VITE_FIREBASE_AUTH_DOMAIN: "eurotrip.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "eurotrip",
  VITE_FIREBASE_APP_ID: "1:123:web:abc",
};

describe("lerConfig", () => {
  it("monta a config quando as quatro variáveis existem", () => {
    expect(lerConfig(completo)).toEqual({
      apiKey: "chave",
      authDomain: "eurotrip.firebaseapp.com",
      projectId: "eurotrip",
      appId: "1:123:web:abc",
    });
  });

  it.each(Object.keys(completo))("devolve null sem %s", (chave) => {
    expect(lerConfig({ ...completo, [chave]: undefined })).toBeNull();
    expect(lerConfig({ ...completo, [chave]: "  " })).toBeNull();
  });
});

describe("db", () => {
  it("é null nos testes (variáveis zeradas no vite.config.ts)", () => {
    expect(db).toBeNull();
  });
});
