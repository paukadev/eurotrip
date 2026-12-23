import { arrayUnion, collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Trip } from "./trip";

/** Mesmos valores de `modo` do viagem.json (sem acento; o glifo normaliza). */
export const MODOS_TRANSLADO = ["trem", "onibus", "voo", "carro", "barco", "outro"] as const;
export type ModoTranslado = (typeof MODOS_TRANSLADO)[number];

export const MOEDAS_TRANSLADO = ["EUR", "CZK", "HUF", "PLN", "BRL"] as const;

export interface NovoTranslado {
  modo: ModoTranslado;
  partida: string;
  chegada: string;
  /** Texto no formato que `lerHorario` entende ("05/01 09:00 → 13:20"), ou vazio. */
  horario: string;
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
      partida: novo.partida,
      chegada: novo.chegada,
      horario: novo.horario,
      status: "pendente",
      ...(novo.valor !== undefined ? { valor: novo.valor, moeda: novo.moeda ?? "EUR" } : {}),
    }),
  });
}

/** Marca um item como comprado. O id do documento é o id do item (`berlin-translado-0`). */
export async function marcarComprado(itemId: string): Promise<void> {
  await setDoc(doc(exigirDb(), "compras", itemId), { status: "comprado", criadoEm: serverTimestamp() });
}

/** Acende os translados marcados como comprados. */
export function aplicarExtras(trip: Trip, extras: ExtrasViagem): Trip {
  if (extras.comprados.size === 0) return trip;
  return {
    ...trip,
    stays: trip.stays.map((stay) => ({
      ...stay,
      transfer: stay.transfer.map((item) =>
        item.status === "pendente" && extras.comprados.has(item.id) ? { ...item, status: "comprado" } : item,
      ),
    })),
  };
}
