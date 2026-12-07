"use client";

import { Component, Suspense, type ReactNode } from "react";

// Isola um bloco da tela: enquanto carrega mostra o esqueleto; se falhar, mostra só um aviso naquele cartão
// (o resto da página continua funcionando). Mensagem genérica: o detalhe do erro não vai para a tela.
class Boundary extends Component<{ label: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <p className="font-semibold text-n1">{this.props.label}</p>
        <p className="mt-1 text-sm text-muted">Não conseguimos carregar este bloco agora. O resto da página está funcionando.</p>
        <button type="button" onClick={() => this.setState({ failed: false })} className="btn-secondary mt-3">
          Tentar de novo
        </button>
      </div>
    );
  }
}

export function Block({ label, fallback, children }: { label: string; fallback: ReactNode; children: ReactNode }) {
  return (
    <Boundary label={label}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </Boundary>
  );
}
