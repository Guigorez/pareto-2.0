"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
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
import { PERMISSIONS } from "@/config/permissions";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { 
  Zap,
  Target,
  Home, 
  Columns3,
  BarChart2, 
  BarChart3,
  SlidersHorizontal,
  CalendarRange,
  CircleDollarSign,
  CalendarDays,
  MousePointerClick,
  Sparkles,
  Container,
  Scale,
  Landmark,
  PiggyBank,
  Receipt,
  Package, 
  Megaphone, 
  ShoppingCart, 
  LayoutDashboard, 
  FileText, 
  PlusCircle, 
  Globe, 
  List, 
  Users, 
  Settings, 
  Search,
  ChevronDown,
  History,
  Boxes,
  MoreHorizontal,
  Bell,
  PanelLeftClose,
  ShieldCheck,
  User,
  LifeBuoy,
  LogOut,
  Lock,
  Sun,
  Moon,
  ShoppingBag,
  Telescope,
  Rocket,
  Network,
  Truck,
  ScrollText,
  Store,
  TrendingUp,
  LineChart,
  Calculator,
  Compass,
  Ship,
  ArrowRightLeft,
  Presentation,
  Warehouse,
  Factory,
  Wrench,
  FlaskConical,
  Bot
} from "lucide-react";

  const baseNavGroups = [
  {
    category: "",
    items: [
      { label: "Home", href: "/home", icon: Home, permission: PERMISSIONS.PAGE_HOME },
    ],
  },
  {
    category: "Tarefas",
    items: [
      { label: "Kanban", href: "/tarefas", icon: Columns3, permission: PERMISSIONS.PAGE_TASKS },
      { label: "To Do / Meu dia", href: "/tarefas/meu-dia", icon: List, permission: PERMISSIONS.PAGE_TASKS },
      { label: "Calendário", href: "/tarefas/calendario", icon: CalendarDays, permission: PERMISSIONS.PAGE_TASKS },
      { label: "Histórico", href: "/tarefas/historico", icon: History, permission: PERMISSIONS.PAGE_TASKS },
      { label: "Widget", href: "/widget", icon: LayoutDashboard, permission: PERMISSIONS.PAGE_TASKS },
    ],
  },
  {
    category: "Vendas",
    items: [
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
    category: "Pós-Venda",
    items: [
      { label: "Assistência Técnica", href: "/vendas/assistencia", icon: Wrench, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
    ],
  },
  {
    category: "Marketing",
    items: [
      { label: "Dashboard (Ads & Promos)", href: "/marketing", icon: CalendarDays, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
    ],
  },
  {
    category: "Importação",
    items: [
      { label: "Gestão de Contêineres", href: "/compras", icon: Container, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
      { label: "Catálogos & Sourcing", href: "/compras/catalogo", icon: Package, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
      { label: "Tributos & NCMs (Impostos)", href: "/compras/impostos", icon: Receipt, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
      { label: "Viabilidade de Importação", href: "/compras/pesquisa-importacao", icon: Scale, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
    ],
  },
  {
    category: "Financeiro & Gestão",
    items: [
      { label: "Posição Consolidada", href: "/financeiro", icon: PiggyBank, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
      { label: "Lançamentos", href: "/financeiro/lancamentos", icon: Receipt, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
      { label: "Conciliação de Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
    ],
  },
  {
    category: "Sistema",
    items: [
      { label: "Configuração", href: "/configuracoes", icon: Settings, permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS },
    ],
  },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home",
  "/vendas",
  "/vendas/luneta",
  "/vendas/viabilidade-margem",
  "/vendas/inventario",
  "/financeiro",
  "/financeiro/lancamentos",
  "/financeiro/marketplaces",
  "/vendas/lisalog",
  "/tarefas", "/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico", "/widget",
  "/configuracoes",
  "/marketing",
  "/compras",
  "/compras/catalogo",
  "/compras/impostos",
  "/compras/pesquisa-importacao",
  "/compras/fabricas",
  "/vendas/planejamento",
  "/vendas/planejamento-v2",
  "/vendas/assistencia"
];

const navGroups = IS_BETA
  ? baseNavGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => BETA_ALLOWED_ROUTES.includes(item.href)),
      }))
      .filter((group) => group.items.length > 0)
  : baseNavGroups;

export function MobileSidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const { hasPermission } = useRBAC();
  const { open: openCommandPalette } = useCommandPalette();
  const { currentUser, logout, companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();
  const { theme, setTheme } = useTheme();

  // Filter items based on RBAC permissions
  const permittedGroups = navGroups.map(group => {
    // Check permission for each item
    const allowedItems = group.items.filter(item => hasPermission(item.permission as any));
    
    // If no items in this group are allowed, hide the whole group
    if (allowedItems.length === 0) return null;
    
    // Return the group but only with the allowed items
    return {
      ...group,
      items: allowedItems
    };
  }).filter(Boolean) as typeof navGroups;

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/" || pathname === "/home";

    if (href === "/vendas/planejamento") return pathname === href;
    if (href === "/vendas/planejamento-v2") return pathname.startsWith(href);
    
    if (href === "/vendas") {
      const salesSiblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/inventario", "/vendas/planejamento", "/vendas/planejamento-v2", "/vendas/lisalog"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !salesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/marketing") {
      return pathname === "/marketing";
    }
    
    if (href === "/compras") {
      const purchasesSiblings = ["/compras/pesquisa-importacao", "/compras/fabricas", "/compras/catalogo", "/compras/impostos"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !purchasesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/financeiro") {
      const financeSiblings = ["/financeiro/lancamentos", "/financeiro/marketplaces"];
      return pathname === "/financeiro" || (pathname.startsWith("/financeiro") && !financeSiblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/tarefas") {
      const taskSiblings = ["/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico"];
      return pathname === "/tarefas" || (pathname.startsWith("/tarefas") && !taskSiblings.some(s => pathname.startsWith(s)));
    }

    return pathname.startsWith(href);
  };

  const onClose = () => setMobileOpen(false);

  return (
    <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent
        side="left"
        className="flex w-[88vw] flex-col border-r-0 bg-white p-0 shadow-none sm:w-[360px]"
      >
        <SheetHeader className="hidden">
           <SheetTitle>Menu</SheetTitle>
        </SheetHeader>

        {/* Top Section: Company Switcher & Search */}
        <div className="px-4 pt-6 flex flex-col gap-3">
          
          {/* Company Switcher */}
          <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
            <SelectTrigger
              hideChevron
              className="h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-left transition-all hover:bg-slate-50 focus:ring-0"
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-semibold text-slate-900 tracking-tight">
                      {activeCompany ? activeCompany.trading_name || activeCompany.name : "Pareto"}
                    </span>
                    <Badge variant="secondary" className="h-4 px-1 text-[9px] font-bold uppercase tracking-wider bg-slate-100 text-slate-500 border-none">
                      {activeCompany?.slug === "pareto" ? "Admin" : activeCompany?.slug || "Pro"}
                    </Badge>
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </div>
            </SelectTrigger>

            <SelectContent
              position="popper"
              sideOffset={8}
              className="w-[15rem] rounded-xl border-slate-100 bg-white p-1.5"
            >
              <div className="px-2 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                Suas Organizações
              </div>
              {companies?.map((company) => (
                <SelectItem
                  key={company.id}
                  value={company.slug}
                  className="rounded-lg py-2 focus:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {company.trading_name || company.name}
                      </div>
                      <div className="truncate text-[10px] text-slate-400 font-mono tracking-tight uppercase">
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
            onClick={() => {
              setMobileOpen(false);
              openCommandPalette();
            }}
            className="group flex h-9 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 text-left transition-all hover:bg-slate-50"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Search className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-600" />
              <span className="truncate text-sm font-medium text-slate-400 group-hover:text-slate-600">
                {t("sidebar.search") as string}
              </span>
            </div>
          </button>
        </div>

        {/* Navigation */}
        <div className="mt-2 flex-1 overflow-y-auto px-4 pb-4">
          <nav className="space-y-6">
            {permittedGroups.map((group, index) => (
              <div key={index} className="space-y-1.5">
                {index > 0 && (
                  <div className="mx-2 my-3 h-px bg-slate-100/60" />
                )}
                {group.category && (
                  <h3 className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    {group.category}
                  </h3>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-all duration-200 border",
                          active
                            ? "bg-primary/12 text-primary border-primary/20 font-semibold"
                            : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/50 border-transparent"
                        )}
                      >
                        {item.icon && (
                          <item.icon 
                            className={cn(
                              "h-[15px] w-[15px] shrink-0 transition-colors",
                              active ? "text-primary" : "text-slate-400 group-hover:text-slate-600"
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
