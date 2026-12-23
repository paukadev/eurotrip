import { lerHorario, separarHorario } from "../../data/horarioTranslado";
import type { TransferItem } from "../../data/trip";
import { ItemStatusBadge } from "../ItemStatusBadge";
import { MoneyAmount } from "../MoneyAmount";
import { Glyph, transferModeGlyph } from "./glyphs";
import styles from "./Reserva.module.css";

/** "Partida · 02/01" — the date only when the schedule gives it. */
const rotulo = (texto: string, data?: string) => (data ? `${texto} · ${data}` : texto);

/**
 * A transfer as the same booking card as the lodging: the rail runs from the departure to
 * the arrival station, with the trip's length in the middle, lit once the ticket is bought.
 * Schedules in another shape fall back to the raw text.
 */
export function TransferSection({ transfer, from }: { transfer: TransferItem[]; from?: string }) {
  return (
    <section>
      <h2>Translado</h2>
      {transfer.length === 0 ? (
        <p>Sem translado registrado.</p>
      ) : (
        <ul className={styles.lista}>
          {transfer.map((item) => {
            const origin = from ?? item.departure;
            const { quando, notas } = item.time ? separarHorario(item.time) : { quando: "", notas: [] };
            const horario = quando ? lerHorario(quando) : undefined;
            const saida = item.departure ?? origin;
            const chegada = horario?.estacaoChegada ?? item.arrival;
            const aceso = item.status === "comprado";

            return (
              <li key={item.id} className={styles.item}>
                <div className={styles.topo}>
                  <span className={styles.chip} aria-hidden="true">
                    <Glyph name={transferModeGlyph(item.mode)} />
                  </span>
                  <div className={styles.titulo}>
                    <strong className={styles.nome}>
                      {item.arrival ? (
                        <>
                          <span className="sr-only">Translado {origin ? "de " : "para "}</span>
                          {origin && (
                            <>
                              {origin} <span className={styles.seta} aria-hidden="true">→</span>
                              <span className="sr-only"> para</span>{" "}
                            </>
                          )}
                          {item.arrival}
                        </>
                      ) : (
                        item.title
                      )}
                    </strong>
                    {item.mode && <p className={styles.modo}>{item.mode}</p>}
                  </div>
                  <span className={styles.status}>
                    <ItemStatusBadge status={item.status} />
                  </span>
                </div>

                {horario ? (
                  <div className={styles.viagem}>
                    <dl className={`${styles.trilho} ${aceso ? styles.aceso : ""}`}>
                      <div className={styles.ponta}>
                        <dt>{rotulo("Partida", horario.partida.data)}</dt>
                        <dd className={styles.hora}>{horario.partida.hora}</dd>
                      </div>
                      <div className={styles.linha}>
                        <span className={styles.estacao} aria-hidden="true" />
                        <span className={styles.trecho} aria-hidden="true" />
                        {horario.duracao && (
                          <span className={styles.meio}>
                            <span className="sr-only">duração </span>
                            {horario.duracao}
                          </span>
                        )}
                        <span className={styles.trecho} aria-hidden="true" />
                        <span className={styles.estacao} aria-hidden="true" />
                      </div>
                      <div className={`${styles.ponta} ${styles.volta}`}>
                        <dt>{rotulo("Chegada", horario.chegada.data)}</dt>
                        <dd className={styles.hora}>{horario.chegada.hora}</dd>
                      </div>
                    </dl>
                    {(saida || chegada) && (
                      <p className={styles.locais}>
                        <span>{saida && <><span className="sr-only">Sai de </span>{saida}</>}</span>
                        <span className={styles.localVolta}>
                          {chegada && <><span className="sr-only">, chega em </span>{chegada}</>}
                        </span>
                      </p>
                    )}
                  </div>
                ) : quando ? (
                  <p className={styles.quando}>{quando}</p>
                ) : (
                  <p className={styles.modo}>Horário a definir</p>
                )}

                {notas.length > 0 && (
                  <ul className={styles.notas} aria-label="Detalhes">
                    {notas.map((nota, indice) => (
                      <li key={`${indice}-${nota}`}>{nota}</li>
                    ))}
                  </ul>
                )}

                {item.value !== undefined && (
                  <div className={styles.rodape}>
                    <MoneyAmount value={item.value} currency={item.currency} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
