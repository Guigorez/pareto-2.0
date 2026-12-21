"use client";

import Link from "next/link";
import {
  AuroraBrand,
  type AuroraBrandSurface,
  type AuroraBrandVariant,
  type AuroraProduct,
} from "@/components/aurora/AuroraBrand";
import { cn } from "@/lib/utils";

/**
 * Marca exibida no chrome do app. Usa a assinatura completa do produto
 * (Pareto Aurora no desktop, Pareto Nala na web) e cai para o símbolo quando a
 * navegação está recolhida.
 *
 * `surface="dark"` seleciona o asset escuro do produto em vez de um filtro CSS,
 * preservando o símbolo Aurora colorido sobre a rail escura.
 */
export function ParetoBrand({
  collapsed = false,
  product,
  surface = "auto",
  variant,
}: {
  collapsed?: boolean;
  product?: AuroraProduct;
  surface?: AuroraBrandSurface;
  variant?: AuroraBrandVariant;
}) {
  const resolvedVariant: AuroraBrandVariant = variant ?? (collapsed ? "icon" : "full");
  const iconOnly = resolvedVariant === "icon";

  return (
    <Link
      href="/vendas"
      aria-label="Pareto · Vendas"
      className={cn(
        "inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
        iconOnly && "w-7 justify-center px-0",
      )}
    >
      <AuroraBrand
        product={product}
        variant={resolvedVariant}
        surface={surface}
        height={iconOnly ? 22 : 23}
        className="min-w-0"
      />
    </Link>
  );
}
