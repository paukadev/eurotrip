import { firebaseConfig } from "./firebaseConfig";

export interface DriveConfig {
  clientId: string;
  pastaId: string;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;
}

export function lerDriveConfig(env: Record<string, unknown>): DriveConfig | null {
  const clientId = texto(env.VITE_GOOGLE_CLIENT_ID);
  const pastaId = texto(env.VITE_DRIVE_PASTA_ID);
  if (!clientId || !pastaId) return null;
  return { clientId, pastaId };
}

export const driveConfig = lerDriveConfig(import.meta.env);

/** A seção Documentos precisa do Firebase (login e registros) e do Drive (arquivos). */
export function documentosConfigurado(): boolean {
  return firebaseConfig !== null && driveConfig !== null;
}
