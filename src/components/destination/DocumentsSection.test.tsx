import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import * as auth from "../../data/auth";
import * as anexos from "../../data/anexos";
import * as config from "../../data/driveConfig";
import type { Anexo, ErroAnexos } from "../../data/anexos";
import { DocumentsSection } from "./DocumentsSection";

vi.mock("../../data/driveConfig", () => ({ documentosConfigurado: vi.fn() }));
vi.mock("../../data/auth", () => ({ ouvirUsuario: vi.fn(), entrar: vi.fn(), sair: vi.fn() }));
vi.mock("../../data/anexos", async (original) => ({
  ...(await original<typeof import("../../data/anexos")>()),
  ouvirAnexos: vi.fn(),
  registrarAnexo: vi.fn(),
}));
vi.mock("../../data/googleToken", () => ({
  prepararToken: vi.fn(),
  tokenValido: vi.fn(() => true),
  obterToken: vi.fn(),
}));
vi.mock("../../data/drive", async (original) => ({
  ...(await original<typeof import("../../data/drive")>()),
  enviarArquivo: vi.fn(),
  baixarArquivo: vi.fn(),
}));

const mAuth = vi.mocked(auth);
const mAnexos = vi.mocked(anexos);
const mConfig = vi.mocked(config);

const LISTA: Anexo[] = [
  { id: "a1", nome: "[Trem]Berlim-Praga.pdf", tipo: "Passagem", driveId: "d1" },
  { id: "a2", nome: "[Hotel]Praga.pdf", tipo: "Hospedagem", driveId: "d2" },
];

function logado(email = "ana@example.com") {
  mAuth.ouvirUsuario.mockImplementation((cb) => {
    cb({ email });
    return () => {};
  });
}

function anonimo() {
  mAuth.ouvirUsuario.mockImplementation((cb) => {
    cb(null);
    return () => {};
  });
}

function anexosEmitem(lista: Anexo[]) {
  mAnexos.ouvirAnexos.mockImplementation((_slug, onDados) => {
    onDados(lista);
    return () => {};
  });
}

function anexosFalham(code?: string) {
  mAnexos.ouvirAnexos.mockImplementation((_slug, _onDados, onErro) => {
    const erro: ErroAnexos = Object.assign(new Error("x"), { code });
    onErro(erro);
    return () => {};
  });
}

beforeEach(() => {
  mConfig.documentosConfigurado.mockReturnValue(true);
  mAuth.entrar.mockResolvedValue(undefined);
  mAuth.sair.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("DocumentsSection — acesso", () => {
  it("sem configuração mostra o aviso", () => {
    mConfig.documentosConfigurado.mockReturnValue(false);
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByRole("heading", { name: "Documentos" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Documentos não configurados");
  });

  it("sem login pede para entrar com Google e não lê anexos", () => {
    anonimo();
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Entre com sua conta Google para ver os documentos.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(mAuth.entrar).toHaveBeenCalled();
    expect(mAnexos.ouvirAnexos).not.toHaveBeenCalled();
  });

  it("falha ao entrar mostra alerta; janela fechada pela pessoa não", async () => {
    anonimo();
    mAuth.entrar.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "auth/popup-closed-by-user" }));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    await Promise.resolve();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    mAuth.entrar.mockRejectedValueOnce(new Error("rede"));
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível entrar. Tente de novo.");
  });

  it("logado sem permissão mostra que a conta não tem acesso e permite sair", () => {
    logado("bia@example.com");
    anexosFalham("permission-denied");
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Esta conta não tem acesso aos documentos.")).toBeInTheDocument();
    expect(screen.getByText("bia@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(mAuth.sair).toHaveBeenCalled();
  });

  it("outro erro de leitura mostra aviso de falha", () => {
    logado();
    anexosFalham("unavailable");
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os documentos agora.");
  });
});

describe("DocumentsSection — lista", () => {
  it("assina os anexos do slug e lista nome, tipo e ações", () => {
    logado();
    anexosEmitem(LISTA);
    render(<DocumentsSection slug="praga" />);
    expect(mAnexos.ouvirAnexos).toHaveBeenCalledWith("praga", expect.any(Function), expect.any(Function));
    const itens = screen.getAllByRole("listitem");
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent("[Trem]Berlim-Praga.pdf");
    expect(itens[0]).toHaveTextContent("Passagem");
    expect(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar [Hotel]Praga.pdf" })).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
  });

  it("ao trocar de destino recomeça a lista", () => {
    logado();
    mAnexos.ouvirAnexos.mockImplementation((slug, onDados) => {
      if (slug === "praga") onDados(LISTA);
      return () => {};
    });
    const { rerender } = render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("[Hotel]Praga.pdf")).toBeInTheDocument();
    rerender(<DocumentsSection slug="viena" />);
    expect(mAnexos.ouvirAnexos).toHaveBeenCalledWith("viena", expect.any(Function), expect.any(Function));
    expect(screen.queryByText("[Hotel]Praga.pdf")).not.toBeInTheDocument();
    expect(screen.queryByText("[Trem]Berlim-Praga.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("Carregando documentos…")).toBeInTheDocument();
  });

  it("lista vazia mostra a mensagem", () => {
    logado();
    anexosEmitem([]);
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Nenhum documento anexado.")).toBeInTheDocument();
  });
});
