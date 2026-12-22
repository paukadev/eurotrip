import { describe, expect, it } from "vitest";
import { documentosConfigurado, driveConfig, lerDriveConfig } from "./driveConfig";

describe("lerDriveConfig", () => {
  it("monta a config com as duas variáveis, sem espaços nas pontas", () => {
    expect(lerDriveConfig({ VITE_GOOGLE_CLIENT_ID: " cid ", VITE_DRIVE_PASTA_ID: "pasta" })).toEqual({
      clientId: "cid",
      pastaId: "pasta",
    });
  });

  it.each(["VITE_GOOGLE_CLIENT_ID", "VITE_DRIVE_PASTA_ID"])("devolve null sem %s", (chave) => {
    const completo = { VITE_GOOGLE_CLIENT_ID: "cid", VITE_DRIVE_PASTA_ID: "pasta" };
    expect(lerDriveConfig({ ...completo, [chave]: undefined })).toBeNull();
    expect(lerDriveConfig({ ...completo, [chave]: "  " })).toBeNull();
  });
});

describe("documentosConfigurado", () => {
  it("é falso nos testes (variáveis zeradas no vite.config.ts)", () => {
    expect(driveConfig).toBeNull();
    expect(documentosConfigurado()).toBe(false);
  });
});
