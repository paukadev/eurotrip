import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as auth from "../../data/auth";
import * as anexos from "../../data/anexos";
import * as drive from "../../data/drive";
import * as config from "../../data/driveConfig";
import * as token from "../../data/googleToken";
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
const mDrive = vi.mocked(drive);
const mToken = vi.mocked(token);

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

  it("falha ao sair mostra alerta", async () => {
    logado();
    anexosFalham("permission-denied");
    mAuth.sair.mockRejectedValueOnce(new Error("x"));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair. Tente de novo.");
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

describe("DocumentsSection — envio", () => {
  function arquivo(nome = "[Hotel]Praga.pdf") {
    return new File(["%PDF"], nome, { type: "application/pdf" });
  }

  function preencher(tipo: string | null, file: File | null) {
    if (tipo !== null) fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: tipo } });
    if (file !== null) fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [file] } });
  }

  beforeEach(() => {
    logado();
    anexosEmitem(LISTA);
    mDrive.enviarArquivo.mockResolvedValue({ driveId: "novo-id" });
    mAnexos.registrarAnexo.mockResolvedValue(undefined);
  });

  it("oferece os quatro tipos e aceita PDF e imagens", () => {
    render(<DocumentsSection slug="praga" />);
    const opcoes = Array.from((screen.getByLabelText("Tipo") as HTMLSelectElement).options).map((o) => o.text);
    expect(opcoes).toEqual(["Escolha…", "Passagem", "Hospedagem", "Ingressos", "Outros"]);
    expect(screen.getByLabelText("Arquivo")).toHaveAttribute("accept", ".pdf,image/*");
  });

  it("sem tipo ou sem arquivo não envia", () => {
    render(<DocumentsSection slug="praga" />);
    preencher(null, arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha o tipo do documento.");

    preencher("Hospedagem", null);
    fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [] } });
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha um arquivo.");
    expect(mDrive.enviarArquivo).not.toHaveBeenCalled();
  });

  it("arquivo acima de 25 MB não é enviado", () => {
    render(<DocumentsSection slug="praga" />);
    const grande = arquivo();
    Object.defineProperty(grande, "size", { value: drive.LIMITE_BYTES + 1 });
    preencher("Hospedagem", grande);
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("O arquivo passa de 25 MB.");
    expect(mDrive.enviarArquivo).not.toHaveBeenCalled();
  });

  it("envia ao Drive, registra nome, tipo e driveId e limpa o formulário", async () => {
    render(<DocumentsSection slug="praga" />);
    const file = arquivo();
    preencher("Hospedagem", file);
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled();

    await waitFor(() =>
      expect(mAnexos.registrarAnexo).toHaveBeenCalledWith("praga", {
        nome: "[Hotel]Praga.pdf",
        tipo: "Hospedagem",
        driveId: "novo-id",
      }),
    );
    expect(mDrive.enviarArquivo).toHaveBeenCalledWith(file);
    await waitFor(() => expect(screen.getByLabelText("Tipo")).toHaveValue(""));
    expect((screen.getByLabelText("Arquivo") as HTMLInputElement).files?.length ?? 0).toBe(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("falha no Drive mostra alerta e não registra", async () => {
    mDrive.enviarArquivo.mockRejectedValue(new Error("403"));
    render(<DocumentsSection slug="praga" />);
    preencher("Passagem", arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível enviar o arquivo ao Drive. (403)");
    expect(mAnexos.registrarAnexo).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Anexar" })).toBeEnabled();
  });

  it("falha no registro avisa do arquivo órfão", async () => {
    mAnexos.registrarAnexo.mockRejectedValue(new Error("permission-denied"));
    render(<DocumentsSection slug="praga" />);
    preencher("Passagem", arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O arquivo foi para o Drive, mas não foi registrado. Avise quem cuida do banco.",
    );
  });
});

describe("DocumentsSection — visualizar e baixar", () => {
  const blob = new Blob(["%PDF"], { type: "application/pdf" });
  let criarUrl: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    logado();
    anexosEmitem(LISTA);
    mToken.tokenValido.mockReturnValue(true);
    mDrive.baixarArquivo.mockResolvedValue(blob);
    criarUrl = vi.fn(() => "blob:local/1");
    Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("visualizar abre a aba antes de buscar e depois aponta para o blob", async () => {
    const aba = { location: { href: "" }, close: vi.fn() };
    const abrir = vi.spyOn(window, "open").mockReturnValue(aba as unknown as Window);
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(abrir).toHaveBeenCalledWith("", "_blank");
    expect(abrir.mock.invocationCallOrder[0]).toBeLessThan(mDrive.baixarArquivo.mock.invocationCallOrder[0]);
    expect(mDrive.baixarArquivo).toHaveBeenCalledWith("d2");
    await waitFor(() => expect(aba.location.href).toBe("blob:local/1"));
    expect(criarUrl).toHaveBeenCalledWith(blob);
  });

  it("visualizar com token vencido só renova o acesso e pede novo toque", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockResolvedValue("t");
    const abrir = vi.spyOn(window, "open");
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(await screen.findByText("Acesso ao Drive liberado. Toque em Visualizar de novo.")).toBeInTheDocument();
    expect(abrir).not.toHaveBeenCalled();
    expect(mDrive.baixarArquivo).not.toHaveBeenCalled();
  });

  it("falha ao visualizar fecha a aba e mostra alerta", async () => {
    const aba = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(aba as unknown as Window);
    mDrive.baixarArquivo.mockRejectedValue(new Error("404"));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível abrir o documento.");
    expect(aba.close).toHaveBeenCalled();
  });

  it("baixar cria um link com o nome do arquivo e clica nele", async () => {
    const cliques: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      cliques.push(this);
    });
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar [Trem]Berlim-Praga.pdf" }));

    await waitFor(() => expect(cliques).toHaveLength(1));
    expect(mDrive.baixarArquivo).toHaveBeenCalledWith("d1");
    expect(cliques[0].download).toBe("[Trem]Berlim-Praga.pdf");
    expect(cliques[0].href).toBe("blob:local/1");
    expect(cliques[0].isConnected).toBe(false);
  });

  it("visualizar um tipo não seguro (SVG) fecha a aba e baixa o arquivo", async () => {
    mDrive.baixarArquivo.mockResolvedValue(new Blob(["<svg/>"], { type: "image/svg+xml" }));
    const aba = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(aba as unknown as Window);
    const cliques: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      cliques.push(this);
    });
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    await waitFor(() => expect(cliques).toHaveLength(1));
    expect(cliques[0].download).toBe("[Hotel]Praga.pdf");
    expect(aba.close).toHaveBeenCalled();
    expect(aba.location.href).toBe("");
  });

  it("falha ao baixar mostra alerta", async () => {
    mDrive.baixarArquivo.mockRejectedValue(new Error("500"));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar [Trem]Berlim-Praga.pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível baixar o documento.");
  });
});
