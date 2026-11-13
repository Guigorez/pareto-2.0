"use client";

import { BareButton } from "@/components/ui/button"
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { CommandPalette } from "@/components/CommandPalette";
import { useSidebar } from "@/providers/SidebarProvider";
import { useSandbox } from "@/providers/SandboxProvider";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { GlobalFocusBar } from "@/features/work-management/global-focus-bar";
import { localDateKey } from "@/features/work-management/my-day-api";
import { useMyDay } from "@/features/work-management/use-my-day";
import { PERMISSIONS } from "@/config/permissions";
import { useRBAC } from "@/hooks/useRBAC";
import { Spinner } from "@/components/ui/spinner";
import { StartupCurtain } from "@/components/layout/StartupCurtain";

export default function MainLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isLoading, currentUser, activeCompanySlug } = useUserContext();
  const pathname = usePathname();
  const { isCollapsed } = useSidebar();
  const { isSandbox, setScenario, currentScenarioMeta } = useSandbox();
  const { hasPermission, isLoading: isRbacLoading } = useRBAC();
  const [mounted, setMounted] = useState(false);
  const focusDate = localDateKey();

  // The focus query lives in the application frame so an active session remains
  // visible while the user navigates between modules. React Query shares this
  // exact cache entry with Meu Dia and the task widget.
  const isAuthRoute = pathname.startsWith("/login");
  const canUseFocus = Boolean(
    currentUser && (currentUser.is_superuser || hasPermission(PERMISSIONS.PAGE_TASKS)),
  );
  const focusQuery = useMyDay(focusDate, {
    enabled: mounted && !isLoading && Boolean(activeCompanySlug) && canUseFocus && !isAuthRoute,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const focusActive = Boolean(focusQuery.data?.active_session);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (isAuthRoute) {
    return <>{children}</>;
  }

  const isInitializing = !mounted || isLoading || Boolean(
    currentUser && !currentUser.is_superuser && isRbacLoading,
  );
  const sidebarSpacerWidth = isCollapsed ? "w-[60px]" : "w-64";

  return (
    <StartupCurtain ready={!isInitializing} collapsed={isCollapsed}>
      {isInitializing ? (
        <div className="min-h-dvh flex items-center justify-center bg-background">
          <Spinner size="lg" label="Inicializando Pareto…" />
        </div>
      ) : (
        <div
          data-focus-active={focusActive ? "true" : "false"}
          className="pareto-focus-shell flex min-h-dvh w-full max-w-[100vw] bg-sidebar p-1 md:py-2 md:pr-2 md:pl-0 md:gap-2 transition-[background-color] duration-300"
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
            data-slot="application-panel"
            className="flex-1 flex flex-col transition-[background-color,width] duration-200 min-w-0 relative min-h-[calc(100dvh-0.5rem)] md:min-h-[calc(100dvh-1rem)] bg-white dark:bg-[#09090b] rounded-xl border border-sidebar-border"
          >
            <Header />
            <CommandPalette />

            <GlobalFocusBar
              date={focusDate}
              state={focusQuery.data}
              dataUpdatedAt={focusQuery.dataUpdatedAt}
            />

            {/* Sandbox Mode Banner */}
            {isSandbox && (
              <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-foreground">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentScenarioMeta.dotColor || '#f59e0b' }}
                  />
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Modo Teste: {currentScenarioMeta.label}
                  </span>
                  <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80 hidden sm:inline truncate">
                    — {currentScenarioMeta.description}
                  </span>
                </div>
                <BareButton
                  type="button"
                  onClick={() => setScenario('off')}
                  className="flex items-center gap-1.5 shrink-0 rounded-md border border-amber-500/30 bg-white dark:bg-[#131316] hover:bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>Desativar</span>
                </BareButton>
              </div>
            )}

            <main className="app-main-content flex-1 overflow-x-clip">
              <div className="mx-auto transition-all duration-300 w-full min-w-full">
                {children}
              </div>
            </main>
          </div>
        </div>
      )}
    </StartupCurtain>
  );
}
