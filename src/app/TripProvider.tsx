import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { interpretarViagem, loadTrip, type LoadResult } from "../data/trip";
import { firebaseConfigurado } from "../data/firebaseConfig";
import { SEM_EXTRAS, aplicarExtras, ouvirExtras, type ExtrasViagem } from "../data/translados";
import { EmptyState } from "../components/EmptyState";
import styles from "./TripProvider.module.css";

const TripContext = createContext<LoadResult | null>(null);

const AVISO_COPIA_LOCAL = "Exibindo cópia local da viagem.";
const AVISO_INVALIDO = "Dados do banco inválidos; exibindo a última versão válida.";
const AVISO_DESATUALIZADO ="Sem conexão com o banco; dados podem estar desatualizados.";

export function useTrip(): LoadResult {
  const result = useContext(TripContext);
  if (result === null) {
    throw new Error("useTrip must be used within TripProvider");
  }
  return result;
}

type ProviderState =
  | { phase: "loading" }
  | { phase: "loaded"; result: LoadResult; aviso?: string };

function isEmptyTrip(result: LoadResult): boolean {
  return result.ok && result.trip.stays.length === 0 && result.trip.generalItems.length === 0;
}

export function TripProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProviderState>({ phase: "loading" });
  const [extras, setExtras] = useState<ExtrasViagem>(SEM_EXTRAS);

  // Translados incluídos pelo app e itens marcados como comprados, por cima da viagem.
  useEffect(() => (firebaseConfigurado() ? ouvirExtras(setExtras) : undefined), []);

  const comExtras = useMemo<LoadResult | null>(() => {
    if (state.phase !== "loaded") return null;
    const { result } = state;
    return result.ok ? { ...result, trip: aplicarExtras(result.trip, extras) } : result;
  }, [state, extras]);

  useEffect(() => {
    let cancelado = false;
    let recebeuDados = false;
    let pararAssinatura: (() => void) | undefined;

    const usarArquivo = (aviso?: string) => {
      loadTrip().then((result) => {
        if (!cancelado && !recebeuDados) setState({ phase: "loaded", result, aviso });
      });
    };

    if (!firebaseConfigurado()) {
      usarArquivo();
      return () => {
        cancelado = true;
      };
    }

    import("../data/viagemRemota")
      .then(({ ouvirViagem }) => {
        if (cancelado) return;
        pararAssinatura = ouvirViagem(
          (bruto) => {
            if (cancelado) return;
            if (bruto === null && !recebeuDados) {
              usarArquivo(AVISO_COPIA_LOCAL);
              return;
            }
            const result = interpretarViagem(bruto ?? {});
            if (!result.ok) {
              if (!recebeuDados) {
                usarArquivo(AVISO_COPIA_LOCAL);
              } else {
                setState((atual) =>
                  atual.phase === "loaded" ? { ...atual, aviso: AVISO_INVALIDO } : atual,
                );
              }
              return;
            }
            recebeuDados = true;
            setState({ phase: "loaded", result });
          },
          () => {
            if (cancelado) return;
            if (recebeuDados) {
              setState((atual) =>
                atual.phase === "loaded" ? { ...atual, aviso: AVISO_DESATUALIZADO } : atual,
              );
            } else {
              usarArquivo(AVISO_COPIA_LOCAL);
            }
          },
        );
      })
      .catch(() => {
        if (!cancelado) usarArquivo(AVISO_COPIA_LOCAL);
      });

    return () => {
      cancelado = true;
      pararAssinatura?.();
    };
  }, []);

  if (state.phase === "loading") {
    return (
      <div className={styles.status} role="status">
        Carregando dados da viagem…
      </div>
    );
  }

  const { aviso } = state;
  const result = comExtras ?? state.result;
  const faixa = aviso ? (
    <div className={styles.aviso} role="status">
      {aviso}
    </div>
  ) : null;

  if (!result.ok) {
    return (
      <>
        {faixa}
        <div className={styles.status} role="alert">
          {result.error.message}
        </div>
      </>
    );
  }

  if (isEmptyTrip(result)) {
    return (
      <>
        {faixa}
        <EmptyState message="Nenhum destino cadastrado." />
      </>
    );
  }

  return (
    <TripContext.Provider value={result}>
      {faixa}
      {children}
    </TripContext.Provider>
  );
}
