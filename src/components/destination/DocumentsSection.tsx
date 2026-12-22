import { useEffect, useState } from "react";
import { entrar, ouvirUsuario, sair, type Usuario } from "../../data/auth";
import { ouvirAnexos, type Anexo } from "../../data/anexos";
import { documentosConfigurado } from "../../data/driveConfig";
import { prepararToken } from "../../data/googleToken";
import { WarningNotice } from "../WarningNotice";
import { DocumentForm } from "./DocumentForm";
import { DocumentList } from "./DocumentList";
import styles from "./DocumentsSection.module.css";

type Sessao = { fase: "carregando" } | { fase: "anonimo" } | { fase: "logado"; usuario: Usuario };
type Lista = { fase: "carregando" } | { fase: "negado" } | { fase: "falhou" } | { fase: "pronta"; anexos: Anexo[] };

export function DocumentsSection({ slug }: { slug: string }) {
  return (
    <section>
      <h2>Documentos</h2>
      {documentosConfigurado() ? (
        <Conteudo slug={slug} />
      ) : (
        <WarningNotice
          warnings={[
            "Documentos não configurados: defina VITE_FIREBASE_*, VITE_GOOGLE_CLIENT_ID e VITE_DRIVE_PASTA_ID.",
          ]}
        />
      )}
    </section>
  );
}

function Conteudo({ slug }: { slug: string }) {
  const [sessao, setSessao] = useState<Sessao>({ fase: "carregando" });

  useEffect(
    () => ouvirUsuario((usuario) => setSessao(usuario ? { fase: "logado", usuario } : { fase: "anonimo" })),
    [],
  );

  if (sessao.fase === "carregando") return null;
  if (sessao.fase === "anonimo") return <Bloqueado />;
  return <Logado key={`${sessao.usuario.email}:${slug}`} slug={slug} usuario={sessao.usuario} />;
}

function Bloqueado() {
  const [erro, setErro] = useState<string | null>(null);

  async function clicar() {
    setErro(null);
    try {
      await entrar();
    } catch (e) {
      if ((e as { code?: string }).code === "auth/popup-closed-by-user") return;
      setErro("Não foi possível entrar. Tente de novo.");
    }
  }

  return (
    <div className={styles.painel}>
      <span className={styles.estacao} aria-hidden="true" />
      <p>Entre com sua conta Google para ver os documentos.</p>
      <button type="button" className={styles.botao} onClick={() => void clicar()}>
        Entrar com Google
      </button>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

function Logado({ slug, usuario }: { slug: string; usuario: Usuario }) {
  const [lista, setLista] = useState<Lista>({ fase: "carregando" });

  useEffect(
    () =>
      ouvirAnexos(
        slug,
        (anexos) => setLista({ fase: "pronta", anexos }),
        (erro) => setLista({ fase: erro.code === "permission-denied" ? "negado" : "falhou" }),
      ),
    [slug],
  );

  useEffect(() => {
    if (lista.fase === "pronta") prepararToken();
  }, [lista.fase]);

  if (lista.fase === "negado") {
    return (
      <div className={styles.painel}>
        <span className={styles.estacao} aria-hidden="true" />
        <p>Esta conta não tem acesso aos documentos.</p>
        <Rodape email={usuario.email} />
      </div>
    );
  }

  return (
    <>
      {lista.fase === "carregando" && (
        <p className={styles.vazio} role="status">
          Carregando documentos…
        </p>
      )}
      {lista.fase === "falhou" && <WarningNotice warnings={["Não foi possível carregar os documentos agora."]} />}
      {lista.fase === "pronta" && <DocumentList anexos={lista.anexos} />}
      {lista.fase === "pronta" && <DocumentForm slug={slug} />}
      <Rodape email={usuario.email} />
    </>
  );
}

function Rodape({ email }: { email: string }) {
  const [erro, setErro] = useState(false);

  async function clicar() {
    setErro(false);
    try {
      await sair();
    } catch {
      setErro(true);
    }
  }

  return (
    <>
      <p className={styles.rodape}>
        <span className={styles.email}>{email}</span>
        <button type="button" className={styles.acaoTexto} onClick={() => void clicar()}>
          Sair
        </button>
      </p>
      {erro && (
        <p className={styles.erro} role="alert">
          Não foi possível sair. Tente de novo.
        </p>
      )}
    </>
  );
}
