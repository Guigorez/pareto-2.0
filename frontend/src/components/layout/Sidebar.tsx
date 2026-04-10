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
    items: [{ label: "Home", href: "/home" }],
  },
  {
    category: "Operação",
    items: [
      { label: "Vendas", href: "/sales" },
      { label: "Perfil do Produto", href: "/sales/products" },
      { label: "Anúncios (ADS)", href: "/sales/ads" },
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
      { label: "Lançamentos", href: "/finance/postings" },
      { label: "Marketplaces", href: "/finance/marketplace" },
      { label: "Extrato LisaLog", href: "/finance/lisalog" },
    ],
  },
  {
    category: "Gestão",
    items: [
      { label: "Reunião mensal", href: "/reuniao" },
      { label: "Tarefas", href: "/tasks" },
    ],
  },
  {
      category: "Sistema",
      items: [
        { label: "Configurações", href: "/settings" },
        { label: "Suporte", href: "/help" },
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
  const { isCollapsed } = useSidebar();
  const { currentUser, logout } = useUserContext();
  const { open: openCommandPalette } = useCommandPalette();

  const [collapsedCategories, setCollapsedCategories] = useState<string[]>([]);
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
    if (href === "/sales") return pathname.startsWith("/sales");
    if (href === "/finance") return pathname.startsWith("/finance") && !pathname.includes('/dre') && !pathname.includes('/postings') && !pathname.includes('/marketplace') && !pathname.includes('/lisalog');
    return pathname.startsWith(href);
  };

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  if (!mounted) {
    return (
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-slate-100 bg-white transition-all duration-300 md:flex",
          isCollapsed ? "w-20" : "w-[264px]"
        )}
      >
        <div className="flex w-full flex-col bg-white" />
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden border-r border-slate-100 bg-white transition-all duration-300 md:flex",
        isCollapsed ? "w-20" : "w-[264px]"
      )}
    >
      <div className="flex w-full flex-col bg-white">
        
        {/* Top Section: Company Switcher & Search */}
        <div className={cn("px-4 pt-4 flex flex-col gap-3", isCollapsed && "px-3")}>
          
          {/* Company Switcher (Topmost) */}
          <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
            <SelectTrigger
              hideChevron
              className={cn(
                "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-left transition-all hover:bg-slate-50 focus:ring-0",
                isCollapsed && "h-11 justify-center px-0 [&>span]:hidden [&>svg]:hidden border-none"
              )}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-3 min-w-0">
                  {!isCollapsed && (
                    <div className="flex flex-col min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900 leading-tight">
                        {activeCompany ? activeCompany.trading_name || activeCompany.name : "Pareto"}
                      </div>
                    </div>
                  )}
                </div>
                </div>
              </SelectTrigger>

            <SelectContent
              position="popper"
              sideOffset={8}
              className="w-[15rem] rounded-xl border-slate-100 bg-white p-1.5 shadow-vercel animate-in fade-in zoom-in-95 duration-200"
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

          {/* Search Trigger (Below Switcher) */}
          <button
            onClick={openCommandPalette}
            className={cn(
              "group flex h-10 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 text-left transition-all hover:bg-slate-50 grow-0",
              isCollapsed && "justify-center px-0 border-none bg-transparent hover:bg-slate-50 shadow-none"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {!isCollapsed && (
                <span className="truncate text-sm font-medium text-slate-400 group-hover:text-slate-600">
                  Pesquisar...
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Navigation */}
        <div className={cn("mt-4 flex-1 overflow-y-auto px-4 pb-4", isCollapsed && "px-3 mt-4")}>
          <nav className="space-y-6">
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
                      className="flex w-full items-center justify-between px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.05em] text-slate-400 hover:text-slate-900 transition-colors"
                    >
                      <span>{group.category}</span>
                    </button>
                  )}

                  {(!groupCollapsed || isCollapsed) && (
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
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className={cn("border-t border-slate-100 p-4", isCollapsed && "px-3")}>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg p-2 transition-colors hover:bg-slate-50",
                  isCollapsed && "justify-center px-0"
                )}
              >
                <Avatar className="h-8 w-8 border border-slate-100 shadow-sm">
                  <AvatarImage src={currentUser?.avatar} className="object-cover" />
                  <AvatarFallback className="bg-slate-50 text-slate-600 text-xs font-bold">
                    {currentUser?.name
                      ?.split(" ")
                      .map((name) => name[0])
                      .slice(0, 2)
                      .join("") || 'JD'}
                  </AvatarFallback>
                </Avatar>

                {!isCollapsed && (
                  <div className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-medium text-slate-900">
                      {currentUser?.name || 'Visitante'}
                    </div>
                    <div className="truncate text-[11px] text-slate-400 font-mono">
                      {currentUser?.nickname || 'user'}
                    </div>
                  </div>
                )}
              </button>
            </PopoverTrigger>

            <PopoverContent
              side="right"
              align="end"
              sideOffset={12}
              className="w-56 rounded-xl border-slate-100 bg-white p-1.5 shadow-vercel"
            >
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
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200",
              isCollapsed && "justify-center px-0",
              isActive
                ? "bg-slate-100 text-slate-900 border border-slate-200/50"
                : "text-slate-500 hover:text-slate-900 hover:bg-slate-50/50"
            )}
          >
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {isCollapsed && (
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
