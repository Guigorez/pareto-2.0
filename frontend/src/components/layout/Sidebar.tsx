"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  ChevronsUpDown,
  Headphones,
  LayoutGrid,
  LogOut,
  Megaphone,
  Network,
  PanelLeft,
  Settings,
  ShoppingBag,
  Sparkles,
  SquareCheckBig,
  Wallet,
  Boxes,
  PieChart,
  ArrowDownRight,
  Store,
  Users,
  Package,
  LayoutGrid as LayoutGridIcon,
  Shield,
  User,
  Users as UsersIcon,
  Database
} from "lucide-react";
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
import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";
import Cookies from "js-cookie";
import api from "@/services/api";

const baseNavGroups = [
  {
    category: "",
    items: [{ label: "Home", href: "/home", icon: LayoutGrid }],
  },
  {
    category: "Operacao",
    items: [
      { label: "Vendas", href: "/sales", icon: ShoppingBag },
      { label: "Perfil do Produto", href: "/sales/products", icon: Package },
      { label: "Anúncios (ADS)", href: "/sales/ads", icon: Megaphone },
    ],
  },
  {
    category: "Compras",
    items: [{ label: "Importação", href: "/purchases", icon: Package }],
  },
  {
    category: "Financeiro",
    items: [
      { label: "Dashboard", href: "/finance", icon: PieChart },
      { label: "DRE (P&L)", href: "/finance/dre", icon: ArrowDownRight },
      { label: "Lançamentos", href: "/finance/postings", icon: Wallet },
      { label: "Marketplaces", href: "/finance/marketplace", icon: Store },
      { label: "Extrato LisaLog", href: "/finance/lisalog", icon: Boxes },
    ],
  },
  {
    category: "Gestão",
    items: [
      { label: "Reunião mensal", href: "/reuniao", icon: Users },
      { label: "Tarefas", href: "/tasks", icon: SquareCheckBig },
    ],
  },
  {
      category: "Sistema",
      items: [
        { label: "Configurações", href: "/settings", icon: Settings },
        { label: "Suporte", href: "/help", icon: Headphones },
      ],
    },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home",
  "/sales",
  "/sales/simulator",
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
  "/purchases"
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

  const [collapsedCategories, setCollapsedCategories] = useState<string[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [activeCompanySlug, setActiveCompanySlug] = useState<string>("");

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
    if (href === "/sales") return pathname.startsWith("/sales");
    if (href === "/finance") return pathname.startsWith("/finance") && !pathname.includes('/dre') && !pathname.includes('/postings') && !pathname.includes('/marketplace') && !pathname.includes('/lisalog');
    return pathname.startsWith(href);
  };

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  const companyLogo = activeCompany?.logo_url;

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden p-2 pt-3 transition-all duration-300 md:flex",
        isCollapsed ? "w-20" : "w-[264px]"
      )}
    >
      <div className="flex w-full flex-col rounded-[30px] bg-[#f2f2f4] shadow-[0_18px_50px_rgba(15,23,42,0.04)]">
        {/* Header da Sidebar (Logo / Expand) */}
        <div className={cn("flex h-[52px] items-center justify-between px-5", isCollapsed && "px-3")}>
          <Link href="/" className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#dedee3] text-slate-700 shadow-sm">
              {companyLogo ? (
                <img src={companyLogo} alt="Logo" className="h-6 w-6 object-contain" />
              ) : (
                <div className="flex items-center gap-1">
                  <span className="block h-4 w-4 rounded-full bg-slate-600" />
                  <span className="-ml-2 block h-4 w-4 rounded-full bg-slate-400" />
                </div>
              )}
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13px] uppercase tracking-[0.22em] text-slate-400">
                  Pareto OS
                </div>
                <div className="truncate text-[24px] font-semibold leading-none text-slate-700">
                  Pareto
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f9f9f9] text-slate-400 shadow-sm transition-colors hover:text-slate-700"
          >
            <PanelLeft className={cn("h-4 w-4 transition-transform", isCollapsed && "rotate-180")} />
          </button>
        </div>

        {/* Company Switcher */}
        <div className={cn("px-4 pt-4", isCollapsed && "px-3")}>
            <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
              <SelectTrigger
                className={cn(
                  "h-12 rounded-2xl bg-[#f9f9f9] px-4 text-left shadow-sm focus:ring-0",
                  isCollapsed && "h-11 justify-center px-0 [&>span]:hidden [&>svg]:hidden"
                )}
              >
                {isCollapsed ? (
                  <Network className="h-5 w-5 text-slate-500" />
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ececf0] text-slate-500">
                      <Network className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[11px] uppercase tracking-[0.18em] text-slate-400">
                        Workspace
                      </div>
                      <div className="truncate text-sm font-medium text-slate-700">
                        {activeCompany ? activeCompany.trading_name || activeCompany.name : "Carregando..."}
                      </div>
                    </div>
                  </div>
                )}
              </SelectTrigger>

              <SelectContent
                position="popper"
                sideOffset={8}
                className="w-[15rem] rounded-2xl border-[#e1e1e6] bg-[#f9f9f9] p-1 shadow-xl"
              >
                {companies?.map((company) => (
                  <SelectItem
                    key={company.id}
                    value={company.slug}
                    className="rounded-xl py-3 focus:bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ececf0] text-slate-500">
                        <Network className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-800">
                          {company.trading_name || company.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">{company.slug}</div>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

        {/* Navigation */}
        <div className={cn("mt-5 flex-1 overflow-y-auto px-4 pb-4", isCollapsed && "px-3")}>
          <nav className="space-y-5">
            {navGroups.map((group, index) => {
              const groupCollapsed = group.category
                ? collapsedCategories.includes(group.category)
                : false;

              return (
                <div key={index} className="space-y-1">
                  {group.category && !isCollapsed && (
                    <button
                      type="button"
                      onClick={() => toggleCategory(group.category)}
                      className="flex w-full items-center justify-between px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 transition-colors"
                    >
                      <span>{group.category}</span>
                      <ChevronsUpDown className="h-3 w-3" />
                    </button>
                  )}

                  {(!groupCollapsed || isCollapsed) && (
                    <div className="space-y-0.5">
                      {group.items.map((item) => (
                        <NavItem
                          key={item.href}
                          item={item}
                          isActive={isActive(item.href)}
                          isCollapsed={isCollapsed}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className={cn("space-y-3 px-4 pb-4", isCollapsed && "px-3")}>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-[22px] bg-[#f9f9f9] p-3 shadow-sm transition-colors",
                  isCollapsed && "justify-center px-0"
                )}
              >
                <Avatar className="h-10 w-10">
                  <AvatarImage src={currentUser?.avatar} className="object-cover" />
                  <AvatarFallback>
                    {currentUser?.name
                      ?.split(" ")
                      .map((name) => name[0])
                      .slice(0, 2)
                      .join("") || 'JD'}
                  </AvatarFallback>
                </Avatar>

                {!isCollapsed && (
                  <div className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-medium text-slate-800">
                      {currentUser?.name || 'Visitante'}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      @{currentUser?.nickname || 'user'}
                    </div>
                  </div>
                )}
              </button>
            </PopoverTrigger>

            <PopoverContent
              side="right"
              align="end"
              sideOffset={12}
              className="w-56 rounded-xl border border-slate-200 bg-card p-1.5 shadow-lg"
            >
              <Link
                href="/settings?tab=profile"
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                <Settings className="h-4 w-4 text-slate-400" />
                Editar perfil
              </Link>

              <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <Sparkles className="h-4 w-4 text-slate-400" />
                  Modo escuro
                </div>
                <Switch className="scale-75 origin-right" />
              </div>

              <div className="my-1 h-px bg-slate-100" />

              <Button
                variant="ghost"
                className="flex w-full justify-start gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={logout}
              >
                <LogOut className="h-4 w-4" />
                Sair da conta
              </Button>
            </PopoverContent>
          </Popover>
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
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-200",
              isCollapsed && "justify-center px-0",
              isActive
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-500 hover:bg-white hover:text-slate-800"
            )}
          >
            <item.icon
              className={cn(
                "h-[18px] w-[18px] shrink-0",
                isActive ? "text-indigo-600" : "text-slate-400"
              )}
              strokeWidth={1.75}
            />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </Link>
        </TooltipTrigger>

        {isCollapsed && (
          <TooltipContent side="right" className="border-0 bg-slate-900 font-medium text-white shadow-xl">
            {item.label}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
}
