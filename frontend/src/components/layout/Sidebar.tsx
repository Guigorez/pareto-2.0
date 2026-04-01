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
  Network,
  PanelLeft,
  Settings,
  ShoppingBag,
  Sparkles,
  SquareCheckBig,
  Wallet,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";
import { cn } from "@/lib/utils";
import { useState } from "react";

const navGroups = [
  {
    category: "",
    items: [{ label: "Dashboard", href: "/home", icon: LayoutGrid }],
  },
  {
    category: "Operacao",
    items: [
      { label: "Vendas", href: "/sales", icon: ShoppingBag },
      { label: "Financeiro", href: "/finance", icon: Wallet },
      { label: "Tarefas", href: "/tasks", icon: SquareCheckBig },
    ],
  },
  {
    category: "Sistema",
    items: [
      { label: "Configuracoes", href: "/settings", icon: Settings },
      { label: "Suporte", href: "/help", icon: Headphones },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout } = useUserContext();

  const [collapsedCategories, setCollapsedCategories] = useState<string[]>([]);

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/home" || pathname === "/";
    if (href === "/settings") return pathname.startsWith("/settings") || pathname.startsWith("/config");
    return pathname.startsWith(href);
  };

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
  };

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col bg-white border-r border-slate-200 transition-all duration-300 md:flex",
        isCollapsed ? "w-24" : "w-[272px]"
      )}
    >
      <div className="flex h-full flex-col">
        {/* Header da Sidebar (Logo / Expand) */}
        <div className={cn("flex items-center justify-between px-6 pt-6 pb-4", isCollapsed && "px-4 justify-center")}>
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                <Network className="h-4 w-4" />
              </div>
              <span className="text-lg font-bold text-slate-800 tracking-tight">Pareto</span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 transition-colors"
          >
            <PanelLeft className={cn("h-4 w-4 transition-transform", isCollapsed && "rotate-180")} />
          </button>
        </div>

        {/* Navigation */}
        <div className={cn("mt-4 flex-1 overflow-y-auto px-4", isCollapsed && "px-3")}>
          <nav className="space-y-6">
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
        <div className={cn("mt-auto space-y-3 px-4 pb-6", isCollapsed && "px-3")}>
          {!isCollapsed && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <div className="flex items-center gap-2 text-[10px] uppercase font-bold tracking-wider text-indigo-600">
                <Sparkles className="h-3 w-3" />
                <span>Upgrade</span>
              </div>
              <div className="mt-2 text-xs font-medium leading-relaxed text-slate-600">
                Ative recursos premium para destravar mais automacoes e visoes.
              </div>
              <Button className="mt-4 h-8 w-full rounded-md bg-white border border-indigo-200 text-indigo-700 text-xs shadow-sm hover:bg-indigo-50">
                Upgrade to Pro
              </Button>
            </div>
          )}

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl p-2 transition-colors hover:bg-slate-50",
                  isCollapsed && "justify-center px-0"
                )}
              >
                <Avatar className="h-8 w-8 rounded-full border border-slate-200">
                  <AvatarImage src={currentUser?.avatar} className="object-cover" />
                  <AvatarFallback className="bg-slate-100 text-slate-600 text-xs font-semibold">
                    {currentUser?.name?.slice(0, 2).toUpperCase() || 'JD'}
                  </AvatarFallback>
                </Avatar>

                {!isCollapsed && (
                  <>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="truncate text-sm font-medium text-slate-800">
                        {currentUser?.name || 'Visitante'}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        @{currentUser?.nickname || 'user'}
                      </div>
                    </div>
                  </>
                )}
              </button>
            </PopoverTrigger>

            <PopoverContent
              side="right"
              align="end"
              sideOffset={12}
              className="w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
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
                ? "bg-slate-50 text-indigo-700"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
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
