"use client";

import { useId } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { ChartNoAxesCombined, House, Landmark, LayoutGrid, SquareCheckBig } from "lucide-react";
import { PERMISSIONS } from "@/config/permissions";
import { resolveMobileTab } from "@/config/mobile-navigation";
import { useRBAC } from "@/hooks/useRBAC";
import { useSidebar } from "@/providers/SidebarProvider";
import styles from "./mobile-shell.module.css";

const destinations = [
  { id: "home", label: "Início", href: "/home", icon: House },
  { id: "commercial", label: "Vendas", href: "/vendas", icon: ChartNoAxesCombined, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
  { id: "work", label: "Trabalho", href: "/tarefas/meu-dia", icon: SquareCheckBig, permission: PERMISSIONS.PAGE_TASKS },
  { id: "finance", label: "Financeiro", href: "/financeiro", icon: Landmark, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const { hasPermission } = useRBAC();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const active = resolveMobileTab(pathname, isMobileOpen);
  const pillId = useId();
  const prefersReducedMotion = useReducedMotion();
  const pillTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.85 };
  const tapTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 520, damping: 30, mass: 0.6 };
  const whileTap = prefersReducedMotion ? undefined : { scale: 0.86 };
  const pill = (
    <motion.span
      layoutId={prefersReducedMotion ? undefined : `mobile-dock-pill-${pillId}`}
      className={styles.activePill}
      transition={pillTransition}
      aria-hidden="true"
    />
  );

  return (
    <LayoutGroup id={`mobile-dock-${pillId}`}>
      <nav aria-label="Navegação rápida móvel" className={styles.dock}>
        {destinations.map(item => {
          if ("permission" in item && !hasPermission(item.permission)) return null;
          const isActive = active === item.id;
          return (
            <Link key={item.id} href={item.href} className={styles.destination}
              aria-current={isActive ? "page" : undefined}>
              <motion.span className={styles.icon} whileTap={whileTap} transition={tapTransition}>
                {isActive && pill}
                <item.icon aria-hidden="true" />
              </motion.span>
              {item.label}
            </Link>
          );
        })}
        <button type="button" className={styles.destination} data-active={active === "menu"}
          aria-label="Abrir menu completo" aria-haspopup="dialog" aria-expanded={isMobileOpen}
          onClick={() => setMobileOpen(true)}>
          <motion.span className={styles.icon} whileTap={whileTap} transition={tapTransition}>
            {active === "menu" && pill}
            <LayoutGrid aria-hidden="true" />
          </motion.span>
          Menu
        </button>
      </nav>
    </LayoutGroup>
  );
}
