import { addDoc, collection, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { TransferItem, Trip } from "./trip";

export const MODOS_TRANSLADO = ["trem", "ônibus", "voo", "carro", "barco", "outro"] as const;
export type ModoTranslado = (typeof MODOS_TRANSLADO)[number];

export const MOEDAS_TRANSLADO = ["EUR", "CZK", "HUF", "PLN", "BRL"] as const;

export interface NovoTranslado {
  /** Slug da estadia onde o translado aparece (a de onde se parte). */
  destino: string;
  modo: ModoTranslado;
  partida: string;
  chegada: string;
  /** Texto no formato que `lerHorario` entende ("05/01 09:00 → 13:20"), ou vazio. */
  horario: string;
  valor?: number;
  moeda?: string;
}

export interface TransladoSalvo extends NovoTranslado {
  id: string;
}

/** Itens de fora do `viagem.json`: translados novos e marcações de "comprado" (por id do item). */
export interface ExtrasViagem {
  translados: TransladoSalvo[];
  comprados: Set<string>;
}

export const SEM_EXTRAS: ExtrasViagem = { translados: [], comprados: new Set() };

export const LIMITE_LOCAL = 80;

function exigirDb() {
  if (!db) throw new Error("Firebase não configurado.");
  return db;
}

export function transladosConfigurado(): boolean {
  return db !== null;
}

/** Assina `translados` e `compras`. Uma falha vira "sem extras": a viagem continua aparecendo. */
export function ouvirExtras(onDados: (extras: ExtrasViagem) => void): () => void {
  if (!db) return () => {};
  let translados: TransladoSalvo[] = [];
  let comprados = new Set<string>();
  const emitir = () => onDados({ translados, comprados });

  const pararTranslados = onSnapshot(
    collection(db, "translados"),
    (snap) => {
      translados = snap.docs
        .map((d) => ({ d, dados: d.data({ serverTimestamps: "estimate" }) }))
        .sort((a, b) => (a.dados.criadoEm?.toMillis?.() ?? 0) - (b.dados.criadoEm?.toMillis?.() ?? 0))
        .map(({ d, dados }) => ({
          id: d.id,
          destino: String(dados.destino ?? ""),
          modo: (MODOS_TRANSLADO.find((m) => m === dados.modo) ?? "outro") as ModoTranslado,
          partida: String(dados.partida ?? ""),
          chegada: String(dados.chegada ?? ""),
          horario: String(dados.horario ?? ""),
          valor: typeof dados.valor === "number" ? dados.valor : undefined,
          moeda: typeof dados.moeda === "string" ? dados.moeda : undefined,
        }));
      emitir();
    },
    () => {
      translados = [];
      emitir();
    },
  );

  const pararCompras = onSnapshot(
    collection(db, "compras"),
    (snap) => {
      comprados = new Set(snap.docs.filter((d) => d.data().status === "comprado").map((d) => d.id));
      emitir();
    },
    () => {
      comprados = new Set();
      emitir();
    },
  );

  return () => {
    pararTranslados();
    pararCompras();
  };
}

export async function incluirTranslado(novo: NovoTranslado): Promise<void> {
  await addDoc(collection(exigirDb(), "translados"), {
    destino: novo.destino,
    modo: novo.modo,
    partida: novo.partida,
    chegada: novo.chegada,
    horario: novo.horario,
    ...(novo.valor !== undefined ? { valor: novo.valor, moeda: novo.moeda ?? "EUR" } : {}),
    criadoEm: serverTimestamp(),
  });
}

/** Marca um item como comprado. O id do documento é o id do item (`berlin-translado-0`). */
export async function marcarComprado(itemId: string): Promise<void> {
  await setDoc(doc(exigirDb(), "compras", itemId), { status: "comprado", criadoEm: serverTimestamp() });
}

export function idTransladoNovo(slug: string, docId: string): string {
  return `${slug}-novo-translado-${docId}`;
}

function paraItem(salvo: TransladoSalvo): TransferItem {
  return {
    id: idTransladoNovo(salvo.destino, salvo.id),
    kind: "translado",
    title: salvo.chegada ? `Translado para ${salvo.chegada}` : "Translado",
    status: "pendente",
    value: salvo.valor,
    currency: salvo.moeda,
    warnings: [],
    mode: salvo.modo,
    departure: salvo.partida || undefined,
    arrival: salvo.chegada || undefined,
    time: salvo.horario || undefined,
  };
}

/** Junta os translados novos às estadias e acende os itens marcados como comprados. */
export function aplicarExtras(trip: Trip, extras: ExtrasViagem): Trip {
  if (extras.translados.length === 0 && extras.comprados.size === 0) return trip;
  const acender = <T extends TransferItem>(item: T): T =>
    item.status === "pendente" && extras.comprados.has(item.id) ? { ...item, status: "comprado" } : item;

  return {
    ...trip,
    stays: trip.stays.map((stay) => {
      const novos = extras.translados.filter((t) => t.destino === stay.slug).map(paraItem);
      return { ...stay, transfer: [...stay.transfer, ...novos].map(acender) };
    }),
  };
}
