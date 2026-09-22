"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { useUserContext } from "@/context/UserContext";
import { useRBAC } from "@/hooks/useRBAC";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useTranslation } from "@/hooks/use-translation";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  toMobileNavigation,
} from "@/config/navigation";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, Search } from "lucide-react";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const navGroups = toMobileNavigation(
  IS_BETA ? filterBetaNavigation(NAVIGATION_GROUPS) : NAVIGATION_GROUPS,
);

export function MobileSidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const { hasPermission } = useRBAC();
  const { open: openCommandPalette } = useCommandPalette();
  const { companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();

  // Filter items based on RBAC permissions
  const permittedGroups = navGroups.map(group => {
    // Check permission for each item
    const allowedItems = group.items.filter(item => item.href && hasPermission(item.permission as any));
    
    // If no items in this group are allowed, hide the whole group
    if (allowedItems.length === 0) return null;
    
    // Return the group but only with the allowed items
    return {
      ...group,
      items: allowedItems
    };
  }).filter(Boolean) as typeof navGroups;

  const isActive = (href: string) => {
    if (href.startsWith("/configuracoes?tab=")) {
      const tab = href.split("?tab=")[1];
      const activeTab = searchParams.get("tab");
      return pathname === "/configuracoes" && (activeTab === tab || (tab === "geral" && !activeTab));
    }

    if (href === "/home") return pathname === "/" || pathname === "/home";

    if (href === "/vendas/planejamento") return pathname === href;
    if (href === "/vendas") {
      // Marketplace is a legacy URL whose destination now belongs to the
      // Comercial dashboard, so keep that dashboard highlighted.
      const salesSiblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/planejamento"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !salesSiblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/operacoes") {
      const operationsSiblings = ["/operacoes/inventario", "/operacoes/lisalog", "/operacoes/assistencia"];
      return pathname === "/operacoes" || (pathname.startsWith("/operacoes") && !operationsSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/marketing") {
      return pathname === "/marketing";
    }
    
    if (href === "/compras") {
      const purchasesSiblings = ["/compras/pesquisa-importacao", "/compras/fabricas", "/compras/catalogo", "/compras/impostos", "/compras/planejamento"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !purchasesSiblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/compras/catalogo") {
      return pathname.startsWith("/compras/catalogo") || pathname.startsWith("/compras/impostos");
    }

    if (href === "/compras/fabricas") {
      return pathname.startsWith("/compras/fabricas");
    }
    
    if (href === "/financeiro") {
      const financeSiblings = ["/financeiro/lancamentos", "/financeiro/marketplaces", "/financeiro/dre"];
      return pathname === "/financeiro" || (pathname.startsWith("/financeiro") && !financeSiblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/tarefas") {
      const taskSiblings = ["/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico"];
      return pathname === "/tarefas" || (pathname.startsWith("/tarefas") && !taskSiblings.some(s => pathname.startsWith(s)));
    }

    return pathname.startsWith(href);
  };

  return (
    <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent
        side="left"
        className="flex w-[88vw] flex-col border-r border-border bg-background p-0 shadow-none sm:w-[360px]"
      >
        <SheetHeader className="hidden">
           <SheetTitle>Menu</SheetTitle>
        </SheetHeader>

        {/* Top Section: Company Switcher & Search */}
        <div className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] flex flex-col gap-3">
          
          {/* Company Switcher */}
          <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
            <SelectTrigger
              hideChevron
              className="h-12 w-full rounded-xl border border-border bg-card px-3 text-left transition-colors hover:bg-muted focus:ring-0"
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-semibold text-foreground tracking-tight">
                      {activeCompany ? activeCompany.trading_name || activeCompany.name : "Pareto"}
                    </span>
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-bold uppercase tracking-wider bg-muted text-muted-foreground border-none">
                      {activeCompany?.slug === "pareto" ? "Admin" : activeCompany?.slug || "Pro"}
                    </Badge>
                  </div>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </div>
            </SelectTrigger>

            <SelectContent
              position="popper"
              sideOffset={8}
              className="w-[min(15rem,calc(100vw-2rem))] rounded-xl border-border bg-card p-1.5"
            >
              <div className="px-2 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                Suas Organizações
              </div>
              {companies?.map((company) => (
                <SelectItem
                  key={company.id}
                  value={company.slug}
                  className="min-h-11 rounded-lg py-2 focus:bg-muted cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-foreground">
                        {company.trading_name || company.name}
                      </div>
                      <div className="truncate text-xs text-muted-foreground font-mono tracking-tight uppercase">
                        {company.slug}
                      </div>
                    </div>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Search Trigger */}
          <button
            type="button"
            aria-label="Abrir busca"
            onClick={() => {
              setMobileOpen(false);
              openCommandPalette();
            }}
            className="group flex h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-3 text-left transition-colors hover:bg-muted"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Search className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
              <span className="truncate text-sm font-medium text-muted-foreground group-hover:text-foreground">
                {t("sidebar.search") as string}
              </span>
            </div>
          </button>
        </div>

        {/* Navigation */}
        <div className="mt-2 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <nav className="space-y-6">
            {permittedGroups.map((group, index) => (
              <div key={index} className="space-y-1.5">
                {index > 0 && (
                  <div className="mx-2 my-3 h-px bg-border" />
                )}
                {group.category && (
                  <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    {group.category}
                  </h3>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    if (!item.href) return null;
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "group flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors border",
                          active
                            ? "bg-primary/12 text-primary border-primary/20 font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/60 border-transparent"
                        )}
                      >
                        {item.icon && (
                          <item.icon 
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                            )} 
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>


      </SheetContent>
    </Sheet>
  );
}
