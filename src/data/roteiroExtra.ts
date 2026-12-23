import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import { parseCalendarDate } from "./calendar";
import type { Activity } from "./trip";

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

export const LIMITE_TITULO = 120;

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
