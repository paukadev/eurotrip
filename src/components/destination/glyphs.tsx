import type { ReactElement } from "react";
import type { TipoAnexo } from "../../data/anexos";

/**
 * One small line-glyph set for the destination page (16x16, 1.5 stroke,
 * currentColor). Always decorative: callers pair them with visible or
 * visually-hidden text.
 */

export type GlyphName =
  | "train" | "bus" | "plane" | "meal" | "walk" | "ticket" | "route" | "dot" | "bell"
  | "bed" | "doc" | "eye" | "download" | "upload" | "pin";

const PATHS: Record<GlyphName, ReactElement> = {
  train: (
    <>
      <rect x="3.5" y="1.75" width="9" height="9.5" rx="2" />
      <path d="M3.5 6.75h9" />
      <path d="M6 13.75l-1-2.5M10 13.75l1-2.5" />
      <circle cx="6" cy="9" r="0.4" fill="currentColor" />
      <circle cx="10" cy="9" r="0.4" fill="currentColor" />
    </>
  ),
  bus: (
    <>
      <rect x="2.75" y="1.75" width="10.5" height="10" rx="2" />
      <path d="M2.75 7.25h10.5" />
      <path d="M5 11.75v2M11 11.75v2" />
      <circle cx="5.25" cy="9.5" r="0.4" fill="currentColor" />
      <circle cx="10.75" cy="9.5" r="0.4" fill="currentColor" />
    </>
  ),
  plane: <path d="M14 8.75 9 7.5V3.25a1 1 0 0 0-2 0V7.5L2 8.75v1.5l5-.75v2.75l-1.5 1v1l2.5-.5 2.5.5v-1l-1.5-1V9.5l5 .75z" />,
  meal: (
    <>
      <path d="M4.5 1.75v12.5" />
      <path d="M2.75 1.75v3a1.75 1.75 0 0 0 3.5 0v-3" />
      <path d="M11.5 14.25V1.75c1.5.75 2 2.75 2 5.25h-2" />
    </>
  ),
  walk: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M10.25 5.75 9 9 5.75 10.25 7 7z" />
    </>
  ),
  ticket: (
    <>
      <path d="M1.75 4.25h12.5v2.25a1.5 1.5 0 0 0 0 3v2.25H1.75V9.5a1.5 1.5 0 0 0 0-3z" />
      <path d="M10.25 4.75v1.25M10.25 7.4v1.2M10.25 10v1.25" />
    </>
  ),
  route: <path d="M2 8h11M9.5 4.5 13 8l-3.5 3.5" />,
  dot: <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />,
  bell: (
    <>
      <path d="M8 1.75v1" />
      <path d="M4 10.75V7.25a4 4 0 0 1 8 0v3.5l1.25 1.5H2.75z" />
      <path d="M6.5 13.75a1.5 1.5 0 0 0 3 0" />
    </>
  ),
  pin: (
    <>
      <path d="M8 14.25s4.25-4.1 4.25-7.5a4.25 4.25 0 0 0-8.5 0c0 3.4 4.25 7.5 4.25 7.5Z" />
      <circle cx="8" cy="6.75" r="1.5" />
    </>
  ),
  bed: (
    <>
      <path d="M1.75 3.25v9.5" />
      <path d="M1.75 9.25h12.5v3.5" />
      <path d="M7.25 9.25V5.5h5a2 2 0 0 1 2 2v1.75" />
      <circle cx="4.5" cy="7" r="1.25" />
    </>
  ),
  doc: (
    <>
      <path d="M3.75 1.75h5.5l3 3v9.5h-8.5z" />
      <path d="M9.25 1.75v3h3" />
      <path d="M6 8.25h4M6 10.75h4" />
    </>
  ),
  eye: (
    <>
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  download: (
    <>
      <path d="M8 2v8.5" />
      <path d="M4.75 7.5 8 10.75l3.25-3.25" />
      <path d="M2.75 13.75h10.5" />
    </>
  ),
  upload: (
    <>
      <path d="M8 10.75V2.25" />
      <path d="M4.75 5.5 8 2.25l3.25 3.25" />
      <path d="M2.75 13.75h10.5" />
    </>
  ),
};

export function Glyph({ name, className }: { name: GlyphName; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/** Itinerary activity kind (`activity.kind`, free-form pt-BR) → glyph + spoken label. */
export function activityKindGlyph(kind: string): { glyph: GlyphName; label: string } {
  switch (kind) {
    case "viagem":
      return { glyph: "train", label: "Deslocamento" };
    case "refeicao":
      return { glyph: "meal", label: "Refeição" };
    case "passeio":
      return { glyph: "walk", label: "Passeio" };
    case "atracao":
      return { glyph: "ticket", label: "Atração" };
    default:
      return { glyph: "dot", label: "Atividade" };
  }
}

/** Transfer `modo` (free text: "trem", "ônibus", "voo"…) → glyph. */
export function transferModeGlyph(mode?: string): GlyphName {
  const normalized = (mode ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (/trem|train|comboio/.test(normalized)) return "train";
  if (/onibus|bus/.test(normalized)) return "bus";
  if (/voo|aviao|flight/.test(normalized)) return "plane";
  return "route";
}

/** Tipo do anexo → glifo do chip na lista de documentos. */
export function anexoGlyph(tipo: TipoAnexo): GlyphName {
  switch (tipo) {
    case "Passagem":
      return "route";
    case "Hospedagem":
      return "bed";
    case "Ingressos":
      return "ticket";
    default:
      return "doc";
  }
}
