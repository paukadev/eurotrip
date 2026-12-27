import { arrayUnion, collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Trip } from "./trip";

/** Mesmos valores de `modo` do viagem.json (sem acento; o glifo normaliza). */
export const MODOS_TRANSLADO = ["trem", "onibus", "voo", "carro", "barco", "outro"] as const;
export type ModoTranslado = (typeof MODOS_TRANSLADO)[number];

export const MOEDAS_TRANSLADO = ["EUR", "CZK", "HUF", "PLN", "BRL"] as const;

/** Uma ponta do trecho, como fica no banco. Campos sem valor vão como "". */
export interface PontaTranslado {
  cidade: string;
  estacao: string;
  /** "AAAA-MM-DD", ou "" */
  dia: string;
  /** "HH:MM", ou "" */
  horario: string;
}

export interface NovoTranslado {
  modo: ModoTranslado;
  origem: PontaTranslado;
  destino: PontaTranslado;
  valor?: number;
  moeda?: string;
}

/** Ids dos itens marcados como comprados pelo app (coleção `compras`). */
export interface ExtrasViagem {
  comprados: Set<string>;
}

export const SEM_EXTRAS: ExtrasViagem = { comprados: new Set() };

export const LIMITE_LOCAL = 80;

function exigirDb() {
  if (!db) throw new Error("Firebase não configurado.");
  return db;
}

export function transladosConfigurado(): boolean {
  return db !== null;
}

/** Assina `compras`. Uma falha vira "sem extras": a viagem continua aparecendo. */
export function ouvirExtras(onDados: (extras: ExtrasViagem) => void): () => void {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, "compras"),
    (snap) =>
      onDados({ comprados: new Set(snap.docs.filter((d) => d.data().status === "comprado").map((d) => d.id)) }),
    () => onDados(SEM_EXTRAS),
  );
}

/**
 * Acrescenta o translado à lista `translados` do documento do destino, no mesmo formato do
 * viagem.json. A assinatura da viagem traz o item de volta, pendente, em tempo real.
 */
export async function incluirTranslado(docId: string, novo: NovoTranslado): Promise<void> {
  await updateDoc(doc(exigirDb(), "destinos", docId), {
    translados: arrayUnion({
      modo: novo.modo,
      origem: ponta(novo.origem),
      destino: ponta(novo.destino),
      status: "pendente",
      ...(novo.valor !== undefined ? { valor: novo.valor, moeda: novo.moeda ?? "EUR" } : {}),
    }),
  });
}

/** Sempre as quatro chaves, nesta ordem, para o documento ficar previsível. */
function ponta(p: PontaTranslado): PontaTranslado {
  return { cidade: p.cidade, estacao: p.estacao, dia: p.dia, horario: p.horario };
}

/** Marca um item como comprado. O id do documento é o id do item (`berlin-translado-0`). */
export async function marcarComprado(itemId: string): Promise<void> {
  await setDoc(doc(exigirDb(), "compras", itemId), { status: "comprado", criadoEm: serverTimestamp() });
}

/** Acende os translados e itens do roteiro marcados como comprados. */
export function aplicarExtras(trip: Trip, extras: ExtrasViagem): Trip {
  if (extras.comprados.size === 0) return trip;
  const acender = <T extends { id: string; status?: string }>(item: T): T =>
    item.status === "pendente" && extras.comprados.has(item.id) ? { ...item, status: "comprado" } : item;
  return {
    ...trip,
    stays: trip.stays.map((stay) => ({
      ...stay,
      transfer: stay.transfer.map(acender),
      itinerary: stay.itinerary.map(acender),
    })),
  };
}
