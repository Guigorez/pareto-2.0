"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useEffect, useMemo } from "react";
import {
  Home,
  Columns3,
  ListTodo,
  TrendingUp,
  Boxes,
  LineChart,
  Warehouse,
  Telescope,
  Calculator,
  Compass,
  Package,
  Wrench,
  LayoutDashboard,
  Megaphone,
  Ship,
  Factory,
  Search,
  ArrowRightLeft,
  Presentation,
  Store,
  Settings,
  FlaskConical,
  BarChart3,
  SlidersHorizontal,
  CalendarRange,
  CircleDollarSign,
  Truck,
  CalendarDays,
  AppWindow,
  MousePointerClick,
  Sparkles,
  Container,
  Scale,
  Landmark,
  PiggyBank,
  Receipt,
  Menu,
  ChevronDown,
  ChevronsUpDown,
  History,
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
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/config/permissions";
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider";

// ---------------------------------------------------------------------------
// Navigation data
// ---------------------------------------------------------------------------
const baseNavGroups = [
  {
    category: "",
    items: [
      { label: "Home", href: "/home", icon: Home, permission: PERMISSIONS.PAGE_HOME },
    ],
  },
  {
    category: "Menu",
    items: [
      {
        label: "Tarefas",
        href: "/tarefas",
        icon: Columns3,
        permission: PERMISSIONS.PAGE_TASKS,
        children: [
          { label: "Kanban", href: "/tarefas", icon: Columns3, permission: PERMISSIONS.PAGE_TASKS },
          { label: "To Do / Meu dia", href: "/tarefas/meu-dia", icon: ListTodo, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Calendário", href: "/tarefas/calendario", icon: CalendarDays, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Histórico", href: "/tarefas/historico", icon: History, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Widget", href: "/widget", icon: AppWindow, permission: PERMISSIONS.PAGE_TASKS },
        ],
      },
      {
        label: "Vendas",
        icon: TrendingUp,
        permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
        children: [
          { label: "Dashboard de Vendas", href: "/vendas", icon: BarChart3, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
          { label: "Estoque Físico", href: "/vendas/inventario", icon: Package, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
          { label: "Luneta", href: "/vendas/luneta", icon: SlidersHorizontal, permission: PERMISSIONS.PAGE_SALES_GOALS },
          { label: "Viabilidade de Margem", href: "/vendas/viabilidade-margem", icon: Calculator, permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL },
          { label: "Planejamento (S&OP)", href: "/vendas/planejamento", icon: CalendarRange, permission: PERMISSIONS.PAGE_SALES_SOP },
          { label: "Planejamento 360", href: "/vendas/planejamento-v2", icon: CircleDollarSign, permission: PERMISSIONS.PAGE_SALES_SOP },
          { label: "Expedição", href: "/vendas/lisalog", icon: Truck, permission: PERMISSIONS.PAGE_FINANCE_LISALOG },
        ],
      },
      {
        label: "Pós-Venda",
        icon: Wrench,
        permission: PERMISSIONS.PAGE_SALES_INVENTORY,
        children: [
          { label: "Assistência Técnica", href: "/vendas/assistencia", icon: Wrench, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
        ],
      },
      {
        label: "Marketing",
        icon: Megaphone,
        permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD,
        children: [
          { label: "Dashboard (Ads & Promos)", href: "/marketing", icon: CalendarDays, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
        ],
      },
      {
        label: "Importação",
        icon: Ship,
        permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
        children: [
          { label: "Gestão de Contêineres", href: "/compras", icon: Container, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Catálogos & Sourcing", href: "/compras/catalogo", icon: Package, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Tributos & NCMs (Impostos)", href: "/compras/impostos", icon: Receipt, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Viabilidade de Importação", href: "/compras/pesquisa-importacao", icon: Scale, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
        ],
      },
      {
        label: "Financeiro & Gestão",
        icon: Landmark,
        permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD,
        children: [
          { label: "Posição Consolidada", href: "/financeiro", icon: PiggyBank, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
          { label: "Lançamentos", href: "/financeiro/lancamentos", icon: Receipt, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
          { label: "Conciliação de Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
        ],
      },
      {
        label: "Sistema",
        icon: Settings,
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
        children: [
          { label: "Configuração", href: "/configuracoes", icon: Settings, permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS },
          { label: "Auditoria", href: "/configuracoes?tab=auditoria", icon: History, permission: PERMISSIONS.PAGE_SYSTEM_AUDIT },
        ],
      },
    ],
  },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home", "/vendas", "/vendas/estrategia", "/vendas/luneta",
  "/vendas/viabilidade-margem", "/vendas/inventario", "/financeiro", "/financeiro/relatorios",
  "/financeiro/lancamentos", "/financeiro/marketplaces",
  "/vendas/lisalog", "/tarefas", "/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico", "/widget", "/configuracoes",
  "/marketing", "/compras", "/compras/gestao",
  "/compras/catalogo", "/compras/impostos",
  "/compras/pesquisa-importacao", "/compras/fabricas", "/vendas/planejamento", "/vendas/planejamento-v2",
  "/vendas/assistencia", "/configuracoes?tab=auditoria",
];

const filterBetaItem = (item: any): any => {
  if (item.children && item.children.length > 0) {
    const validChildren = item.children.map(filterBetaItem).filter(Boolean);
    if (validChildren.length === 0) return null;
    return { ...item, children: validChildren };
  }
  if (item.href && !BETA_ALLOWED_ROUTES.includes(item.href)) {
    return null;
  }
  return item;
};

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
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout, companies, activeCompany, handleCompanySwitch } = useUserContext();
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
  const filterRbacItem = (item: any): any => {
    if (item.children && item.children.length > 0) {
      const validChildren = item.children.map(filterRbacItem).filter(Boolean);
      if (validChildren.length === 0) return null;
      return { ...item, children: validChildren };
    }
    if (item.permission && !hasPermission(item.permission as any)) {
      return null;
    }
    return item;
  };

  const navGroups = useMemo(() => {
    return baseNavGroups
      .map((group: any) => {
        const filteredItems = group.items
          .map((item: any) => (IS_BETA ? filterBetaItem(item) : item))
          .filter(Boolean);
        if (filteredItems.length === 0) return null;
        return { ...group, items: filteredItems };
      })
      .filter(Boolean) as typeof baseNavGroups;
  }, []);

  const permittedGroups = useMemo(() => {
    return navGroups
      .map((group: any) => {
        const allowedItems = group.items.map(filterRbacItem).filter(Boolean);
        if (allowedItems.length === 0) return null;
        return { ...group, items: allowedItems };
      })
      .filter(Boolean) as typeof baseNavGroups;
  }, [navGroups, hasPermission]);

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
    if (href === "/vendas/planejamento-v2") return pathname.startsWith(href);

    if (href === "/vendas") {
      const siblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/inventario", "/vendas/planejamento", "/vendas/planejamento-v2", "/vendas/lisalog", "/vendas/assistencia"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/marketing") {
      return pathname === "/marketing";
    }

    if (href === "/compras") {
      const siblings = ["/compras/pesquisa-importacao", "/compras/fabricas", "/compras/catalogo", "/compras/impostos"];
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
