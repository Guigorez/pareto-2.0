"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ChevronDown,
  Search,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useRBAC } from "@/hooks/useRBAC";
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
} from "@/config/navigation";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

// ---------------------------------------------------------------------------
// NavItem Component
// ---------------------------------------------------------------------------
function NavItem({ item, isActive, isCollapsed }: { item: any, isActive: (href: string) => boolean, isCollapsed: boolean }) {
  const hasChildren = item.children && item.children.length > 0;
  const isChildActive = hasChildren && item.children.some((c: any) => isActive(c.href));
  const isSelfActive = item.href ? isActive(item.href) : false;
  
  const [isOpen, setIsOpen] = useState(isChildActive);
  
  useEffect(() => {
    if (isChildActive) setIsOpen(true);
  }, [isChildActive]);

  const prefersReducedMotion = useReducedMotion();
  const Icon = item.icon;

  if (hasChildren) {
    if (isCollapsed && item.href) {
      return (
        <li>
          <Tooltip delayDuration={100}>
            <TooltipTrigger asChild>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center justify-center rounded-md p-2 transition-colors",
                  isChildActive ? "bg-primary/12 text-primary dark:bg-primary/20" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" />}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} showArrow className="font-medium text-xs">
              {item.label}
            </TooltipContent>
          </Tooltip>
        </li>
      );
    }

    if (isCollapsed) {
      return (
        <li>
          <Tooltip delayDuration={100}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(!isOpen);
                }}
                className={cn(
                  "flex items-center justify-center rounded-md p-2 transition-colors w-full font-medium",
                  "hover:bg-muted text-muted-foreground hover:text-foreground",
                  isChildActive && "text-foreground font-medium"
                )}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} showArrow className="font-medium text-xs">
              {item.label}
            </TooltipContent>
          </Tooltip>
        </li>
      );
    }

    return (
      <li className="flex flex-col">
        <button
          onClick={() => {
            setIsOpen(!isOpen);
          }}
          className={cn(
            "flex items-center gap-2.5 rounded-md transition-colors w-full text-left font-medium px-3 h-8",
            "hover:bg-muted text-muted-foreground hover:text-foreground",
            isChildActive && "text-foreground font-medium"
          )}
        >
          {Icon && <Icon className="w-4 h-4 shrink-0" />}
          <span className="text-[13px] truncate flex-1">{item.label}</span>
          <ChevronDown
            className={cn(
              "w-3.5 h-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out",
              isOpen ? "rotate-180" : "rotate-0"
            )}
          />
        </button>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              key="subnav-accordion"
              initial={{ height: 0, opacity: 0 }}
              animate={{
                height: "auto",
                opacity: 1,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.15, ease: "easeOut" },
                    },
              }}
              exit={{
                height: 0,
                opacity: 0,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.1, ease: "easeIn" },
                    },
              }}
              className="overflow-hidden"
            >
              <motion.ul
                initial={{ y: -6, opacity: 0 }}
                animate={{
                  y: 0,
                  opacity: 1,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
                }}
                exit={{
                  y: -4,
                  opacity: 0,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.14, ease: "easeIn" },
                }}
                className="mt-0.5 flex flex-col gap-0.5 ml-[22px] pl-3 border-l border-border/50 py-0.5"
              >
                {item.children.map((child: any) => {
                  const ChildIcon = child.icon;
                  const childActive = isActive(child.href);
                  return (
                    <li key={child.href}>
                      <Link
                        href={child.href}
                        className={cn(
                          "flex items-center gap-2 rounded-md transition-colors px-2 h-7 w-full font-medium text-[13px]",
                          childActive
                            ? "bg-primary/12 text-primary font-semibold dark:bg-primary/20"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        {ChildIcon && <ChildIcon className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{child.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </motion.ul>
            </motion.div>
          )}
        </AnimatePresence>
      </li>
    );
  }

  if (isCollapsed) {
    return (
      <li>
        <Tooltip delayDuration={100}>
          <TooltipTrigger asChild>
            <Link
              href={item.href}
              className={cn(
                "flex items-center justify-center rounded-md p-2 transition-colors",
                isSelfActive
                  ? "bg-primary/12 text-primary font-semibold dark:bg-primary/20"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} showArrow className="font-medium text-xs">
            {item.label}
          </TooltipContent>
        </Tooltip>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={item.href}
        className={cn(
          "flex items-center gap-2.5 rounded-md transition-colors w-full font-medium px-3 h-8",
          isSelfActive
            ? "bg-primary/12 text-primary font-semibold dark:bg-primary/20"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        {Icon && <Icon className="w-4 h-4 shrink-0" />}
        <span className="text-[13px] truncate">{item.label}</span>
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isCollapsed } = useSidebar();
  const { open: openCommandPalette } = useCommandPalette();
  const { hasPermission } = useRBAC();
  const { config } = useThemeCustomizer();

  const isOffcanvas = config.sidebarCollapse === "offcanvas";
  const effectiveCollapsed = isCollapsed || config.sidebarCollapse === "icon";

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // ---- RBAC filtering (recursive for children) ----
  const filterRbacItem = useCallback((item: any): any => {
    const filter = (current: any): any => {
      if (current.children && current.children.length > 0) {
        const validChildren = current.children.map(filter).filter(Boolean);
        if (validChildren.length === 0) return null;
        return { ...current, children: validChildren };
      }
      if (current.permission && !hasPermission(current.permission as any)) {
        return null;
      }
      return current;
    };

    return filter(item);
  }, [hasPermission]);

  const navGroups = useMemo(() => {
    return IS_BETA ? filterBetaNavigation(NAVIGATION_GROUPS) : NAVIGATION_GROUPS;
  }, []);

  const permittedGroups = useMemo(() => {
    return navGroups
      .map((group: any) => {
        const allowedItems = group.items.map(filterRbacItem).filter(Boolean);
        if (allowedItems.length === 0) return null;
        return { ...group, items: allowedItems };
      })
      .filter(Boolean) as typeof NAVIGATION_GROUPS;
  }, [navGroups, filterRbacItem]);

  // ---- Active route detection ----
  const isActive = (href: string) => {
    if (href.startsWith("/configuracoes?tab=")) {
      const tab = href.split("?tab=")[1];
      const activeTab = searchParams.get("tab");
      return pathname === "/configuracoes" && (activeTab === tab || (tab === "geral" && !activeTab));
    }

    if (href === "/home") return pathname === "/" || pathname === "/home";

    if (href === "/vendas/planejamento") return pathname === href;
    if (href === "/vendas") {
      // Marketplace is kept as a legacy URL while its analysis is folded into
      // the Comercial dashboard. It should therefore keep the dashboard active.
      const siblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/planejamento"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/operacoes") {
      const siblings = ["/operacoes/inventario", "/operacoes/lisalog", "/operacoes/assistencia"];
      return pathname === "/operacoes" || (pathname.startsWith("/operacoes") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/marketing") {
      return pathname === "/marketing";
    }

    if (href === "/compras") {
      const siblings = ["/compras/pesquisa-importacao", "/compras/fabricas", "/compras/catalogo", "/compras/impostos", "/compras/planejamento"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/compras/catalogo") {
      // /compras/impostos remains a compatibility URL for Produtos & Catálogo.
      return pathname.startsWith("/compras/catalogo") || pathname.startsWith("/compras/impostos");
    }

    if (href === "/compras/fabricas") {
      return pathname.startsWith("/compras/fabricas");
    }

    if (href === "/financeiro") {
      const siblings = ["/financeiro/lancamentos", "/financeiro/marketplaces", "/financeiro/dre"];
      return pathname === "/financeiro" || (pathname.startsWith("/financeiro") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/tarefas") {
      const siblings = ["/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico"];
      return pathname === "/tarefas" || (pathname.startsWith("/tarefas") && !siblings.some(s => pathname.startsWith(s)));
    }

    return pathname.startsWith(href);
  };

  if (!mounted) return null;

  // ---- Render ----
  return (
    <aside
      className={cn(
        "fixed z-30 hidden md:flex flex-col transition-all duration-300",
        config.sidebarVariant === "inset" && "left-3 top-3 bottom-3 bg-transparent border-r-0",
        config.sidebarVariant === "sidebar" && "left-0 top-0 bottom-0 bg-sidebar border-r border-border rounded-none shadow-none",
        config.sidebarVariant === "floating" && "left-4 top-4 bottom-4 bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl shadow-xl",
        effectiveCollapsed ? "w-[60px]" : "w-60",
        isOffcanvas && "-translate-x-full"
      )}
    >
      {/* Logo Header */}
      <div className={cn("flex items-center w-full px-4 h-14 min-h-14", effectiveCollapsed && "px-2 justify-center")}>
        <Link href="/home" className="flex items-center focus:outline-hidden transition-opacity hover:opacity-85">
          {effectiveCollapsed ? (
            <img
              src="/logos/pareto-focus.svg"
              alt="Pareto"
              className="h-7 w-7 object-contain dark:invert"
            />
          ) : (
            <img
              src="/logos/pareto-focus-full.svg"
              alt="Pareto"
              className="h-8 w-auto object-contain dark:invert"
            />
          )}
        </Link>
      </div>

      {/* Search Bar */}
      <div className={cn("mb-3 shrink-0", effectiveCollapsed ? "px-2 flex justify-center" : "px-3")}>
        {effectiveCollapsed ? (
          <Tooltip delayDuration={100}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Abrir busca"
                onClick={openCommandPalette}
                className="h-8.5 w-8.5 flex items-center justify-center rounded-md border border-border/80 bg-white dark:bg-card hover:bg-muted/40 text-muted-foreground transition-all cursor-pointer group"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 group-hover:text-foreground transition-colors stroke-[1.75]" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} showArrow className="font-medium text-xs">
              Buscar <kbd className="ml-1 inline-flex h-4 items-center rounded bg-foreground/20 px-1 font-sans text-[10px] font-medium">⌘K</kbd>
            </TooltipContent>
          </Tooltip>
        ) : (
          <button
            type="button"
            aria-label="Abrir busca"
            onClick={openCommandPalette}
            className="w-full h-8.5 px-2.5 gap-2 flex items-center rounded-md border border-border/80 bg-white dark:bg-card hover:bg-muted/40 text-muted-foreground transition-all cursor-pointer text-left group"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 group-hover:text-foreground transition-colors stroke-[1.75]" />
            <span className="flex-1 text-[13px] font-normal text-muted-foreground group-hover:text-foreground transition-colors truncate">
              Buscar...
            </span>
            <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded bg-muted/80 px-1.5 font-sans text-[11px] font-medium text-muted-foreground tracking-tight">
              ⌘K
            </kbd>
          </button>
        )}
      </div>

      {/* Navigation Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-10 space-y-5 custom-scrollbar">
        {permittedGroups.map((group, index) => (
          <div key={index} className="flex flex-col">
            {!effectiveCollapsed && group.category && (
              <span className="px-3 mb-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {group.category}
              </span>
            )}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item: any) => (
                <NavItem
                  key={item.label}
                  item={item}
                  isActive={isActive}
                  isCollapsed={effectiveCollapsed}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>


    </aside>
  );
}
