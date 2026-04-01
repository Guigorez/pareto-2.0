"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Cookies from "js-cookie";
import api from "@/services/api";
import {
  BarChart2,
  Calculator,
  CheckSquare,
  Database,
  Handshake,
  LayoutGrid,
  Megaphone,
  Network,
  Package,
  PieChart,
  RotateCcw,
  Store,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Zap,
  ArrowDownRight,
  Boxes,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { useUserContext } from "@/context/UserContext";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/providers/SidebarProvider";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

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
      { label: "Estoque", href: "/sales/inventory", icon: Package },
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
      { label: "Extrato LisaLog", href: "/finance/lisalog", icon: Boxes },
    ],
  },
  {
    category: "Gestao",
    items: [{ label: "Reuniao mensal", href: "/reuniao", icon: Users }],
  },
];

const IS_BETA = false;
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
  const { currentUser } = useUserContext();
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
    if (href === "/sales") return pathname === "/sales";
    return pathname.startsWith(href);
  };

  return (
    <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent
        side="left"
        className="w-[88vw] border-r-0 bg-transparent p-3 shadow-none sm:w-[360px]"
      >
        <div className="flex h-full flex-col rounded-[28px] border border-[#e4e4e8] bg-[#f2f2f4] shadow-[0_18px_50px_rgba(15,23,42,0.04)]">
          <SheetHeader className="px-5 pb-0 pt-5 text-left">
            <SheetTitle className="flex items-center gap-3 text-slate-700">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#dedee3] text-slate-700">
                <div className="flex items-center gap-1">
                  <span className="block h-4 w-4 rounded-full bg-white/90" />
                  <span className="-ml-2 block h-4 w-4 rounded-full bg-white/65" />
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Pareto OS</div>
                <div className="text-2xl font-semibold leading-none">Pareto</div>
              </div>
            </SheetTitle>
          </SheetHeader>

          <div className="px-4 pt-4">
            <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
              <SelectTrigger className="h-12 rounded-2xl border border-[#e1e1e6] bg-[#f9f9f9] px-4 shadow-sm focus:ring-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ececf0] text-slate-500">
                    <Network className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="truncate text-[11px] uppercase tracking-[0.18em] text-slate-400">
                      Workspace
                    </div>
                    <div className="truncate text-sm font-medium text-slate-700">
                      {activeCompany ? activeCompany.trading_name || activeCompany.name : "Carregando..."}
                    </div>
                  </div>
                </div>
              </SelectTrigger>

              <SelectContent className="rounded-2xl border-slate-200 bg-white p-1 shadow-xl">
                {companies.map((company) => (
                  <SelectItem key={company.id} value={company.slug} className="rounded-xl py-3 focus:bg-slate-50">
                    {company.trading_name || company.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5">
            <div className="space-y-5">
              {navGroups.map((group, groupIndex) => (
                <div key={groupIndex} className="space-y-1.5">
                  {group.category && (
                    <h3 className="px-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      {group.category}
                    </h3>
                  )}

                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const active = isActive(item.href);

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            "flex items-center gap-3 rounded-2xl px-3 py-3 text-[14px] font-medium transition-all",
                            active
                              ? "bg-[#f9f9f9] text-slate-900 shadow-[0_8px_22px_rgba(15,23,42,0.04)]"
                              : "text-slate-500 hover:bg-[#f9f9f9] hover:text-slate-700"
                          )}
                        >
                          <item.icon
                            className={cn("h-[17px] w-[17px]", active ? "text-slate-700" : "text-slate-400")}
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
