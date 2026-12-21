import { writeFileSync } from "node:fs";
import { montarViagem, type DestinoDoc, type InfoDoc } from "../src/data/viagemDocs.ts";
import { abrirBanco } from "./firebaseAdmin.ts";

const ARQUIVO = "public/viagem.json";

const db = abrirBanco();
const [info, destinos] = await Promise.all([
  db.doc("viagem/info").get(),
  db.collection("destinos").get(),
]);

if (!info.exists && destinos.empty) {
  console.error("O banco está vazio; nada a exportar. Rode antes: npm run viagem:importar");
  process.exit(1);
}

const json = montarViagem(
  info.exists ? (info.data() as InfoDoc) : undefined,
  destinos.docs.map((d) => d.data() as DestinoDoc),
);
writeFileSync(ARQUIVO, JSON.stringify(json, null, 2) + "\n", "utf8");

console.log(`Backup gravado em ${ARQUIVO} (${destinos.size} destinos). Confira com git diff.`);
