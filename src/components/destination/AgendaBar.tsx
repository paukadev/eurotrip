import { useEffect, useState } from "react";
import { conectarAgenda, erroDeRede } from "../../data/conectarAgenda";
import { documentosConfigurado } from "../../data/driveConfig";
import { ouvirToken, prepararToken, tokenValido } from "../../data/googleToken";
import { Glyph } from "./glyphs";
import styles from "./AgendaBar.module.css";

const DISPENSADA = "eurotrip.agendaDispensada";
const CONFERIR_MS = 60_000;

function lerDispensada(): boolean {
  try {
    return sessionStorage.getItem(DISPENSADA) === "1";
  } catch {
    return false;
  }
}

/**
 * Pede a sessão da agenda ao abrir um destino. O navegador só abre a janela do Google
 * dentro de um toque, então o pedido é uma barra com botão. Sem internet, ou se a conexão
 * falhar por rede, a barra some e o conteúdo segue normal.
 */
export function AgendaBar() {
  const configurado = documentosConfigurado();
  const [conectada, setConectada] = useState(tokenValido);
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [dispensada, setDispensada] = useState(lerDispensada);
  const [semRede, setSemRede] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!configurado) return;
    prepararToken();
    const parar = ouvirToken(() => setConectada(true));
    // O token vence em 1 h: confere de tempos em tempos para a barra voltar.
    const relogio = setInterval(() => setConectada(tokenValido()), CONFERIR_MS);
    const ficouOnline = () => setOnline(true);
    const ficouOffline = () => setOnline(false);
    window.addEventListener("online", ficouOnline);
    window.addEventListener("offline", ficouOffline);
    return () => {
      parar();
      clearInterval(relogio);
      window.removeEventListener("online", ficouOnline);
      window.removeEventListener("offline", ficouOffline);
    };
  }, [configurado]);

  if (!configurado || conectada || !online || dispensada || semRede) return null;

  async function conectar() {
    setOcupado(true);
    try {
      await conectarAgenda();
      setConectada(tokenValido());
    } catch (erro) {
      // Janela fechada ou permissão negada: a barra fica para tentar de novo.
      if (erroDeRede(erro)) setSemRede(true);
    } finally {
      setOcupado(false);
    }
  }

  function agoraNao() {
    setDispensada(true);
    try {
      sessionStorage.setItem(DISPENSADA, "1");
    } catch {
      // sem sessionStorage: vale só até recarregar
    }
  }

  return (
    <aside className={styles.barra} aria-label="Agenda Google">
      <span className={styles.sino} aria-hidden="true">
        <Glyph name="bell" />
      </span>
      <p className={styles.texto}>
        <strong>Agenda desconectada</strong>
        <span>Conecte para ver e criar os lembretes do roteiro.</span>
      </p>
      <div className={styles.acoes}>
        <button type="button" className={styles.agoraNao} onClick={agoraNao}>
          Agora não
        </button>
        <button type="button" className={styles.conectar} disabled={ocupado} onClick={() => void conectar()}>
          {ocupado ? "Conectando…" : "Conectar agenda"}
        </button>
      </div>
    </aside>
  );
}
