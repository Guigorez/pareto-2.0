"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Transition } from "framer-motion";
import {
  AuroraBrand,
  type AuroraBrandSurface,
  type AuroraBrandVariant,
  type AuroraProduct,
} from "@/components/aurora/AuroraBrand";
import { cn } from "@/lib/utils";

const MotionLink = motion.create(Link);
const BRAND_TAP_SPRING: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 26,
  mass: 0.55,
};
const BRAND_SWAP_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 26,
  mass: 0.7,
};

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
  const prefersReducedMotion = useReducedMotion();
  const resolvedVariant: AuroraBrandVariant = variant ?? (collapsed ? "icon" : "full");
  const iconOnly = resolvedVariant === "icon";

  return (
    <MotionLink
      href="/vendas"
      aria-label="Pareto · Vendas"
      whileHover={prefersReducedMotion ? undefined : { scale: 1.015 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
      transition={prefersReducedMotion ? { duration: 0 } : BRAND_TAP_SPRING}
      className={cn(
        "inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
        iconOnly && "w-7 justify-center px-0",
      )}
    >
      <motion.span
        key={resolvedVariant}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : BRAND_SWAP_SPRING}
        className="inline-flex min-w-0 items-center"
      >
        <AuroraBrand
          product={product}
          variant={resolvedVariant}
          surface={surface}
          height={iconOnly ? 22 : 23}
          className="min-w-0"
        />
      </motion.span>
    </MotionLink>
  );
}
