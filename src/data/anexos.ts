import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

export type TipoAnexo = "Passagem" | "Hospedagem" | "Ingressos" | "Outros";

export const TIPOS_ANEXO: TipoAnexo[] = ["Passagem", "Hospedagem", "Ingressos", "Outros"];

export interface Anexo {
  id: string;
  nome: string;
  tipo: TipoAnexo;
  driveId: string;
}

export type ErroAnexos = Error & { code?: string };

export function normalizarTipo(valor: unknown): TipoAnexo {
  return TIPOS_ANEXO.find((tipo) => tipo === valor) ?? "Outros";
}

function colecao(slug: string) {
  if (!db) throw new Error("Documentos não configurados.");
  return collection(db, "destinos", slug, "anexos");
}

/** Assina os anexos do destino, do mais antigo ao mais novo. Sem permissão, `onErro` recebe code "permission-denied". */
export function ouvirAnexos(
  slug: string,
  onDados: (anexos: Anexo[]) => void,
  onErro: (erro: ErroAnexos) => void,
): () => void {
  if (!db) {
    onErro(new Error("Documentos não configurados."));
    return () => {};
  }
  return onSnapshot(
    query(colecao(slug), orderBy("enviadoEm")),
    (snapshot) => {
      onDados(
        snapshot.docs.map((documento) => {
          const dados = documento.data();
          return {
            id: documento.id,
            nome: String(dados.nome ?? ""),
            tipo: normalizarTipo(dados.tipo),
            driveId: String(dados.driveId ?? ""),
          };
        }),
      );
    },
    onErro,
  );
}

export async function registrarAnexo(slug: string, dados: Omit<Anexo, "id">): Promise<void> {
  await addDoc(colecao(slug), {
    nome: dados.nome,
    tipo: dados.tipo,
    driveId: dados.driveId,
    enviadoEm: serverTimestamp(),
  });
}
