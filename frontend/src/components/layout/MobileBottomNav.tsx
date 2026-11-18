"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { House, Landmark, ListTodo, Menu, TrendingUp } from "lucide-react";

import { BareButton } from "@/components/ui/button";
import { PERMISSIONS } from "@/config/permissions";
import { isNavigationHrefActive } from "@/config/navigation";
import { useRBAC } from "@/hooks/useRBAC";
import { useSidebar } from "@/providers/SidebarProvider";
import { cn } from "@/lib/utils";

const COMMERCIAL_PREFIXES = [
  "/vendas/luneta",
  "/vendas/viabilidade-margem",
  "/vendas/planejamento",
];

const SECONDARY_PREFIXES = [
  "/compras",
  "/operacoes",
  "/marketing",
  "/configuracoes",
  "/vendas/inventario",
  "/vendas/lisalog",
  "/vendas/assistencia",
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { hasPermission } = useRBAC();
  const { isMobileOpen, setMobileOpen } = useSidebar();

  const isHomeActive =
    !isMobileOpen && isNavigationHrefActive("/home", pathname, searchParams);
  const isCommercialActive =
    !isMobileOpen &&
    (isNavigationHrefActive("/vendas", pathname, searchParams) ||
      COMMERCIAL_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      ));
  const isWorkActive = !isMobileOpen && pathname.startsWith("/tarefas");
  const isFinanceActive = !isMobileOpen && pathname.startsWith("/financeiro");
  const isMenuActive =
    isMobileOpen ||
    SECONDARY_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

  const navLinks = [
    {
      id: "home",
      label: "Início",
      href: "/home",
      icon: House,
      active: isHomeActive,
      visible: true,
    },
    {
      id: "commercial",
      label: "Comercial",
      href: "/vendas",
      icon: TrendingUp,
      active: isCommercialActive,
      visible: hasPermission(PERMISSIONS.PAGE_SALES_DASHBOARD),
    },
    {
      id: "work",
      label: "Trabalho",
      href: "/tarefas/meu-dia",
      icon: ListTodo,
      active: isWorkActive,
      visible: hasPermission(PERMISSIONS.PAGE_TASKS),
    },
    {
      id: "finance",
      label: "Financeiro",
      href: "/financeiro",
      icon: Landmark,
      active: isFinanceActive,
      visible: hasPermission(PERMISSIONS.PAGE_FINANCE_DASHBOARD),
    },
  ].filter((item) => item.visible);

  return (
    <nav
      aria-label="Navegação rápida móvel"
      className="fixed inset-x-0 bottom-0 z-30 flex md:hidden items-stretch justify-around border-t border-black/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      {navLinks.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={cn(
              "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[10px] transition-colors select-none",
              item.active
                ? "font-semibold text-zinc-950 dark:text-zinc-50"
                : "font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50",
            )}
          >
            {item.active && (
              <span
                className="absolute top-0 h-0.5 w-6 rounded-full bg-indigo-600 dark:bg-indigo-400"
                aria-hidden="true"
              />
            )}
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                item.active
                  ? "stroke-[2] text-indigo-600 dark:text-indigo-400"
                  : "stroke-[1.6]",
              )}
              aria-hidden="true"
            />
            <span className="truncate leading-none">{item.label}</span>
          </Link>
        );
      })}

      <BareButton
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir menu completo"
        aria-expanded={isMobileOpen}
        className={cn(
          "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[10px] transition-colors select-none cursor-pointer",
          isMenuActive
            ? "font-semibold text-zinc-950 dark:text-zinc-50"
            : "font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50",
        )}
      >
        {isMenuActive && (
          <span
            className="absolute top-0 h-0.5 w-6 rounded-full bg-indigo-600 dark:bg-indigo-400"
            aria-hidden="true"
          />
        )}
        <Menu
          className={cn(
            "size-4 shrink-0 transition-colors",
            isMenuActive
              ? "stroke-[2] text-indigo-600 dark:text-indigo-400"
              : "stroke-[1.6]",
          )}
          aria-hidden="true"
        />
        <span className="truncate leading-none">Menu</span>
      </BareButton>
    </nav>
  );
}
