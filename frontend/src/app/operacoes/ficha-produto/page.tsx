import { Suspense } from "react";
import { Spinner } from "@/components/ui/spinner";
import { OperacoesProductFichaClient } from "@/app/vendas/inventario/[sku]/ProductDetailClient";

function FichaProdutoFallback() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-3 text-muted-foreground">
      <Spinner size="lg" variant="primary" />
      <span className="text-sm">Carregando ficha do produto...</span>
    </div>
  );
}

export default function FichaProdutoPage() {
  return (
    <Suspense fallback={<FichaProdutoFallback />}>
      <OperacoesProductFichaClient />
    </Suspense>
  );
}
