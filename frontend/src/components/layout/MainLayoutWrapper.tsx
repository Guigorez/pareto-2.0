"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useSidebar } from "@/providers/SidebarProvider";
import { useSandbox } from "@/providers/SandboxProvider";
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { GlobalFocusBar } from "@/features/work-management/global-focus-bar";
import { localDateKey } from "@/features/work-management/my-day-api";
import { useMyDay } from "@/features/work-management/use-my-day";
import { PERMISSIONS } from "@/config/permissions";
import { useRBAC } from "@/hooks/useRBAC";

export default function MainLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isLoading, currentUser, activeCompanySlug } = useUserContext();
  const pathname = usePathname();
  const { isCollapsed } = useSidebar();
  const { isSandbox, setScenario, currentScenarioMeta } = useSandbox();
  const { config } = useThemeCustomizer();
  const { hasPermission } = useRBAC();
  const [mounted, setMounted] = useState(false);
  const focusDate = localDateKey();

  // The focus query lives in the application frame so an active session remains
  // visible while the user navigates between modules. React Query shares this
  // exact cache entry with Meu Dia and the task widget.
  const isAuthRoute = pathname.startsWith("/login");
  const isWidgetRoute = pathname.startsWith("/widget");
  const isTechnicalRoute = pathname.startsWith("/technical");
  const canUseFocus = Boolean(
    currentUser && (currentUser.is_superuser || hasPermission(PERMISSIONS.PAGE_TASKS)),
  );
  const focusQuery = useMyDay(focusDate, {
    enabled: mounted && !isLoading && Boolean(activeCompanySlug) && canUseFocus && !isAuthRoute && !isWidgetRoute && !isTechnicalRoute,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const focusActive = Boolean(focusQuery.data?.active_session);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || isLoading) {
    return (
      <div className="min-h-dvh w-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-border border-t-foreground rounded-full animate-spin" />
          <p className="text-sm font-medium text-muted-foreground">
            Inicializando...
          </p>
        </div>
      </div>
    );
  }

  if (isAuthRoute || isWidgetRoute || isTechnicalRoute) {
    return <>{children}</>;
  }

  // Páginas que precisam de largura total
  const isFullWidth =
    pathname.startsWith("/financeiro/lancamentos") ||
    pathname.startsWith("/configuracoes") ||
    pathname.startsWith("/vendas/inventario") ||
    pathname.startsWith("/operacoes/inventario") ||
    pathname.startsWith("/operacoes/lisalog") ||
    pathname.startsWith("/vendas/luneta") ||
    pathname.startsWith("/vendas/planejamento") ||
    pathname.startsWith("/marketing") ||
    pathname.startsWith("/compras") ||
    pathname.startsWith("/tarefas") ||
    pathname === "/vendas/assistencia" ||
    pathname === "/operacoes/assistencia" ||
    pathname === "/vendas";

  const { contentLayout, sidebarVariant, sidebarCollapse } = config;
  const isOffcanvas = sidebarCollapse === "offcanvas";

  // Sidebar spacer width
  const sidebarSpacerWidth = isOffcanvas
    ? "w-0 hidden"
    : isCollapsed
    ? "w-[60px]"
    : "w-60";

  return (
    <div
      data-focus-active={focusActive ? "true" : "false"}
      className={cn(
        "pareto-focus-shell flex min-h-dvh bg-background w-full max-w-[100vw] transition-[background-color] duration-300",
        sidebarVariant === "inset" && "p-0 md:p-3 gap-0 md:gap-2.5",
        sidebarVariant === "sidebar" && "p-0 gap-0",
        sidebarVariant === "floating" && "p-0 md:p-4 gap-0 md:gap-4"
      )}
    >
      <Sidebar />
      <div
        className={cn(
          "hidden md:block shrink-0 transition-all duration-300 pointer-events-none",
          sidebarSpacerWidth
        )}
      />
      <MobileSidebar />

      <div
        className={cn(
          "flex-1 flex flex-col transition-[background-color,width] duration-300 min-w-0 relative min-h-dvh",
          sidebarVariant === "inset" &&
            "min-h-[calc(100dvh-1.5rem)] bg-card rounded-none md:rounded-xl shadow-xs border-0 md:border md:border-border",
          sidebarVariant === "sidebar" &&
            "min-h-dvh bg-background rounded-none border-none shadow-none",
          sidebarVariant === "floating" &&
            "min-h-[calc(100dvh-2rem)] bg-card rounded-none md:rounded-2xl shadow-xl border-0 md:border md:border-border/80"
        )}
      >
        <Header />

        <GlobalFocusBar
          date={focusDate}
          state={focusQuery.data}
          dataUpdatedAt={focusQuery.dataUpdatedAt}
        />

        {/* Sandbox Mode Banner */}
        {isSandbox && (
          <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-2 text-foreground">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: currentScenarioMeta.dotColor || '#f59e0b' }}
              />
              <span className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                Modo Teste: {currentScenarioMeta.label}
              </span>
              <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80 hidden sm:inline truncate">
                — {currentScenarioMeta.description}
              </span>
            </div>
            <button
              onClick={() => setScenario('off')}
              className="flex items-center gap-1.5 shrink-0 rounded-md border border-amber-300 dark:border-amber-700 bg-card hover:bg-amber-100 dark:hover:bg-amber-900/50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300 transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Desativar</span>
            </button>
          </div>
        )}

        <main
          className={cn(
            "flex-1 overflow-x-clip",
            pathname.startsWith("/vendas")
              ? "p-3 sm:p-4 md:pl-1.5 md:pr-1.5 md:pb-8 md:pt-4"
              : "p-3 sm:p-4 md:p-6"
          )}
        >
          <div
            className={cn(
              "mx-auto transition-all duration-300",
              isFullWidth || contentLayout === "full"
                ? "min-w-full"
                : "max-w-7xl w-full"
            )}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
