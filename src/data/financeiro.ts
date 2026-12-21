import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Gasto, NovoGasto } from "./acerto";

const COLECAO = "financeiro";

function exigirDb() {
  if (!db) throw new Error("Financeiro não configurado.");
  return db;
}

export function financeiroConfigurado(): boolean {
  return db !== null;
}

export function ouvirGastos(onDados: (gastos: Gasto[]) => void, onErro: (erro: Error) => void): () => void {
  if (!db) {
    onErro(new Error("Financeiro não configurado."));
    return () => {};
  }
  const consulta = query(collection(db, COLECAO), orderBy("criadoEm", "desc"));
  return onSnapshot(
    consulta,
    (snapshot) => {
      onDados(
        snapshot.docs.map((documento) => {
          // "estimate" dá uma data local ao lançamento recém-criado, antes da confirmação do servidor.
          const dados = documento.data({ serverTimestamps: "estimate" });
          const criadoEm = dados.criadoEm as Timestamp | null | undefined;
          return {
            id: documento.id,
            casal: String(dados.casal ?? ""),
            valor: Number(dados.valor ?? 0),
            descricao: String(dados.descricao ?? ""),
            criadoEm: criadoEm ? criadoEm.toDate() : null,
          };
        }),
      );
    },
    onErro,
  );
}

export async function incluirGasto(novo: NovoGasto): Promise<void> {
  await addDoc(collection(exigirDb(), COLECAO), {
    casal: novo.casal,
    valor: novo.valor,
    descricao: novo.descricao,
    criadoEm: serverTimestamp(),
  });
}

export async function excluirGasto(id: string): Promise<void> {
  await deleteDoc(doc(exigirDb(), COLECAO, id));
}
