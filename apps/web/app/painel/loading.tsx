import { CardSkeleton } from "./ui";

// Enquanto uma página do painel abre, a moldura (menu lateral) já está na tela; aqui vai só o esqueleto do conteúdo.
export default function PainelLoading() {
  return (
    <div aria-busy="true">
      <div aria-hidden className="mb-6 space-y-2">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-8 w-1/2" />
        <div className="skeleton h-4 w-2/3" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <CardSkeleton key={i} lines={1} />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <CardSkeleton lines={5} className="lg:col-span-2" />
        <CardSkeleton lines={4} />
      </div>
    </div>
  );
}
