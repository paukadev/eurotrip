import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Toast } from "./Toast";

const regiao = () => screen.getByRole("status", { name: "Notificações" });

afterEach(() => {
  vi.useRealTimers();
});

describe("Toast", () => {
  it("mantém a região viva montada e vazia sem mensagem", () => {
    render(<Toast mensagem={null} onFechar={() => {}} />);
    expect(regiao()).toBeEmptyDOMElement();
  });

  it("mostra a mensagem e fecha sozinho depois de 4 s", () => {
    vi.useFakeTimers();
    const onFechar = vi.fn();
    render(<Toast mensagem={{ id: 1, texto: "Lembrete criado · Castelo" }} onFechar={onFechar} />);
    expect(regiao()).toHaveTextContent("Lembrete criado · Castelo");

    act(() => vi.advanceTimersByTime(3999));
    expect(onFechar).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("fecha ao toque", () => {
    const onFechar = vi.fn();
    render(<Toast mensagem={{ id: 1, texto: "Lembrete criado · Castelo" }} onFechar={onFechar} />);
    fireEvent.click(screen.getByRole("button", { name: /Lembrete criado/ }));
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("reinicia o tempo quando chega uma mensagem nova", () => {
    vi.useFakeTimers();
    const onFechar = vi.fn();
    const { rerender } = render(<Toast mensagem={{ id: 1, texto: "Primeiro" }} onFechar={onFechar} />);
    act(() => vi.advanceTimersByTime(3000));
    rerender(<Toast mensagem={{ id: 2, texto: "Segundo" }} onFechar={onFechar} />);
    act(() => vi.advanceTimersByTime(3000));
    expect(onFechar).not.toHaveBeenCalled();
    expect(regiao()).toHaveTextContent("Segundo");
  });
});
