"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { useUserContext } from "@/context/UserContext";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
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
  Boxes
} from "lucide-react";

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

export function MobileSidebar() {
  const pathname = usePathname();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const { open: openCommandPalette } = useCommandPalette();
  const { currentUser, logout, companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();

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
                Pesquisar...
              </span>
            </div>
          </button>
        </div>

        {/* Navigation */}
        <div className="mt-2 flex-1 overflow-y-auto px-4 pb-4">
          <nav className="space-y-6">
            {navGroups.map((group, index) => (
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
                          "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-all duration-200 border",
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

        {/* User Footer */}
        <div className="mt-auto border-t border-slate-100 p-4">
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
              side="top"
              align="start"
              className="w-56 rounded-xl border-slate-100 bg-white p-1.5 mb-2"
            >
              <Link
                href="/settings?tab=profile"
                onClick={() => setMobileOpen(false)}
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
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
              >
                Sair
              </Button>
            </PopoverContent>
          </Popover>
        </div>
      </SheetContent>
    </Sheet>
  );
}
