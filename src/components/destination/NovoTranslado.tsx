import { useRef, useState, type FormEvent, type Ref } from "react";
import { parseValor } from "../../data/acerto";
import type { CalendarDate } from "../../data/calendar";
import {
  LIMITE_LOCAL,
  MODOS_TRANSLADO,
  MOEDAS_TRANSLADO,
  incluirTranslado,
  type ModoTranslado,
  type PontaTranslado,
} from "../../data/translados";
import { formatWeekdayDayMonth, isoDate } from "../dateFormat";
import { Glyph, transferModeGlyph } from "./glyphs";
import { NovoRegistro, estilosNovoRegistro as styles } from "./NovoRegistro";

const ROTULO_MODO: Record<ModoTranslado, string> = {
  trem: "Trem",
  onibus: "Ônibus",
  voo: "Voo",
  carro: "Carro",
  barco: "Barco",
  outro: "Outro",
};

function diaSeguinte(dia: CalendarDate): CalendarDate {
  const d = new Date(Date.UTC(dia.year, dia.month - 1, dia.day + 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Cidade · Estação · Dia · Horário de uma ponta, agrupados sob uma estação do trilho. */
function CamposPonta({
  rotulo,
  ponta,
  dias,
  onMudar,
  cidadeRef,
}: {
  rotulo: "Origem" | "Destino";
  ponta: PontaTranslado;
  dias: CalendarDate[];
  onMudar: (campo: keyof PontaTranslado, valor: string) => void;
  cidadeRef?: Ref<HTMLInputElement>;
}) {
  return (
    <fieldset className={styles.grupo}>
      <legend className={styles.legenda}>
        <span className={styles.legendaEstacao} aria-hidden="true" />
        {rotulo}
      </legend>
      <label className={styles.campo}>
        <span>Cidade</span>
        <input
          ref={cidadeRef}
          value={ponta.cidade}
          maxLength={LIMITE_LOCAL}
          onChange={(e) => onMudar("cidade", e.target.value)}
        />
      </label>
      <label className={styles.campo}>
        <span>Estação</span>
        <input
          value={ponta.estacao}
          maxLength={LIMITE_LOCAL}
          placeholder={rotulo === "Origem" ? "Berlin Hbf" : "Praha hl.n."}
          onChange={(e) => onMudar("estacao", e.target.value)}
        />
      </label>
      {dias.length > 0 && (
        <label className={styles.campo}>
          <span>Dia</span>
          <select value={ponta.dia} onChange={(e) => onMudar("dia", e.target.value)}>
            {dias.map((dia) => (
              <option key={isoDate(dia)} value={isoDate(dia)}>
                {formatWeekdayDayMonth(dia)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={`${styles.campo} ${styles.campoHorario}`}>
        <span>Horário</span>
        <input type="time" value={ponta.horario} onChange={(e) => onMudar("horario", e.target.value)} />
      </label>
    </fieldset>
  );
}

/** "Novo translado": o mesmo collapse do roteiro, com origem e destino do trecho. */
export function NovoTranslado({
  docId,
  dias,
  origem: cidadeOrigem,
  proximo,
  onSalvo,
}: {
  /** Documento do destino em `destinos`, onde o translado é acrescentado. */
  docId: string;
  dias: CalendarDate[];
  origem: string;
  proximo?: string;
  onSalvo: (texto: string) => void;
}) {
  const diaPadrao = dias.length > 0 ? isoDate(dias[dias.length - 1]) : "";
  // A chegada pode cair no dia seguinte ao fim da estadia (trem noturno).
  const diasChegada = dias.length > 0 ? [...dias, diaSeguinte(dias[dias.length - 1])] : [];

  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<ModoTranslado>("trem");
  const [origem, setOrigem] = useState<PontaTranslado>({ cidade: cidadeOrigem, estacao: "", dia: diaPadrao, horario: "" });
  const [destino, setDestino] = useState<PontaTranslado>({ cidade: proximo ?? "", estacao: "", dia: diaPadrao, horario: "" });
  const [diaDestinoEscolhido, setDiaDestinoEscolhido] = useState(false);
  const [valorTexto, setValorTexto] = useState("");
  const [moeda, setMoeda] = useState<string>("EUR");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const destinoRef = useRef<HTMLInputElement>(null);
  const alternarRef = useRef<HTMLButtonElement>(null);

  function alternar() {
    setAberto((atual) => !atual);
    setErro(null);
  }

  function mudarOrigem(campo: keyof PontaTranslado, valor: string) {
    setOrigem((atual) => ({ ...atual, [campo]: valor }));
    // Até a pessoa escolher o dia da chegada, ele acompanha o da partida.
    if (campo === "dia" && !diaDestinoEscolhido) setDestino((atual) => ({ ...atual, dia: valor }));
  }

  function mudarDestino(campo: keyof PontaTranslado, valor: string) {
    if (campo === "dia") setDiaDestinoEscolhido(true);
    setDestino((atual) => ({ ...atual, [campo]: valor }));
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const o = { ...origem, cidade: origem.cidade.trim(), estacao: origem.estacao.trim() };
    const d = { ...destino, cidade: destino.cidade.trim(), estacao: destino.estacao.trim() };
    if (!d.cidade) {
      setErro("Informe a cidade de destino.");
      destinoRef.current?.focus();
      return;
    }
    if (o.dia && d.dia && d.dia < o.dia) return setErro("O dia da chegada é antes do dia da partida.");
    if (o.dia === d.dia && o.horario && d.horario && d.horario <= o.horario) {
      return setErro("A chegada é antes da partida. Se for no dia seguinte, escolha o dia da chegada.");
    }
    const valor = valorTexto.trim() ? parseValor(valorTexto) : undefined;
    if (valor === null) return setErro("Valor inválido. Use 29,90 ou 1.500,00.");

    setErro(null);
    setSalvando(true);
    try {
      await incluirTranslado(docId, {
        modo,
        origem: o,
        destino: d,
        ...(valor !== undefined ? { valor, moeda } : {}),
      });
      const dia = dias.find((x) => isoDate(x) === o.dia);
      const quando = [dia ? formatWeekdayDayMonth(dia) : "", o.horario].filter(Boolean).join(" ");
      onSalvo(`Translado incluído · ${o.cidade ? `${o.cidade} → ` : ""}${d.cidade}${quando ? `, ${quando}` : ""}`);
      setOrigem((atual) => ({ ...atual, estacao: "", horario: "" }));
      setDestino((atual) => ({ ...atual, estacao: "", horario: "" }));
      setValorTexto("");
      setAberto(false);
      alternarRef.current?.focus();
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <NovoRegistro rotulo="Novo translado" aberto={aberto} onAlternar={alternar} alternarRef={alternarRef}>
      <form className={styles.form} onSubmit={salvar} noValidate aria-label="Novo translado">
        <label className={`${styles.campo} ${styles.campoTipo}`}>
          <span>Tipo</span>
          <span className={styles.tipo}>
            <span className={styles.tipoGlifo} aria-hidden="true">
              <Glyph name={transferModeGlyph(modo)} />
            </span>
            <select value={modo} onChange={(e) => setModo(e.target.value as ModoTranslado)}>
              {MODOS_TRANSLADO.map((m) => (
                <option key={m} value={m}>
                  {ROTULO_MODO[m]}
                </option>
              ))}
            </select>
          </span>
        </label>
        <CamposPonta rotulo="Origem" ponta={origem} dias={dias} onMudar={mudarOrigem} />
        <CamposPonta rotulo="Destino" ponta={destino} dias={diasChegada} onMudar={mudarDestino} cidadeRef={destinoRef} />
        <label className={`${styles.campo} ${styles.campoValor}`}>
          <span>Valor</span>
          <input
            inputMode="decimal"
            placeholder="29,90"
            value={valorTexto}
            onChange={(e) => setValorTexto(e.target.value)}
          />
        </label>
        <label className={`${styles.campo} ${styles.campoHorario}`}>
          <span>Moeda</span>
          <select value={moeda} onChange={(e) => setMoeda(e.target.value)}>
            {MOEDAS_TRANSLADO.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={styles.salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
        {erro && (
          <p className={styles.erro} role="alert">
            {erro}
          </p>
        )}
      </form>
    </NovoRegistro>
  );
}
