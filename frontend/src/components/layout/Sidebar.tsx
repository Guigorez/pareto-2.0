"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ChevronDown,
  ChevronsUpDown,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";
import { useRBAC } from "@/hooks/useRBAC";
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
} from "@/config/navigation";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

const getCompanyLogo = (slugOrName?: string) => {
  const name = slugOrName?.toLowerCase() || '';
  if (name.includes('animo')) return '/animoshop-logo.png';
  if (name.includes('novoon')) return '/novooon-logo.png';
  return '/novooon-logo.png';
};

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

  const Icon = item.icon;

  if (hasChildren) {
    if (isCollapsed && item.href) {
      return (
        <li>
          <Link
            href={item.href}
            className={cn(
              "flex items-center justify-center rounded-md p-2 transition-colors",
              isChildActive ? "bg-primary/12 text-primary dark:bg-primary/20" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            title={item.label}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
          </Link>
        </li>
      )
    }

    return (
      <li className="flex flex-col">
        <button
          onClick={() => {
            setIsOpen(!isOpen);
          }}
          className={cn(
            "flex items-center gap-2.5 rounded-md transition-colors w-full text-left font-medium",
            isCollapsed ? "justify-center p-2" : "px-3 h-8",
            "hover:bg-muted text-muted-foreground hover:text-foreground",
            isChildActive && "text-foreground font-medium"
          )}
          title={isCollapsed ? item.label : undefined}
        >
          {Icon && <Icon className="w-4 h-4 shrink-0" />}
          {!isCollapsed && (
            <>
              <span className="text-[13px] truncate flex-1">{item.label}</span>
              <ChevronDown className={cn("w-3.5 h-3.5 shrink-0 transition-transform text-muted-foreground", isOpen ? "rotate-180" : "")} />
            </>
          )}
        </button>
        {(!isCollapsed && isOpen) && (
          <ul className="mt-0.5 flex flex-col gap-0.5 ml-[22px] pl-3 border-l border-border/50">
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
          </ul>
        )}
      </li>
    );
  }

  return (
    <li>
      <Link
        href={item.href}
        className={cn(
          "flex items-center gap-2.5 rounded-md transition-colors w-full font-medium",
          isCollapsed ? "justify-center p-2" : "px-3 h-8",
          isSelfActive
            ? "bg-primary/12 text-primary font-semibold dark:bg-primary/20"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
        title={isCollapsed ? item.label : undefined}
      >
        {Icon && <Icon className="w-4 h-4 shrink-0" />}
        {!isCollapsed && <span className="text-[13px] truncate">{item.label}</span>}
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
  const { companies, activeCompany, handleCompanySwitch } = useUserContext();
  const { hasPermission } = useRBAC();
  const { config } = useThemeCustomizer();

  const effectiveCollapsed =
    config.sidebarCollapse === "icon"
      ? true
      : config.sidebarCollapse === "expanded"
      ? false
      : isCollapsed;

  const isOffcanvas = config.sidebarCollapse === "offcanvas";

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
    if (href === "/configuracoes?tab=auditoria") {
      return pathname === "/configuracoes" && searchParams.get("tab") === "auditoria";
    }

    if (href === "/configuracoes") {
      return pathname === href && searchParams.get("tab") !== "auditoria";
    }

    if (href === "/home") return pathname === "/" || pathname === "/home";

    if (href === "/vendas/planejamento") return pathname === href;
    if (href === "/vendas") {
      const siblings = ["/vendas/marketplace", "/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/inventario", "/vendas/planejamento", "/vendas/lisalog", "/vendas/assistencia"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/marketing") {
      return pathname === "/marketing";
    }

    if (href === "/compras") {
      const siblings = ["/compras/pesquisa-importacao", "/compras/fabricas", "/compras/catalogo", "/compras/impostos", "/compras/planejamento"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/financeiro") {
      const siblings = ["/financeiro/lancamentos", "/financeiro/marketplaces"];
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
      {/* Header / Company Selector */}
      <div className="flex items-center w-full px-3 h-12 min-h-[48px] mb-2">
        {/* Company Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex items-center w-full gap-2.5 rounded-lg hover:bg-muted/60 p-1.5 text-left border border-transparent hover:border-border/50 transition-all cursor-pointer",
                effectiveCollapsed && "justify-center border-none p-1"
              )}
            >
              <Avatar className={cn("shrink-0", effectiveCollapsed ? "w-7 h-7" : "w-6 h-6")}>
                <AvatarImage src={getCompanyLogo(activeCompany?.slug || activeCompany?.name)} />
                <AvatarFallback className="rounded-md">CO</AvatarFallback>
              </Avatar>
              {!effectiveCollapsed && (
                <div className="flex flex-col overflow-hidden flex-1">
                  <span className="text-[13px] font-semibold truncate text-foreground leading-tight">
                    {activeCompany ? (activeCompany.trading_name || activeCompany.name) : "Organização"}
                  </span>
                </div>
              )}
              {!effectiveCollapsed && <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={effectiveCollapsed ? "center" : "start"} className="w-[200px]">
            {companies?.map((company) => (
              <DropdownMenuItem
                key={company.id}
                onClick={() => handleCompanySwitch(company.slug)}
                className="flex items-center gap-2 cursor-pointer"
              >
                <Avatar className="w-5 h-5 rounded-md">
                  <AvatarImage src={getCompanyLogo(company.slug || company.name)} />
                  <AvatarFallback className="rounded-md text-[10px]">CO</AvatarFallback>
                </Avatar>
                <span className="truncate text-[13px]">{company.trading_name || company.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 space-y-5 custom-scrollbar">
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
