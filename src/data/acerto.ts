export interface NovoGasto {
  casal: string;
  valor: number;
  descricao: string;
}

export interface Gasto extends NovoGasto {
  id: string;
  criadoEm: Date | null;
}

export interface Acerto {
  totalGeral: number;
  parte: number;
  porCasal: { casal: string; pago: number; saldo: number }[];
  transferencias: { de: string; para: string; valor: number }[];
}

const VALOR_MAXIMO = 1_000_000;

export function calcularAcerto(gastos: Pick<NovoGasto, "casal" | "valor">[]): Acerto {
  const pagoCentavos = new Map<string, number>();
  for (const gasto of gastos) {
    pagoCentavos.set(gasto.casal, (pagoCentavos.get(gasto.casal) ?? 0) + Math.round(gasto.valor * 100));
  }

  const casais = [...pagoCentavos.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const totalCentavos = casais.reduce((soma, casal) => soma + (pagoCentavos.get(casal) ?? 0), 0);
  const parteCentavos = casais.length > 0 ? totalCentavos / casais.length : 0;

  const saldos = casais.map((casal) => {
    const pago = pagoCentavos.get(casal) ?? 0;
    return { casal, pago, saldo: Math.round(pago - parteCentavos) };
  });

  const credores = saldos
    .filter((s) => s.saldo > 0)
    .map((s) => ({ casal: s.casal, resto: s.saldo }))
    .sort((a, b) => b.resto - a.resto);
  const devedores = saldos
    .filter((s) => s.saldo < 0)
    .map((s) => ({ casal: s.casal, resto: -s.saldo }))
    .sort((a, b) => b.resto - a.resto);

  const transferencias: Acerto["transferencias"] = [];
  let i = 0;
  let j = 0;
  while (i < devedores.length && j < credores.length) {
    const valor = Math.min(devedores[i].resto, credores[j].resto);
    if (valor > 0) transferencias.push({ de: devedores[i].casal, para: credores[j].casal, valor: valor / 100 });
    devedores[i].resto -= valor;
    credores[j].resto -= valor;
    if (devedores[i].resto === 0) i += 1;
    if (credores[j].resto === 0) j += 1;
  }

  return {
    totalGeral: totalCentavos / 100,
    parte: Math.round(parteCentavos) / 100,
    porCasal: saldos.map((s) => ({ casal: s.casal, pago: s.pago / 100, saldo: s.saldo / 100 })),
    transferencias,
  };
}

/** Aceita "1234", "1234,56", "1.234,56", "1.500" (milhar) e "12.50"; devolve null se não for um valor válido. */
export function parseValor(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "");
  const soMilhar = !limpo.includes(",") && /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normalizado = limpo.includes(",")
    ? limpo.replace(/\./g, "").replace(",", ".")
    : soMilhar
      ? limpo.replace(/\./g, "")
      : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) return null;
  const valor = Number(normalizado);
  return valor > 0 && valor <= VALOR_MAXIMO ? valor : null;
}

const reais = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatReais(valor: number): string {
  return `R$ ${reais.format(valor)}`;
}
