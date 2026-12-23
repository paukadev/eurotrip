import { useEffect, useMemo, useState, type FormEvent } from "react";
import { calcularAcerto, formatReais, parseValor, type Acerto, type Gasto } from "../../data/acerto";
import { excluirGasto, financeiroConfigurado, incluirGasto, ouvirGastos } from "../../data/financeiro";
import { WarningNotice } from "../WarningNotice";
import styles from "./FinanceSection.module.css";

const NOVO = "__novo__";

type State = { phase: "off" } | { phase: "loading" } | { phase: "failed" } | { phase: "ready"; gastos: Gasto[] };

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function FinanceSection() {
  const configurado = financeiroConfigurado();
  const [state, setState] = useState<State>(configurado ? { phase: "loading" } : { phase: "off" });

  useEffect(() => {
    if (!configurado) return;
    return ouvirGastos(
      (gastos) => setState({ phase: "ready", gastos }),
      () => setState({ phase: "failed" }),
    );
  }, [configurado]);

  return (
    <section>
      <h2>Financeiro</h2>
      {state.phase === "off" && (
        <WarningNotice warnings={["Financeiro não configurado: defina as variáveis VITE_FIREBASE_* para ativar."]} />
      )}
      {state.phase === "failed" && <WarningNotice warnings={["Não foi possível carregar os gastos agora."]} />}
      {state.phase === "loading" && (
        <div className={styles.status} role="status">
          Carregando gastos…
        </div>
      )}
      {state.phase === "ready" && <Financas gastos={state.gastos} />}
    </section>
  );
}

function Financas({ gastos }: { gastos: Gasto[] }) {
  const acerto = useMemo(() => calcularAcerto(gastos), [gastos]);
  const casais = acerto.porCasal.map((c) => c.casal);

  return (
    <>
      {gastos.length === 0 ? (
        <p className={styles.vazio}>Nenhum gasto lançado ainda.</p>
      ) : (
        <Resumo acerto={acerto} />
      )}
      <Formulario casais={casais} />
      {gastos.length > 0 && <Lista gastos={gastos} />}
    </>
  );
}

function Resumo({ acerto }: { acerto: Acerto }) {
  const texto =
    acerto.transferencias.length === 0
      ? "Contas zeradas"
      : acerto.transferencias.map((t) => `${t.de} deve ${formatReais(t.valor)} a ${t.para}`).join(" · ");
  const maior = Math.max(...acerto.porCasal.map((c) => c.pago), acerto.parte);
  const pct = (valor: number) => `${maior > 0 ? (valor / maior) * 100 : 0}%`;

  return (
    <>
      <div className={styles.acerto} data-testid="financeiro-acerto">
        <p className="sr-only">{texto}</p>
        <div aria-hidden="true">
          {acerto.transferencias.length === 0 ? (
            <div className={`${styles.trilho} ${styles.zerado}`}>
              <span className={styles.estacao} />
              <span className={styles.linha}>
                <span className={styles.valorAcerto}>Contas zeradas</span>
              </span>
              <span className={styles.estacao} />
            </div>
          ) : (
            acerto.transferencias.map((t) => (
              <div key={`${t.de}>${t.para}`} className={styles.trilho}>
                <span className={styles.ponta}>
                  <span className={styles.papel}>deve</span>
                  <span className={styles.casalNome}>{t.de}</span>
                </span>
                <span className={styles.estacao} />
                <span className={styles.linha}>
                  <span className={styles.valorAcerto}>{formatReais(t.valor)}</span>
                </span>
                <span className={`${styles.estacao} ${styles.estacaoAcesa}`} />
                <span className={`${styles.ponta} ${styles.pontaVolta}`}>
                  <span className={styles.papel}>recebe</span>
                  <span className={styles.casalNome}>{t.para}</span>
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <ul className={styles.casais}>
        {acerto.porCasal.map((c) => {
          const saldo = c.saldo > 0 ? `+${formatReais(c.saldo)}` : c.saldo < 0 ? `−${formatReais(-c.saldo)}` : "em dia";
          return (
            <li key={c.casal} className={styles.casal} data-testid="financeiro-casal">
              <span className={styles.casalNome}>{c.casal}</span>
              <span className={styles.barra} aria-hidden="true">
                <span className={styles.barraAcesa} style={{ width: pct(c.pago) }} />
                <span className={styles.parteMarca} style={{ left: pct(acerto.parte) }} />
              </span>
              <span className={styles.pago}>{formatReais(c.pago)}</span>
              <span
                className={`${styles.saldo} ${c.saldo > 0 ? styles.saldoMais : c.saldo < 0 ? styles.saldoMenos : ""}`}
              >
                <span className="sr-only">saldo </span>
                {saldo}
              </span>
            </li>
          );
        })}
      </ul>
      <p className={styles.total} data-testid="financeiro-total">
        Total <strong>{formatReais(acerto.totalGeral)}</strong>
        {" · "}
        <span className={styles.parteLegenda} aria-hidden="true" />
        <strong>{formatReais(acerto.parte)}</strong> por casal
      </p>
    </>
  );
}

function Formulario({ casais }: { casais: string[] }) {
  const [casalSelecionado, setCasalSelecionado] = useState(casais[0] ?? NOVO);
  const [casalNovo, setCasalNovo] = useState("");
  const [valorTexto, setValorTexto] = useState("");
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const selecionado =
    casalSelecionado === NOVO || casais.includes(casalSelecionado) ? casalSelecionado : (casais[0] ?? NOVO);
  const usandoNovo = casais.length === 0 || selecionado === NOVO;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const casal = (usandoNovo ? casalNovo : selecionado).trim();
    const valor = parseValor(valorTexto);
    const texto = descricao.trim();

    if (!casal) return setErro("Informe o casal.");
    if (valor === null) return setErro("Valor inválido. Use 1500 ou 1.500,00 (até R$ 1.000.000).");
    if (!texto) return setErro("Informe a descrição.");

    setErro(null);
    setSalvando(true);
    try {
      await incluirGasto({ casal, valor, descricao: texto });
      setValorTexto("");
      setDescricao("");
      if (usandoNovo) {
        setCasalSelecionado(casal);
        setCasalNovo("");
      }
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar} noValidate aria-labelledby="financeiro-novo">
      <h3 id="financeiro-novo" className={styles.subtitulo}>
        Novo gasto
      </h3>
      {casais.length > 0 && (
        <label className={styles.campo}>
          <span>Casal</span>
          <select value={selecionado} onChange={(e) => setCasalSelecionado(e.target.value)}>
            {casais.map((casal) => (
              <option key={casal} value={casal}>
                {casal}
              </option>
            ))}
            <option value={NOVO}>+ novo casal</option>
          </select>
        </label>
      )}
      {usandoNovo && (
        <label className={styles.campo}>
          <span>Nome do casal</span>
          <input value={casalNovo} maxLength={40} onChange={(e) => setCasalNovo(e.target.value)} />
        </label>
      )}
      <label className={styles.campo}>
        <span>Valor (R$)</span>
        <input inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value)} />
      </label>
      <label className={`${styles.campo} ${styles.campoLargo}`}>
        <span>Descrição</span>
        <input value={descricao} maxLength={120} onChange={(e) => setDescricao(e.target.value)} />
      </label>
      <button type="submit" className={styles.botao} disabled={salvando}>
        {salvando ? "Salvando…" : "Incluir"}
      </button>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </form>
  );
}

function Lista({ gastos }: { gastos: Gasto[] }) {
  const [erro, setErro] = useState<string | null>(null);

  async function excluir(gasto: Gasto) {
    if (!window.confirm(`Excluir "${gasto.descricao}" (${formatReais(gasto.valor)})?`)) return;
    setErro(null);
    try {
      await excluirGasto(gasto.id);
    } catch {
      setErro("Não foi possível excluir. Tente de novo.");
    }
  }

  return (
    <>
      <div className={styles.extratoTopo}>
        <h3 className={styles.subtitulo}>Lançamentos</h3>
        <span className={styles.contagem}>
          {gastos.length} {gastos.length === 1 ? "gasto" : "gastos"}
        </span>
      </div>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
      <ul className={styles.lista}>
        {gastos.map((gasto) => (
          <li key={gasto.id} className={styles.item} data-testid="financeiro-item">
            {gasto.criadoEm ? (
              <time className={styles.quando} dateTime={gasto.criadoEm.toISOString()}>
                <span>{dia.format(gasto.criadoEm)}</span>
                <span className={styles.hora}>{hora.format(gasto.criadoEm)}</span>
              </time>
            ) : (
              <span className={styles.quando} aria-hidden="true">
                —
              </span>
            )}
            <div className={styles.itemTexto}>
              <span className={styles.descricao}>{gasto.descricao}</span>
              <span className={styles.meta}>{gasto.casal}</span>
            </div>
            <span className={styles.itemValor}>{formatReais(gasto.valor)}</span>
            <button
              type="button"
              className={styles.excluir}
              aria-label={`Excluir ${gasto.descricao}`}
              onClick={() => excluir(gasto)}
            >
              Excluir
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
