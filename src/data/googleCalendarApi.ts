export type MotivoLembrete = "sem-acesso" | "falhou";

export class ErroLembrete extends Error {
  constructor(
    public motivo: MotivoLembrete,
    public status?: number,
  ) {
    super(motivo === "sem-acesso" ? "Conta sem acesso." : `O Google Calendar respondeu ${status ?? "?"}.`);
    this.name = "ErroLembrete";
  }
}
