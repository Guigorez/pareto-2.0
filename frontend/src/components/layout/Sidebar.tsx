"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  PanelLeftClose
} from "lucide-react";
import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import Cookies from "js-cookie";
import api from "@/services/api";

const baseNavGroups = [
  {
    category: "",
    items: [
      { label: "Home", href: "/home", icon: Home },
      { label: "Tarefas", href: "/tasks", icon: CheckSquare },
    ],
  },
  {
    category: "Vendas",
    items: [
      { label: "Vendas", href: "/sales", icon: BarChart2 },
      { label: "Painel de Produto", href: "/sales/product-panel", icon: LayoutDashboard },
      { label: "Luneta", href: "/sales/goals", icon: Target },
      { label: "Meta Rápida", href: "/sales/quick-goal", icon: Zap },
      { label: "Estoque", href: "/sales/inventory", icon: Boxes },
      { label: "S&OP Mestre", href: "/sales/sop", icon: Target },
      { label: "Perfil do Produto", href: "/sales/products", icon: Package },
    ],
  },
  {
    category: "Marketing",
    items: [
      { label: "Anúncios (ADS)", href: "/sales/ads", icon: Megaphone },
    ],
  },
  {
    category: "Compras",
    items: [
      { label: "Importação", href: "/purchases", icon: ShoppingCart },
      { label: "Pesquisa Rápida", href: "/purchases/quick-purchase", icon: Zap },
    ],
  },
  {
    category: "Financeiro & Gestão",
    items: [
      { label: "Dashboard", href: "/finance", icon: LayoutDashboard },
      { label: "Lançamentos", href: "/finance/postings", icon: PlusCircle },
      { label: "DRE (P&L)", href: "/finance/dre", icon: FileText },
      { label: "Reunião mensal", href: "/reuniao", icon: Users },
      { label: "Marketplaces", href: "/finance/marketplace", icon: Globe },
      { label: "Extrato LisaLog", href: "/finance/lisalog", icon: List },
    ],
  },
  {
    category: "Sistema",
    items: [
      { label: "Suporte", href: "/help", icon: HelpCircle },
      { label: "Configuração", href: "/settings", icon: Settings },
    ],
  },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home",
  "/sales",
  "/sales/product-panel",
  "/sales/goals",
  "/sales/quick-goal",
  "/sales/inventory",
  "/finance",
  "/finance/dre",
  "/finance/postings",
  "/finance/marketplace",
  "/finance/lisalog",
  "/reuniao",
  "/tasks",
  "/settings",
  "/help",
  "/sales/ads",
  "/sales/products",
  "/purchases",
  "/purchases/quick-purchase",
  "/sales/sop"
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
  const pathname = usePathname();
  const router = useRouter();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout } = useUserContext();
  const { open: openCommandPalette } = useCommandPalette();

  const [companies, setCompanies] = useState<any[]>([]);
  const [activeCompanySlug, setActiveCompanySlug] = useState<string>("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!currentUser) return;

    const fetchCompanies = async () => {
      try {
        const response = await api.get("/auth/me/companies");
        const fetchedCompanies = response.data;
        setCompanies(fetchedCompanies);

        let currentSlug = Cookies.get("pareto_company_slug");
        if (!currentSlug && fetchedCompanies.length > 0) {
          const defaultCompany =
            fetchedCompanies.find((company: any) => company.is_default) || fetchedCompanies[0];
          currentSlug = defaultCompany.slug;
          if (currentSlug) {
            Cookies.set("pareto_company_slug", currentSlug);
            window.location.reload();
          }
        }

        if (currentSlug) {
          setActiveCompanySlug(currentSlug);
        }
      } catch (error) {
        console.error("Failed to fetch companies", error);
      }
    };

    fetchCompanies();
  }, [currentUser]);

  const handleCompanySwitch = (slug: string) => {
    Cookies.set("pareto_company_slug", slug);
    setActiveCompanySlug(slug);
    window.location.reload();
  };

  const activeCompany = companies.find((company) => company.slug === activeCompanySlug);

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/" || pathname === "/home";
    
    if (href === "/sales") {
      const salesSiblings = ["/sales/goals", "/sales/quick-goal", "/sales/products", "/sales/ads", "/sales/inventory", "/sales/sop", "/sales/product-panel"];
      return pathname === "/sales" || (pathname.startsWith("/sales") && !salesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/purchases") {
      const purchasesSiblings = ["/purchases/quick-purchase"];
      return pathname === "/purchases" || (pathname.startsWith("/purchases") && !purchasesSiblings.some(s => pathname.startsWith(s)));
    }
    
    if (href === "/finance") {
      const financeSiblings = ["/finance/dre", "/finance/postings", "/finance/marketplace", "/finance/lisalog"];
      return pathname === "/finance" || (pathname.startsWith("/finance") && !financeSiblings.some(s => pathname.startsWith(s)));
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
        "fixed inset-y-0 left-0 z-40 hidden border-r border-slate-100 bg-white transition-all duration-300 md:flex",
        isCollapsed ? "w-20" : "w-[228px]"
      )}
    >
      <div className="flex w-full flex-col bg-white">
        
        {/* Top Section: Company Switcher & Search */}
        <div className={cn("px-4 pt-4 flex flex-col gap-3", isCollapsed && "px-3")}>
          
          {/* Header Row: Company Switcher & Toggle */}
          {isCollapsed ? (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={toggleSidebar}
                    className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
                  >
                    <PanelLeftOpen className="h-[13px] w-[13px]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="rounded-lg border-slate-100 bg-slate-900 text-white font-medium text-xs shadow-vercel">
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
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-left transition-all hover:bg-slate-50 focus:ring-0"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-sm font-semibold text-slate-900 tracking-tight">
                          {activeCompany ? activeCompany.trading_name || activeCompany.name : "Pareto"}
                        </span>
                        <Badge variant="secondary" className="h-4 px-1 text-[9px] font-bold uppercase tracking-wider bg-slate-100 text-slate-500 border-none">
                          {activeCompany?.slug === "pareto" ? "Admin" : activeCompany?.slug || "Pro"}
                        </Badge>
                      </div>
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0 ml-1" />
                    </div>
                  </SelectTrigger>

            <SelectContent
              position="popper"
              sideOffset={8}
              className="w-[15rem] rounded-xl border-slate-100 bg-white p-1.5 shadow-vercel"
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
              </div>
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={toggleSidebar}
                      className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
                    >
                      <PanelLeftClose className="h-[13px] w-[13px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="rounded-lg border-slate-100 bg-slate-900 text-white font-medium text-xs shadow-vercel">
                    Recolher menu
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          )}

          {/* Search Trigger (Below Switcher) */}
          <button
            onClick={openCommandPalette}
            className={cn(
              "group flex h-9 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 text-left transition-all hover:bg-slate-50",
              isCollapsed && "w-9 justify-center px-0 border-none bg-transparent hover:bg-slate-50"
            )}
          >
            <div className={cn("flex items-center gap-2 min-w-0", isCollapsed && "gap-0")}>
              <Search className={cn("h-3.5 w-3.5 text-slate-400 group-hover:text-slate-600", isCollapsed && "h-[13px] w-[13px]")} />
              {!isCollapsed && (
                <span className="truncate text-sm font-medium text-slate-400 group-hover:text-slate-600">
                  Pesquisar...
                </span>
              )}
            </div>
            {!isCollapsed && (
              <div className="flex items-center gap-1 rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-400 border border-slate-100">
                <span className="text-[10px]">⌘</span>
                <span>K</span>
              </div>
            )}
          </button>
        </div>

        {/* Navigation */}
        <div className={cn("mt-2 flex-1 overflow-y-auto custom-scrollbar px-4 pb-4", isCollapsed && "px-3 mt-4")}>
          <nav className="space-y-6">
            {navGroups.map((group, index) => (
              <div key={index} className="space-y-1.5">
                {index > 0 && (
                  <div className="mx-2 my-3 h-px bg-slate-100/60" />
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
        <div className={cn("mt-auto border-t border-slate-100 p-4", isCollapsed && "px-3")}>
          <div className="flex items-center justify-between gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex items-center gap-3 rounded-lg transition-colors hover:bg-slate-50 min-w-0 flex-1",
                    isCollapsed && "h-9 w-9 justify-center flex-none"
                  )}
                >
                  <Avatar className="h-6 w-6 border border-slate-100 shrink-0">
                    <AvatarImage src={currentUser?.avatar} className="object-cover" />
                    <AvatarFallback className="bg-slate-50 text-slate-600 text-[10px] font-bold">
                      {currentUser?.name?.[0].toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>

                  {!isCollapsed && (
                    <span className="truncate text-sm font-medium text-slate-900 tracking-tight">
                      {currentUser?.nickname || currentUser?.name?.split(' ')[0].toLowerCase() || 'user'}
                    </span>
                  )}
                </button>
              </PopoverTrigger>

              <PopoverContent
                side="right"
                align="end"
                sideOffset={12}
                className="w-56 rounded-xl border-slate-100 bg-white p-1.5"
              >
                <div className="px-3 py-2 border-b border-slate-100 mb-1">
                  <div className="text-sm font-semibold text-slate-900">{currentUser?.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono">{currentUser?.email}</div>
                </div>
                
                <Link
                  href="/settings?tab=profile"
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  Perfil
                </Link>

                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900">
                  <span>Modo escuro</span>
                  <Switch className="scale-75 origin-right" />
                </div>

                <div className="my-1.5 h-px bg-slate-100 mx-1" />

                <Button
                  variant="ghost"
                  className="flex h-9 w-full justify-start gap-3 rounded-lg px-3 py-2 text-sm font-medium text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                  onClick={logout}
                >
                  Sair
                </Button>
              </PopoverContent>
            </Popover>

            {!isCollapsed && (
              <div className="flex items-center gap-1">
                <button className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-100 bg-white text-slate-500 transition-all hover:bg-slate-50 hover:text-slate-900">
                  <MoreHorizontal className="h-[13px] w-[13px]" />
                </button>
                <button className="relative flex h-7 w-7 items-center justify-center rounded-full border border-slate-100 bg-white text-slate-500 transition-all hover:bg-slate-50 hover:text-slate-900">
                  <Bell className="h-[11px] w-[11px]" />
                  <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-blue-500 ring-2 ring-white" />
                </button>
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
              "group flex items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-all duration-200 border",
              isCollapsed && "h-9 w-9 justify-center p-0",
              isActive
                ? "bg-slate-100 text-slate-900 border-slate-200/50"
                : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/50 border-transparent"
            )}
          >
            {item.icon && (
              <item.icon 
                className={cn(
                  "h-[13px] w-[13px] shrink-0 transition-colors",
                  isActive ? "text-slate-900" : "text-slate-400 group-hover:text-slate-600"
                )} 
              />
            )}
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {isCollapsed && !item.icon && (
              <span className="text-[10px] font-bold text-slate-400">
                {item.label.substring(0, 1).toUpperCase()}
              </span>
            )}
          </Link>
        </TooltipTrigger>

        {isCollapsed && (
          <TooltipContent side="right" className="rounded-lg border-slate-100 bg-white font-medium text-slate-900 shadow-vercel">
            {item.label}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
}
