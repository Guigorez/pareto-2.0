const isDesktopExport = process.env.NEXT_PUBLIC_TAURI_BUILD === "1";

/**
 * Builds the href for an inventory SKU detail page.
 * In static desktop (Tauri) builds, routes through the static placeholder `_`
 * with `?sku=` so arbitrary SKUs work without pre-rendering every SKU at build time.
 */
export function getInventoryDetailHref(
  sku: string,
  section: "operacoes" | "vendas" = "operacoes"
): string {
  const encoded = encodeURIComponent(sku);
  if (isDesktopExport) {
    return `/${section}/inventario/_?sku=${encoded}`;
  }
  return `/${section}/inventario/${encoded}`;
}

/**
 * Builds the href for a Luneta period page (and its weekly/overview subroutes).
 * In static desktop (Tauri) builds, routes through the static placeholder `_`
 * with `?period=` so arbitrary periods work at runtime.
 */
export function getLunetaPeriodHref(
  period: string,
  subroute?: "weekly" | "overview"
): string {
  const encoded = encodeURIComponent(period);
  if (isDesktopExport) {
    return subroute
      ? `/vendas/luneta/_/${subroute}?period=${encoded}`
      : `/vendas/luneta/_?period=${encoded}`;
  }
  return subroute
    ? `/vendas/luneta/${encoded}/${subroute}`
    : `/vendas/luneta/${encoded}`;
}
