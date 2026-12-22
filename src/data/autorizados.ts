import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { ErroLembrete } from "./googleCalendarApi";

/** E-mails de `config/autorizados`, em minúsculas e sem repetição. Só autorizados conseguem ler. */
export async function lerAutorizados(): Promise<string[]> {
  if (!db) throw new ErroLembrete("falhou");
  let dados: Record<string, unknown> | undefined;
  try {
    const documento = await getDoc(doc(db, "config", "autorizados"));
    dados = documento.exists() ? documento.data() : undefined;
  } catch (erro) {
    throw new ErroLembrete((erro as { code?: string }).code === "permission-denied" ? "sem-acesso" : "falhou");
  }
  const lista = dados?.emails;
  const emails = Array.isArray(lista) ? lista : [];
  const limpos = emails
    .filter((email): email is string => typeof email === "string")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email !== "");
  return [...new Set(limpos)];
}
