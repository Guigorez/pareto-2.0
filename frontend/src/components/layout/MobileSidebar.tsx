"use client";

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
import { useSandbox } from "@/providers/SandboxProvider";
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
  BarChart2, 
  BarChart3,
  PackageSearch,
  SlidersHorizontal,
  CalendarRange,
  CalendarDays,
  MousePointerClick,
  Sparkles,
  Container,
  Scale,
  Landmark,
  PiggyBank,
  Receipt,
  FileSpreadsheet,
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
  Wrench,
  FlaskConical,
  Bot
} from "lucide-react";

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
      { label: "Dashboard de Vendas", href: "/vendas", icon: BarChart3, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
      { label: "Raio-X do Produto", href: "/vendas/painel-produto", icon: PackageSearch, permission: PERMISSIONS.PAGE_SALES_PRODUCT_PANEL },
      { label: "Estoque Físico", href: "/vendas/inventario", icon: Package, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
      { label: "Luneta", href: "/vendas/luneta", icon: SlidersHorizontal, permission: PERMISSIONS.PAGE_SALES_GOALS },
      { label: "Viabilidade de Margem", href: "/vendas/viabilidade-margem", icon: Calculator, permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL },
      { label: "Planejamento (S&OP)", href: "/vendas/planejamento", icon: CalendarRange, permission: PERMISSIONS.PAGE_SALES_SOP },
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
      { label: "Calendário Promocional", href: "/marketing", icon: CalendarDays, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
      { label: "Performance de Ads", href: "/marketing/ads", icon: MousePointerClick, permission: PERMISSIONS.PAGE_MARKETING_ADS },
      { label: "Guilhermina AI", href: "/marketing/guilhermina", icon: Sparkles, permission: PERMISSIONS.PAGE_MARKETING_ADS },
    ],
  },
  {
    category: "Importação",
    items: [
      { label: "Gestão de Contêineres", href: "/compras", icon: Container, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
      { label: "Viabilidade de Importação", href: "/compras/pesquisa-importacao", icon: Scale, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
      { label: "Catálogo de Fábricas", href: "/compras/fabricas", icon: Factory, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
    ],
  },
  {
    category: "Financeiro & Gestão",
    items: [
      { label: "Posição Consolidada", href: "/financeiro", icon: PiggyBank, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
      { label: "Lançamentos", href: "/financeiro/lancamentos", icon: Receipt, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
      { label: "DRE Analítico", href: "/financeiro/dre", icon: FileSpreadsheet, permission: PERMISSIONS.PAGE_FINANCE_DRE },
      { label: "DRE Gráfico", href: "/reuniao", icon: PieChart, permission: PERMISSIONS.PAGE_FINANCE_MEETING },
      { label: "Conciliação de Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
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
  "/marketing/guilhermina",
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

export function MobileSidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const { hasPermission } = useRBAC();
  const { open: openCommandPalette } = useCommandPalette();
  const { currentUser, logout, companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();
  const { theme, setTheme } = useTheme();
  const { isSandbox, toggleSandbox } = useSandbox();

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
    
    if (href === "/vendas") {
      const salesSiblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/produtos", "/vendas/inventario", "/vendas/planejamento", "/vendas/painel-produto", "/vendas/lisalog"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !salesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/marketing") {
      const marketingSiblings = ["/marketing/ads", "/marketing/guilhermina"];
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
                            ? "bg-slate-100 text-slate-900 border-slate-200/50"
                            : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/50 border-transparent"
                        )}
                      >
                        {item.icon && (
                          <item.icon 
                            className={cn(
                              "h-[15px] w-[15px] shrink-0 transition-colors",
                              active ? "text-slate-900" : "text-slate-400 group-hover:text-slate-600"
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

        {/* Sandbox Toggle & User Footer */}
        <div className="mt-auto border-t border-slate-100 p-4 space-y-3">
          {/* Sandbox Toggle */}
          <div
            className="flex items-center justify-between rounded-lg px-2 py-2 transition-colors hover:bg-slate-50 cursor-pointer"
            onClick={toggleSandbox}
          >
            <div className="flex items-center gap-3">
              <FlaskConical className={cn("h-4 w-4 transition-colors", isSandbox ? "text-green-600" : "text-slate-400")} />
              <span className={cn("text-sm font-medium transition-colors", isSandbox ? "text-green-600" : "text-slate-500")}>
                Modo Teste (Sandbox)
              </span>
            </div>
            <Switch
              className="scale-75 origin-right"
              checked={isSandbox}
              onCheckedChange={toggleSandbox}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg transition-colors hover:bg-slate-50 px-2 py-2"
              >
                <Avatar className="h-8 w-8 border border-slate-100 shrink-0">
                  <AvatarImage src={currentUser?.avatar} className="object-cover" />
                  <AvatarFallback className="bg-slate-50 text-slate-600 text-xs font-bold">
                    {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                  </AvatarFallback>
                </Avatar>

                <div className="flex flex-col text-left overflow-hidden">
                  <span className="truncate text-sm font-medium text-slate-900 tracking-tight">
                    {currentUser?.nickname || currentUser?.name?.split(' ')[0] || 'User'}
                  </span>
                  <span className="truncate text-[10px] text-slate-400">{currentUser?.email}</span>
                </div>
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
                onClick={onClose}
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
                onClick={onClose}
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
        </div>
      </SheetContent>
    </Sheet>
  );
}
