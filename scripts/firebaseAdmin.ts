import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export function abrirBanco(): Firestore {
  const caminho = process.env.FIREBASE_SERVICE_ACCOUNT ?? "firebase-admin.local.json";
  let conta: Record<string, string>;
  try {
    conta = JSON.parse(readFileSync(caminho, "utf8"));
  } catch {
    console.error(
      `Chave de conta de serviço não encontrada em "${caminho}". Veja "Viagem no Firestore" no README.`,
    );
    process.exit(1);
  }
  const app = initializeApp({ credential: cert(conta) });
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}
