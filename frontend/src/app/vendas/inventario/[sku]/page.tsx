import { Suspense } from "react";
import ProductDetailClient from "./ProductDetailClient";

export function generateStaticParams() {
  return [{ sku: "_" }];
}

function ProductDetailFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-[50svh] w-full max-w-[1480px] flex-col justify-center gap-4 px-5 py-10 sm:px-8"
    >
      <span className="sr-only">Carregando ficha do produto…</span>
      <div
        aria-hidden="true"
        className="grid gap-4 motion-safe:animate-pulse [animation-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none"
      >
        <div className="h-7 w-48 rounded-lg bg-muted/70" />
        <div className="h-3.5 w-72 max-w-full rounded-md bg-muted/50" />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="h-56 rounded-2xl bg-muted/50" />
          <div className="grid content-center gap-3">
            <div className="h-5 w-40 rounded-md bg-muted/60" />
            <div className="h-3.5 w-full rounded-md bg-muted/40" />
            <div className="h-3.5 w-4/5 rounded-md bg-muted/40" />
            <div className="h-9 w-36 rounded-lg bg-muted/50" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  return (
    <Suspense fallback={<ProductDetailFallback />}>
      <ProductDetailClient params={params} />
    </Suspense>
  );
}
