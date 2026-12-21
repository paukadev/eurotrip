import { readFileSync } from "node:fs";
import { separarViagem, type ViagemJson } from "../src/data/viagemDocs.ts";
import { RawTripSchema } from "../src/data/schema.ts";
import { abrirBanco } from "./firebaseAdmin.ts";

const ARQUIVO = "public/viagem.json";
const forcar = process.argv.includes("--forcar");

const bruto: unknown = JSON.parse(readFileSync(ARQUIVO, "utf8"));
const validacao = RawTripSchema.safeParse(bruto);
if (!validacao.success) {
  console.error(`${ARQUIVO} inválido: ${validacao.error.issues[0]?.message}`);
  process.exit(1);
}
const json = bruto as ViagemJson;
const { info, destinos } = separarViagem(json);

const vistos = new Set<string>();
const repetidos = new Set<string>();
for (const { id } of destinos) {
  if (vistos.has(id)) repetidos.add(id);
  vistos.add(id);
}
if (repetidos.size > 0) {
  console.error(`Ids de destino repetidos: ${[...repetidos].join(", ")}`);
  process.exit(1);
}

const db = abrirBanco();
const [infoAtual, existentes] = await Promise.all([
  db.doc("viagem/info").get(),
  db.collection("destinos").get(),
]);

if ((infoAtual.exists || !existentes.empty) && !forcar) {
  console.error(
    "O banco já tem dados da viagem. Para sobrescrever, rode: npm run viagem:importar -- --forcar",
  );
  process.exit(1);
}

const ids = new Set(destinos.map((d) => d.id));
if (infoAtual.exists || !existentes.empty) {
  const removidos = existentes.docs.map((d) => d.id).filter((id) => !ids.has(id));
  console.log(`Destinos que serão apagados: ${removidos.length > 0 ? removidos.join(", ") : "nenhum"}.`);
  console.log("O arquivo substitui quaisquer edições feitas no Console.");
}
const lote = db.batch();
lote.set(db.doc("viagem/info"), info);
for (const { id, dados } of destinos) {
  lote.set(db.collection("destinos").doc(id), dados);
}
for (const docAtual of existentes.docs) {
  if (!ids.has(docAtual.id)) lote.delete(docAtual.ref);
}
await lote.commit();

console.log(`Importado: viagem/info e ${destinos.length} destinos (${[...ids].join(", ")}).`);
