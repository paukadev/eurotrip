import { normalizeSlug } from "./slug";

type Objeto = Record<string, unknown>;

export interface ViagemJson {
  title?: unknown;
  origin?: unknown;
  generalItems?: unknown;
  destinos?: Objeto[];
}

export interface InfoDoc {
  title?: unknown;
  origin?: unknown;
  generalItems?: unknown;
}

export type DestinoDoc = Objeto & { ordem?: unknown };

// Ordem das chaves no viagem.json atual. Chaves fora da lista vão para o fim, em ordem alfabética.
const ORDEM_TOPO = ["title", "origin", "generalItems", "destinos"];
const ORDEM_ITEM_GERAL = ["kind", "title", "status", "value", "currency"];
const ORDEM_DESTINO = [
  "name", "label", "slug", "inicioData", "fimData", "coordenadas",
  "hospedagens", "translados", "roteiro",
];
const ORDEM_COORDENADAS = ["lat", "lon"];
const ORDEM_HOSPEDAGEM = [
  "nome", "endereco", "checkin", "checkout", "status", "valor", "moeda", "mapa",
];
const ORDEM_TRANSLADO = ["modo", "origem", "destino", "notas", "valor", "moeda", "status"];
const ORDEM_PONTA = ["cidade", "estacao", "dia", "horario"];
const ORDEM_ROTEIRO = ["data", "horario", "titulo", "tipo", "status", "valor", "moeda", "mapa"];

function ehObjeto(valor: unknown): valor is Objeto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function ordenarChaves(obj: Objeto, ordem: string[]): Objeto {
  const saida: Objeto = {};
  for (const chave of ordem) {
    if (chave in obj && obj[chave] !== undefined) saida[chave] = obj[chave];
  }
  for (const chave of Object.keys(obj).filter((c) => !ordem.includes(c)).sort()) {
    if (obj[chave] !== undefined) saida[chave] = obj[chave];
  }
  return saida;
}

function ordenarLista(valor: unknown, ordem: string[]): unknown {
  if (!Array.isArray(valor)) return valor;
  return valor.map((item) => (ehObjeto(item) ? ordenarChaves(item, ordem) : item));
}

function formatarDestino(dados: DestinoDoc): Objeto {
  const { ordem: _ordem, ...resto } = dados;
  const destino: Objeto = { ...resto };
  if (ehObjeto(destino.coordenadas)) {
    destino.coordenadas = ordenarChaves(destino.coordenadas, ORDEM_COORDENADAS);
  }
  destino.hospedagens = ordenarLista(destino.hospedagens, ORDEM_HOSPEDAGEM);
  destino.translados = Array.isArray(destino.translados)
    ? destino.translados.map((t) => {
        if (!ehObjeto(t)) return t;
        const item: Objeto = { ...t };
        if (ehObjeto(item.origem)) item.origem = ordenarChaves(item.origem, ORDEM_PONTA);
        if (ehObjeto(item.destino)) item.destino = ordenarChaves(item.destino, ORDEM_PONTA);
        return ordenarChaves(item, ORDEM_TRANSLADO);
      })
    : destino.translados;
  destino.roteiro = ordenarLista(destino.roteiro, ORDEM_ROTEIRO);
  return ordenarChaves(destino, ORDEM_DESTINO);
}

function numeroDaOrdem(dados: DestinoDoc): number {
  return typeof dados.ordem === "number" && Number.isFinite(dados.ordem)
    ? dados.ordem
    : Number.POSITIVE_INFINITY;
}

/** Junta os documentos do Firestore no formato do viagem.json. Destinos sem `ordem` vão para o fim. */
export function montarViagem(info: InfoDoc | undefined, destinos: DestinoDoc[]): ViagemJson {
  const ordenados = destinos
    .map((dados, indice) => ({ dados, indice }))
    .sort((a, b) => numeroDaOrdem(a.dados) - numeroDaOrdem(b.dados) || a.indice - b.indice)
    .map(({ dados }) => formatarDestino(dados));

  const topo: Objeto = {
    title: info?.title,
    origin: info?.origin,
    generalItems: ordenarLista(info?.generalItems, ORDEM_ITEM_GERAL),
    destinos: ordenados,
  };
  return ordenarChaves(topo, ORDEM_TOPO) as ViagemJson;
}

function idBase(destino: Objeto, indice: number): string {
  const slug = typeof destino.slug === "string" ? normalizeSlug(destino.slug) : "";
  if (slug) return slug;
  const nome = typeof destino.name === "string" ? normalizeSlug(destino.name) : "";
  return nome || `destino-${indice + 1}`;
}

/** Divide o viagem.json em `viagem/info` e um documento por destino, com id legível e `ordem`. */
export function separarViagem(json: ViagemJson): {
  info: InfoDoc;
  destinos: { id: string; dados: DestinoDoc }[];
} {
  const lista = Array.isArray(json.destinos) ? json.destinos.filter(ehObjeto) : [];
  const bases = lista.map((destino, indice) => idBase(destino, indice));
  const total = new Map<string, number>();
  for (const base of bases) total.set(base, (total.get(base) ?? 0) + 1);
  const vistos = new Map<string, number>();

  const destinos = lista.map((destino, indice) => {
    const base = bases[indice];
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    const id = (total.get(base) ?? 0) > 1 ? `${base}-${n}` : base;
    return { id, dados: { ...destino, ordem: indice + 1 } };
  });

  const info: InfoDoc = {
    title: json.title ?? "",
    origin: json.origin ?? "",
    generalItems: Array.isArray(json.generalItems) ? json.generalItems : [],
  };
  return { info, destinos };
}
