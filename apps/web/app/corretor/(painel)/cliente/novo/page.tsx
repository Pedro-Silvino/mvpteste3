import Link from "next/link";
import { Card, PageHeader } from "@/app/painel/ui";
import { ClientForm } from "./form";

export const metadata = { title: "Diagnóstico para um cliente — Sentinela" };

export default function NovoClientePage() {
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title="Diagnóstico para um cliente" subtitle="Você faz a parte do cliente: responde o questionário e acompanha o resultado. A empresa fica na sua carteira, em “Meus clientes”." />
      <Card>
        <ClientForm />
      </Card>
      <p className="text-center text-sm">
        <Link href="/corretor" className="link">
          Voltar para Meus clientes
        </Link>
      </p>
    </div>
  );
}
