import { Suspense } from "react";
import ProductDetailClient from "./ProductDetailClient";

export function generateStaticParams() {
  return [{ sku: "_" }];
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  return (
    <Suspense>
      <ProductDetailClient params={params} />
    </Suspense>
  );
}
