"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

  return (
    <nav aria-label="Navegação rápida móvel" className={styles.dock}>
      {destinations.map(item => {
        if ("permission" in item && !hasPermission(item.permission)) return null;
        return (
          <Link key={item.id} href={item.href} className={styles.destination}
            aria-current={active === item.id ? "page" : undefined}>
            <span className={styles.icon}><item.icon aria-hidden="true" /></span>
            {item.label}
          </Link>
        );
      })}
      <button type="button" className={styles.destination} data-active={active === "menu"}
        aria-label="Abrir menu completo" aria-haspopup="dialog" aria-expanded={isMobileOpen}
        onClick={() => setMobileOpen(true)}>
        <span className={styles.icon}><LayoutGrid aria-hidden="true" /></span>
        Menu
      </button>
    </nav>
  );
}
