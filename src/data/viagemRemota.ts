import { collection, doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { montarViagem, type DestinoDoc, type InfoDoc, type ViagemJson } from "./viagemDocs";

/**
 * Assina `viagem/info` e a coleção `destinos` em tempo real. Chama `onDados` quando os dois
 * já responderam, e de novo a cada mudança. `null` significa banco vazio (sem info e sem destinos).
 */
export function ouvirViagem(
  onDados: (bruto: ViagemJson | null) => void,
  onErro: (erro: Error) => void,
): () => void {
  if (!db) {
    onErro(new Error("Firebase não configurado."));
    return () => {};
  }

  let info: InfoDoc | undefined;
  let infoRecebido = false;
  let destinos: DestinoDoc[] | undefined;
  let falhou = false;

  const emitir = () => {
    if (falhou || !infoRecebido || destinos === undefined) return;
    if (info === undefined && destinos.length === 0) onDados(null);
    else onDados(montarViagem(info, destinos));
  };

  const falhar = (erro: Error) => {
    if (falhou) return;
    falhou = true;
    onErro(erro);
  };

  const pararInfo = onSnapshot(
    doc(db, "viagem", "info"),
    (snap) => {
      info = snap.exists() ? (snap.data() as InfoDoc) : undefined;
      infoRecebido = true;
      emitir();
    },
    falhar,
  );

  const pararDestinos = onSnapshot(
    collection(db, "destinos"),
    (snap) => {
      destinos = snap.docs.map((d) => ({ ...d.data(), docId: d.id }) as DestinoDoc);
      emitir();
    },
    falhar,
  );

  return () => {
    pararInfo();
    pararDestinos();
  };
}
