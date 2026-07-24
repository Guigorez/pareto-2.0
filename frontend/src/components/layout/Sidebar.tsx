"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge";
import { 
  Zap,
  Target,
  Home, 
  BarChart2, 
  Package, 
  Megaphone, 
  ShoppingCart, 
  LayoutDashboard, 
  FileText, 
  PlusCircle, 
  Globe, 
  List, 
  Users, 
  CheckSquare, 
  Settings, 
  HelpCircle,
  Search,
  ChevronDown,
  MoreHorizontal,
  Bell,
  Boxes,
  PanelLeftOpen,
  PanelLeftClose,
  ShieldCheck,
  User,
  LifeBuoy,
  LogOut,
  Lock,
  Sun,
  Moon,
  X,
  ShoppingBag,
  Telescope,
  Rocket,
  Network,
  Truck,
  PieChart,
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
  Wrench
} from "lucide-react";
import { NotificationMenu } from "./NotificationMenu";
import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";

import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { useRBAC } from "@/hooks/useRBAC";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
// @ts-ignore
import Cookies from "js-cookie";
import api from "@/services/api";
import { PERMISSIONS } from "@/config/permissions";

const baseNavGroups = [
  {
    category: "",
    items: [
      { label: "Home", href: "/home", icon: Home, permission: PERMISSIONS.PAGE_HOME },
      { label: "Tarefas", href: "/tarefas", icon: CheckSquare, permission: PERMISSIONS.PAGE_TASKS },
    ],
  },
  {
    category: "Vendas",
    items: [
      { label: "Vendas", href: "/vendas", icon: TrendingUp, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
      { label: "Painel de Produto", href: "/vendas/painel-produto", icon: LineChart, permission: PERMISSIONS.PAGE_SALES_PRODUCT_PANEL },
      { label: "Luneta", href: "/vendas/luneta", icon: Telescope, permission: PERMISSIONS.PAGE_SALES_GOALS },
      { label: "Viabilidade de Margem", href: "/vendas/viabilidade-margem", icon: Calculator, permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL },
      { label: "Inventário", href: "/vendas/inventario", icon: Boxes, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
      { label: "Planejamento", href: "/vendas/planejamento", icon: Compass, permission: PERMISSIONS.PAGE_SALES_SOP },
      { label: "Logística & Etiquetas", href: "/vendas/lisalog", icon: Package, permission: PERMISSIONS.PAGE_FINANCE_LISALOG },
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
      { label: "Dashboard", href: "/marketing", icon: LayoutDashboard, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
      { label: "Central de Ads", href: "/marketing/ads", icon: Megaphone, permission: PERMISSIONS.PAGE_MARKETING_ADS },
    ],
  },
  {
    category: "Compras",
    items: [
      { label: "Importação", href: "/compras", icon: Ship, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
      { label: "Pesquisa de importação", href: "/compras/pesquisa-importacao", icon: Search, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
      { label: "Fábricas e Fornecedores", href: "/compras/fabricas", icon: Factory, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
    ],
  },
  {
    category: "Financeiro & Gestão",
    items: [
      { label: "Finanças", href: "/financeiro", icon: LayoutDashboard, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
      { label: "Lançamentos", href: "/financeiro/lancamentos", icon: ArrowRightLeft, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
      { label: "Reunião Mensal", href: "/financeiro/dre", icon: TrendingUp, permission: PERMISSIONS.PAGE_FINANCE_DRE },
      { label: "Dashboard DRE", href: "/reuniao", icon: Presentation, permission: PERMISSIONS.PAGE_FINANCE_MEETING },
      { label: "Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
    ],
  },
  {
    category: "Sistema",
    items: [
      { label: "Suporte", href: "/suporte", icon: HelpCircle, permission: PERMISSIONS.PAGE_SYSTEM_SUPPORT },
      { label: "Configuração", href: "/configuracoes", icon: Settings, permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS },
    ],
  },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home",
  "/vendas",
  "/vendas/painel-produto",
  "/vendas/luneta",
  "/vendas/viabilidade-margem",
  "/vendas/inventario",
  "/financeiro",
  "/financeiro/dre",
  "/financeiro/lancamentos",
  "/financeiro/marketplaces",
  "/vendas/lisalog",
  "/reuniao",
  "/tarefas",
  "/configuracoes",
  "/suporte",
  "/marketing",
  "/marketing/ads",
  "/vendas/produtos",
  "/compras",
  "/compras/pesquisa-importacao",
  "/compras/fabricas",
  "/vendas/planejamento",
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

export function Sidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout, companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();
  const { hasPermission } = useRBAC();
  const { isOpen, setOpen, open: openCommandPalette } = useCommandPalette();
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

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/" || pathname === "/home";
    
    if (href === "/vendas") {
      const salesSiblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/produtos", "/vendas/inventario", "/vendas/planejamento", "/vendas/painel-produto", "/vendas/lisalog"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !salesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/marketing") {
      const marketingSiblings = ["/marketing/ads"];
      return pathname === "/marketing" || (pathname.startsWith("/marketing") && !marketingSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/compras") {
      const purchasesSiblings = ["/compras/pesquisa-importacao"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !purchasesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/financeiro") {
      const financeSiblings = ["/financeiro/dre", "/financeiro/lancamentos", "/financeiro/marketplaces"];
      return pathname === "/financeiro" || (pathname.startsWith("/financeiro") && !financeSiblings.some(s => pathname.startsWith(s)));
    }

    return pathname.startsWith(href);
  };


  if (!mounted) {
    return (
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-white/[0.08] bg-[#000000] transition-all duration-300 md:flex",
          isCollapsed ? "w-20" : "w-[228px]"
        )}
      >
        <div className="flex w-full flex-col bg-[#000000]" />
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden border-r border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] transition-all duration-300 md:flex",
        isCollapsed ? "w-20" : "w-[228px]"
      )}
    >
      <div className="flex w-full flex-col bg-white dark:bg-[#000000]">
        
        {/* Top Section: Company Switcher & Search */}
        <div className={cn("px-4 pt-4 flex flex-col gap-3", isCollapsed && "px-3")}>
          
          {/* Header Row: Company Switcher & Toggle */}
          {isCollapsed ? (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={toggleSidebar}
                    className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 dark:bg-white/[0.04] text-slate-400 dark:text-white/40 hover:text-slate-600 dark:text-white/60 transition-colors shrink-0"
                  >
                    <PanelLeftOpen className="h-[13px] w-[13px]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="rounded-lg border-slate-100 dark:border-white/[0.04] bg-slate-900 dark:bg-white/[0.08] text-white font-medium text-xs shadow-vercel">
                  Expandir menu
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex-1 min-w-0">
                <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
                  <SelectTrigger
                    hideChevron
                    className="h-9 w-full rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#000000] px-3 text-left transition-all hover:bg-slate-50 dark:bg-[#0a0a0a] focus:ring-0"
                  >
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-[#ededed] tracking-tight py-1">
                      {activeCompany ? activeCompany.trading_name || activeCompany.name : "Pareto"}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400 dark:text-white/40 shrink-0" />
                  </SelectTrigger>

                  <SelectContent
                    position="popper"
                    sideOffset={8}
                    className="w-[15rem] rounded-xl border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] p-1.5 shadow-vercel"
                  >
                    <div className="px-2 py-1.5 text-[10px] font-bold text-slate-400 dark:text-white/40 uppercase tracking-widest">
                      Suas Organizações
                    </div>
                    {companies?.map((company) => (
                      <SelectItem
                        key={company.id}
                        value={company.slug}
                        className="rounded-lg py-2 focus:bg-slate-50 dark:bg-[#0a0a0a] cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-900 dark:text-[#ededed]">
                              {company.trading_name || company.name}
                            </div>
                          </div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={toggleSidebar}
                      className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 dark:bg-white/[0.04] text-slate-400 dark:text-white/40 hover:text-slate-600 dark:text-white/60 transition-colors shrink-0"
                    >
                      <PanelLeftClose className="h-[13px] w-[13px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="rounded-lg border-slate-100 dark:border-white/[0.04] bg-slate-900 dark:bg-white/[0.08] text-white font-medium text-xs shadow-vercel">
                    Recolher menu
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          )}

          {/* Search Trigger (Below Switcher) — with floating dropdown */}
          <div className="relative">
            <button
              onClick={openCommandPalette}
              className={cn(
                "group flex h-9 w-full items-center justify-between rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#000000] px-2.5 text-left transition-all hover:bg-slate-50 dark:bg-[#0a0a0a]",
                isCollapsed && "w-9 justify-center px-0 border-none bg-transparent hover:bg-slate-50 dark:bg-[#0a0a0a]"
              )}
            >
              <div className={cn("flex items-center gap-2 min-w-0", isCollapsed && "gap-0")}>
                <Search className={cn("h-3.5 w-3.5 text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:text-white/60", isCollapsed && "h-[13px] w-[13px]")} />
                {!isCollapsed && (
                  <span className="truncate text-sm font-medium text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:text-white/60">
                    {t("sidebar.search") as string}
                  </span>
                )}
              </div>
              {!isCollapsed && (
                <div className="flex items-center gap-1 rounded bg-slate-50 dark:bg-[#0a0a0a] px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-400 dark:text-white/40 border border-slate-100 dark:border-white/[0.04]">
                  <span className="text-[10px]">⌘</span>
                  <span>K</span>
                </div>
              )}
            </button>

            {/* Floating search dropdown */}
            {isOpen && (
              <div 
                className="absolute left-0 top-0 w-[380px] z-50 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#000000] shadow-2xl overflow-hidden" 
                style={{ maxHeight: 'calc(100vh - 40px)' }}
              >
                <CommandPalette />
              </div>
            )}
          </div>
        </div>

        {/* Navigation */}
        <div className={cn("mt-2 flex-1 overflow-y-auto custom-scrollbar px-4 pb-4", isCollapsed && "px-3 mt-4")}>
          <nav className="space-y-6">
            {permittedGroups.map((group, index) => (
              <div key={index} className="space-y-1.5">
                {index > 0 && (
                  <div className="mx-2 my-3 h-px bg-slate-100 dark:bg-white/[0.04]" />
                )}

                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <NavItem
                        key={item.href}
                        item={item}
                        isActive={active}
                        isCollapsed={isCollapsed}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* User Footer */}
        <div className={cn("mt-auto border-t border-slate-100 dark:border-white/[0.04] p-4", isCollapsed && "px-3")}>
          <div className="flex items-center justify-between gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex items-center gap-3 rounded-lg transition-colors hover:bg-slate-50 dark:bg-[#0a0a0a] min-w-0 flex-1",
                    isCollapsed && "h-9 w-9 justify-center flex-none"
                  )}
                >
                  <Avatar className="h-6 w-6 border border-slate-100 dark:border-white/[0.04] shrink-0">
                    <AvatarImage src={currentUser?.avatar} className="object-cover" />
                    <AvatarFallback className="bg-slate-50 dark:bg-[#0a0a0a] text-slate-600 dark:text-white/60 text-[10px] font-bold">
                      {currentUser?.name?.[0].toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>

                  {!isCollapsed && (
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-[#ededed] tracking-tight">
                      {currentUser?.nickname || currentUser?.name?.split(' ')[0].toLowerCase() || 'user'}
                    </span>
                  )}
                </button>
              </PopoverTrigger>

              <PopoverContent
                side="right"
                align="end"
                sideOffset={12}
                className="w-64 rounded-xl border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] p-1.5 shadow-xl"
              >
                <div className="px-3 py-3 border-b border-slate-100 dark:border-white/[0.04] mb-1.5 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#ededed] truncate max-w-[130px]">{currentUser?.name}</div>
                    <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50">
                      <ShieldCheck className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-widest">{currentUser?.role === 'admin' ? t("sidebar.admin") : currentUser?.role || t("sidebar.user")}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-white/40 font-mono truncate">{currentUser?.email}</div>
                </div>
                
                <Link
                  href="/configuracoes?tab=perfil"
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 dark:text-white/60 transition-colors hover:bg-slate-50 dark:bg-[#0a0a0a] hover:text-slate-900 dark:text-[#ededed]"
                >
                  <User className="h-4 w-4" />
                  {t("sidebar.profile") as string}
                </Link>

                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-600 dark:text-white/60 transition-colors hover:bg-slate-50 dark:bg-[#0a0a0a] hover:text-slate-900 dark:text-[#ededed] cursor-pointer">
                  <div className="flex items-center gap-3">
                    <Globe className="h-4 w-4" />
                    <span>{t("sidebar.languageAndCurrency")}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 uppercase">{currentUser?.language?.split('-')[0] || 'PT'} • {currentUser?.currency || 'BRL'}</span>
                </div>

                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-600 dark:text-white/60 hover:bg-slate-50 dark:bg-[#0a0a0a] hover:text-slate-900 dark:text-[#ededed]">
                  <div className="flex items-center gap-3">
                    {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                    <span>{t("sidebar.darkMode")}</span>
                  </div>
                  <Switch 
                    className="scale-75 origin-right" 
                    checked={theme === "dark"} 
                    onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")} 
                  />
                </div>

                <Link
                  href="/suporte"
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 dark:text-white/60 transition-colors hover:bg-slate-50 dark:bg-[#0a0a0a] hover:text-slate-900 dark:text-[#ededed]"
                >
                  <LifeBuoy className="h-4 w-4" />
                  {t("sidebar.support") as string}
                </Link>

                <div className="my-1.5 h-px bg-slate-100 dark:bg-white/[0.04] mx-1" />

                <Button
                  variant="ghost"
                  className="flex h-9 w-full justify-start gap-3 rounded-lg px-3 py-2 text-sm font-medium text-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                  onClick={logout}
                >
                  <LogOut className="h-4 w-4" />
                  {t("sidebar.logout") as string}
                </Button>

                <div className="mt-2 flex items-center justify-center gap-1.5 px-3 py-1.5">
                    <Lock className="h-3 w-3 text-emerald-500" />
                    <span className="text-[9px] text-slate-400 dark:text-white/40 uppercase tracking-widest font-semibold">{t("sidebar.secureConnection") as string}</span>
                </div>
              </PopoverContent>
            </Popover>

            {!isCollapsed && (
              <div className="flex items-center gap-1">
                <button className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] text-slate-500 dark:text-white/50 transition-all hover:bg-slate-50 dark:bg-[#0a0a0a] hover:text-slate-900 dark:text-[#ededed]">
                  <MoreHorizontal className="h-[13px] w-[13px]" />
                </button>
                <NotificationMenu />
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  item,
  isActive,
  isCollapsed,
}: {
  item: any;
  isActive: boolean;
  isCollapsed: boolean;
}) {
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={item.href}
            className={cn(
              "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-all duration-200 border",
              isCollapsed && "w-9 justify-center px-0",
              isActive
                ? "bg-slate-100 dark:bg-white/[0.04] text-slate-900 dark:text-[#ededed] border-slate-200 dark:border-white/[0.08]"
                : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:text-[#ededed] hover:bg-slate-50 dark:bg-[#0a0a0a]/50 border-transparent"
            )}
          >
            {item.icon && (
              <item.icon 
                className={cn(
                  "h-[13px] w-[13px] shrink-0 transition-colors",
                  isActive ? "text-slate-900 dark:text-[#ededed]" : "text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:text-white/60"
                )} 
              />
            )}
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {isCollapsed && !item.icon && (
              <span className="text-[10px] font-bold text-slate-400 dark:text-white/40">
                {item.label.substring(0, 1).toUpperCase()}
              </span>
            )}
          </Link>
        </TooltipTrigger>

        {isCollapsed && (
          <TooltipContent side="right" className="rounded-lg border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] font-medium text-slate-900 dark:text-[#ededed] shadow-vercel">
            {item.label}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
}
