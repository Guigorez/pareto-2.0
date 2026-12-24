import { Suspense } from "react";
import { Spinner } from "@/components/ui/spinner";
import { OperacoesProductFichaClient } from "@/app/vendas/inventario/[sku]/ProductDetailClient";

function FichaProdutoFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="ops-page-enter flex h-64 flex-col items-center justify-center gap-3 text-muted-foreground"
    >
      <Spinner size="lg" variant="primary" />
      <span className="text-sm">Carregando ficha do produto...</span>
      <span
        aria-hidden="true"
        className="h-1 w-40 overflow-hidden rounded-full bg-muted"
      >
        <span className="ops-loading-bar block h-full w-1/3 rounded-full bg-primary/40" />
      </span>
    </div>
  );
}

export default function FichaProdutoPage() {
  return (
    <Suspense fallback={<FichaProdutoFallback />}>
      <div className="ops-stagger-page w-full min-w-0">
        <OperacoesProductFichaClient />
      </div>
    </Suspense>
  );
}
