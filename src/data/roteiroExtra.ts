import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { parseCalendarDate } from "./calendar";
import type { Activity, RefRoteiro } from "./trip";

/** Tipos que o formulário oferece; cada um tem glifo próprio em `activityKindGlyph`. */
export const TIPOS_ROTEIRO = [
  { valor: "passeio", rotulo: "Passeio" },
  { valor: "atracao", rotulo: "Atração" },
  { valor: "refeicao", rotulo: "Refeição" },
  { valor: "viagem", rotulo: "Deslocamento" },
  { valor: "atividade", rotulo: "Outro" },
] as const;

export type TipoRoteiro = (typeof TIPOS_ROTEIRO)[number]["valor"];

export interface NovoRoteiro {
  /** "AAAA-MM-DD" */
  data: string;
  /** "HH:MM", ou vazio quando ainda não há horário. */
  horario: string;
  tipo: TipoRoteiro;
  titulo: string;
}

export const LIMITE_TITULO = 200;

export function roteiroConfigurado(): boolean {
  return db !== null;
}

function colecao(slug: string) {
  if (!db) throw new Error("Roteiro não configurado.");
  return collection(db, "destinos", slug, "roteiro");
}

/** Assina os itens incluídos pelo app neste destino, já no formato de `Activity`. */
export function ouvirRoteiroExtra(
  slug: string,
  onDados: (atividades: Activity[]) => void,
  onErro: (erro: Error) => void,
): () => void {
  if (!db) {
    onErro(new Error("Roteiro não configurado."));
    return () => {};
  }
  return onSnapshot(
    query(colecao(slug), orderBy("criadoEm")),
    (snapshot) => {
      onDados(
        snapshot.docs.map((documento) => {
          const dados = documento.data();
          const horario = typeof dados.horario === "string" && dados.horario ? dados.horario : undefined;
          return {
            id: `${slug}-novo-${documento.id}`,
            ref: { tipo: "extra", id: documento.id },
            date: parseCalendarDate(typeof dados.data === "string" ? dados.data : undefined),
            time: horario,
            title: String(dados.titulo ?? "Atividade"),
            kind: String(dados.tipo ?? "atividade"),
            warnings: [],
          };
        }),
      );
    },
    onErro,
  );
}

export async function incluirRoteiro(slug: string, novo: NovoRoteiro): Promise<void> {
  await addDoc(colecao(slug), {
    data: novo.data,
    horario: novo.horario,
    tipo: novo.tipo,
    titulo: novo.titulo,
    criadoEm: serverTimestamp(),
  });
}

/** O item como estava quando a pessoa abriu a edição; protege contra a lista ter mudado nesse meio-tempo. */
export interface RoteiroOriginal {
  data?: string;
  titulo: string;
}

export class RoteiroMudou extends Error {
  constructor() {
    super("O item mudou no banco desde que foi aberto.");
  }
}

/**
 * Salva a edição de um item do roteiro onde ele mora: o documento da subcoleção
 * (`destinos/{slug}/roteiro/{id}`) ou a posição `indice` da lista `roteiro` de `destinos/{docId}`.
 * Na lista, só data, horário, tipo e título mudam; status, valor, moeda e mapa ficam.
 */
export async function editarRoteiro(
  alvo: { slug: string; docId: string; ref: RefRoteiro; original: RoteiroOriginal },
  novo: NovoRoteiro,
): Promise<void> {
  if (!db) throw new Error("Roteiro não configurado.");
  const banco = db;
  if (alvo.ref.tipo === "extra") {
    await updateDoc(doc(banco, "destinos", alvo.slug, "roteiro", alvo.ref.id), {
      data: novo.data,
      horario: novo.horario,
      tipo: novo.tipo,
      titulo: novo.titulo,
    });
    return;
  }

  const { indice } = alvo.ref;
  const destino = doc(banco, "destinos", alvo.docId);
  await runTransaction(banco, async (tx) => {
    const atual = await tx.get(destino);
    const lista = (atual.data()?.roteiro ?? []) as Record<string, unknown>[];
    const item = lista[indice];
    if (!item || (item.titulo ?? "Atividade") !== alvo.original.titulo || item.data !== alvo.original.data) {
      throw new RoteiroMudou();
    }
    const editado: Record<string, unknown> = { ...item, data: novo.data, tipo: novo.tipo, titulo: novo.titulo };
    if (novo.horario) editado.horario = novo.horario;
    else delete editado.horario;
    tx.update(destino, { roteiro: lista.map((x, i) => (i === indice ? editado : x)) });
  });
}
