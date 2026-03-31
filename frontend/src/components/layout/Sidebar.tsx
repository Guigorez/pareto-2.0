"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Cookies from "js-cookie";
import api from "@/services/api";
import { usePathname } from "next/navigation";
import {
  BarChart2,
  Calculator,
  Check,
  CheckSquare,
  ChevronRight,
  ChevronsUpDown,
  Database,
  Handshake,
  Headphones,
  LayoutGrid,
  LogOut,
  Megaphone,
  Network,
  Package,
  PanelLeft,
  PieChart,
  RotateCcw,
  Settings,
  Store,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Zap,
  ArrowDownRight,
  Sparkles,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUserContext } from "@/context/UserContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/providers/SidebarProvider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAppConfigs } from "@/hooks/use-app-config";

const baseNavGroups = [
  {
    category: null,
    items: [
      { label: "Home", href: "/home", icon: LayoutGrid },
      { label: "Tarefas", href: "/tasks", icon: CheckSquare },
    ],
  },
  {
    category: "Vendas",
    items: [
      { label: "Vendas", href: "/sales", icon: Handshake },
      { label: "Metas", href: "/sales/goals", icon: BarChart2 },
      { label: "Simulador DRE", href: "/sales/simulator", icon: Calculator },
      { label: "Meta rapida", href: "/sales/quick-goal", icon: Zap },
      { label: "Estoque", href: "/sales/inventory", icon: Database },
      { label: "Competicao", href: "/sales/competition", icon: Trophy },
      { label: "Devolucoes", href: "/sales/refunds", icon: RotateCcw },
      { label: "ADS", href: "/sales/ads", icon: Megaphone },
      { label: "Previsao de demanda", href: "/sales/forecast", icon: TrendingUp },
    ],
  },
  {
    category: "Compras",
    items: [{ label: "Importacao", href: "/purchases", icon: Package }],
  },
  {
    category: "Financeiro",
    items: [
      { label: "Dashboard", href: "/finance", icon: PieChart },
      { label: "DRE (P&L)", href: "/finance/dre", icon: ArrowDownRight },
      { label: "Lancamentos", href: "/finance/postings", icon: Wallet },
      { label: "Marketplaces", href: "/finance/marketplace", icon: Store },
    ],
  },
  {
    category: "Gestao",
    items: [{ label: "Reuniao mensal", href: "/reuniao", icon: Users }],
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
  "/reuniao",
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
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout, isLoading } = useUserContext();
  const { data: appConfigs } = useAppConfigs();
  const [collapsedCategories, setCollapsedCategories] = useState<string[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [activeCompanySlug, setActiveCompanySlug] = useState<string>("");

  const companyLogo =
    appConfigs?.find((config) => config.key === "company_logo_base64")?.value || null;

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

  const toggleCategory = (category: string) => {
    setCollapsedCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category]
    );
  };

  const handleCompanySwitch = (slug: string) => {
    Cookies.set("pareto_company_slug", slug);
    setActiveCompanySlug(slug);
    window.location.reload();
  };

  const activeCompany = companies.find((company) => company.slug === activeCompanySlug);

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/" || pathname === "/home";
    if (href === "/sales") return pathname === "/sales";
    return pathname.startsWith(href);
  };

  if (isLoading || !currentUser) {
    return <div className="hidden h-screen w-[256px] md:block" />;
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden p-4 transition-all duration-300 md:flex",
        isCollapsed ? "w-24" : "w-[272px]"
      )}
    >
      <div className="flex w-full flex-col rounded-[30px] border border-[#e4e4e8] bg-[#f2f2f4] shadow-[0_18px_50px_rgba(15,23,42,0.04)]">
        <div className={cn("flex items-center justify-between px-5 pt-5", isCollapsed && "px-3")}>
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
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#e1e1e6] bg-[#f9f9f9] text-slate-400 shadow-sm transition-colors hover:text-slate-700"
          >
            <PanelLeft className={cn("h-4 w-4 transition-transform", isCollapsed && "rotate-180")} />
          </button>
        </div>

        <div className={cn("px-4 pt-4", isCollapsed && "px-3")}>
          <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
            <SelectTrigger
              className={cn(
                "h-12 rounded-2xl border border-[#e1e1e6] bg-[#f9f9f9] px-4 text-left shadow-sm focus:ring-0",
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
              {companies.map((company) => (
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

        <div className={cn("mt-5 flex-1 overflow-y-auto px-4 pb-4", isCollapsed && "px-3")}>
          <nav className="space-y-5">
            {navGroups.map((group, index) => {
              const groupCollapsed = group.category
                ? collapsedCategories.includes(group.category)
                : false;

              return (
                <div key={index} className="space-y-1.5">
                  {group.category && !isCollapsed && (
                    <button
                      type="button"
                      onClick={() => toggleCategory(group.category)}
                      className="flex w-full items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400"
                    >
                      <span>{group.category}</span>
                      <ChevronsUpDown className="h-3 w-3" />
                    </button>
                  )}

                  {(!groupCollapsed || isCollapsed) && (
                    <div className="space-y-1">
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

          <div className="my-5 h-px bg-slate-200/70" />

          <nav className="space-y-1">
            <NavItem
              item={{ label: "Configuracoes", href: "/settings", icon: Settings }}
              isActive={isActive("/settings")}
              isCollapsed={isCollapsed}
            />
            <NavItem
              item={{ label: "Central de ajuda", href: "/help", icon: Headphones }}
              isActive={isActive("/help")}
              isCollapsed={isCollapsed}
            />
          </nav>
        </div>

        <div className={cn("space-y-3 px-4 pb-4", isCollapsed && "px-3")}>
          {!isCollapsed && (
            <div className="rounded-[24px] border border-[#e1e1e6] bg-[#f9f9f9] p-4 shadow-sm">
              <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                Upgrade
              </div>
              <div className="mt-2 text-sm font-medium leading-6 text-slate-700">
                Ative recursos premium para destravar mais automacoes e visoes.
              </div>
              <Button className="mt-4 h-10 w-full rounded-2xl border border-[#e1e1e6] bg-[#f2f2f4] text-slate-700 shadow-sm hover:bg-[#ebebef]">
                <Sparkles className="mr-2 h-4 w-4" />
                Upgrade to Pro
              </Button>
            </div>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-[22px] border border-[#e1e1e6] bg-[#f9f9f9] p-3 shadow-sm transition-colors hover:border-slate-200",
                  isCollapsed && "justify-center px-0"
                )}
              >
                <Avatar className="h-10 w-10 border border-slate-200">
                  <AvatarImage src={currentUser.avatar} className="object-cover" />
                  <AvatarFallback>
                    {currentUser.name
                      .split(" ")
                      .map((name) => name[0])
                      .slice(0, 2)
                      .join("")}
                  </AvatarFallback>
                </Avatar>

                {!isCollapsed && (
                  <>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="truncate text-sm font-semibold text-slate-800">
                        {currentUser.name}
                      </div>
                      <div className="truncate text-[11px] uppercase tracking-[0.16em] text-slate-400">
                        @{currentUser.nickname}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </>
                )}
              </button>
            </PopoverTrigger>

            <PopoverContent
              side="top"
              align="start"
              sideOffset={12}
              className="w-72 rounded-[24px] border border-slate-200 bg-white p-2 shadow-2xl"
            >
              <Link
                href="/settings?tab=profile"
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                <Settings className="h-4 w-4 text-slate-400" />
                Editar perfil
              </Link>

              <div className="flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <Sparkles className="h-4 w-4 text-slate-400" />
                  Modo escuro
                </div>
                <Switch className="scale-75 origin-right" />
              </div>

              <Button
                variant="ghost"
                className="mt-1 flex w-full justify-start gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium text-red-500 hover:bg-red-50 hover:text-red-600"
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
              "group flex items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-medium transition-all duration-200",
              isCollapsed && "justify-center px-0",
              isActive
                ? "bg-[#f9f9f9] text-slate-900 shadow-[0_8px_22px_rgba(15,23,42,0.04)]"
                : "text-slate-500 hover:bg-[#f9f9f9] hover:text-slate-700"
            )}
          >
            <item.icon
              className={cn(
                "h-[17px] w-[17px] shrink-0",
                isActive ? "text-slate-700" : "text-slate-400"
              )}
              strokeWidth={1.75}
            />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {!isCollapsed && isActive && <Check className="ml-auto h-4 w-4 text-slate-500" />}
          </Link>
        </TooltipTrigger>

        {isCollapsed && (
          <TooltipContent side="right" className="border-0 bg-slate-900 font-medium text-white">
            {item.label}
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  );
}
