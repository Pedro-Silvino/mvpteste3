import { CopyButton } from "@/app/_components/copy-button";
import { Card, CHIP } from "@/app/painel/ui";
import { buildInsurerPackage, REQUIREMENT_STATUS_LABEL, type PackageInput, type RequirementStatus } from "@/lib/insurer-package";

const CHIP_BY_STATUS: Record<RequirementStatus, string> = { ok: CHIP.atende, parcial: CHIP.parcial, pendente: CHIP.nao_atende, sem_dado: CHIP.sem_dado };

// Subscription package for the broker: the four requirements an underwriter looks at and a plain-text opinion to paste into the quote.
// The PDF dossier stays with the client (the broker has no access to the client's storage), so the card says where to ask for it.
export function InsurerCard({ input }: { input: PackageInput }) {
  const pkg = buildInsurerPackage(input);
  return (
    <Card>
      <h2 className="text-lg font-bold text-n1">Pacote de Subscrição para Seguradora (Ciberseguro)</h2>
      <p className="mt-1 text-sm text-muted">Os requisitos que o subscritor costuma olhar, na data da checagem. Não garante aceitação nem indenização.</p>
      <ul className="mt-3 divide-y divide-line">
        {pkg.requirements.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
            <span className="max-w-xl text-sm">
              <span className="font-semibold text-n1">{r.label}</span>
              <span className="block text-xs text-muted">{r.detail}</span>
            </span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CHIP_BY_STATUS[r.status]}`}>{REQUIREMENT_STATUS_LABEL[r.status]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <CopyButton text={pkg.parecer} label="Copiar Parecer Técnico para Cotação" className="btn-primary" />
        <p className="text-xs text-muted">O dossiê em PDF fica com o cliente: peça a ele em Painel, Dossiê & Documentos.</p>
      </div>
    </Card>
  );
}
