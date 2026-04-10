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
      { label: "Home", href: "/home" },
      { label: "Tarefas", href: "/tasks" },
    ],
  },
  {
    category: "Vendas",
    items: [
      { label: "Vendas", href: "/sales" },
      { label: "Metas", href: "/sales/goals" },
      { label: "Simulador DRE", href: "/sales/simulator" },
      { label: "Meta rapida", href: "/sales/quick-goal" },
      { label: "Estoque", href: "/sales/inventory" },
      { label: "Competicao", href: "/sales/competition" },
      { label: "Devolucoes", href: "/sales/refunds" },
      { label: "ADS", href: "/sales/ads" },
      { label: "Previsao de demanda", href: "/sales/forecast" },
    ],
  },
  {
    category: "Compras",
    items: [{ label: "Importação", href: "/purchases" }],
  },
  {
    category: "Financeiro",
    items: [
      { label: "Dashboard", href: "/finance" },
      { label: "DRE (P&L)", href: "/finance/dre" },
      { label: "Lancamentos", href: "/finance/postings" },
      { label: "Marketplaces", href: "/finance/marketplace" },
      { label: "Extrato LisaLog", href: "/finance/lisalog" },
    ],
  },
  {
    category: "Gestao",
    items: [{ label: "Reuniao mensal", href: "/reuniao" }],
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
  const { companies, activeCompany, activeCompanySlug, handleCompanySwitch } = useUserContext();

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
        <div className="flex h-full flex-col rounded-[28px] border border-slate-200 bg-[#f8f8fb]">
          <SheetHeader className="px-5 pb-0 pt-5 text-left">
            <SheetTitle className="flex items-center gap-3 text-slate-700">
               <div className="min-w-0 h-10" />
            </SheetTitle>
          </SheetHeader>

          <div className="px-4 pt-4">
            <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
              <SelectTrigger className="h-12 rounded-2xl border border-slate-200 bg-[#fdfdfd] px-4 focus:ring-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ececf0] text-slate-400 font-bold text-[10px]">
                    {activeCompany?.name?.[0]?.toUpperCase() || 'W'}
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

              <SelectContent className="rounded-2xl border-slate-200 bg-white p-1 shadow-none border">
                {companies?.map((company) => (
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
                              ? "bg-[#fdfdfd] text-slate-900 border border-slate-200/50"
                              : "text-slate-500 hover:bg-[#fdfdfd] hover:text-slate-700"
                          )}
                        >
                          {!active && (
                            <span className="text-[10px] font-bold text-slate-300 w-4">
                              {item.label[0].toUpperCase()}
                            </span>
                          )}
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
