"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { SecondaryHeader } from "@/components/layout/SecondaryHeader";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useSidebar } from "@/providers/SidebarProvider";
import { useSandbox } from "@/providers/SandboxProvider";
import { cn } from "@/lib/utils";
import { FlaskConical, X } from "lucide-react";

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isLoading } = useUserContext();
    const pathname = usePathname();
    const { isCollapsed } = useSidebar();
    const { isSandbox, toggleSandbox } = useSandbox();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted || isLoading) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-2 border-border border-t-foreground rounded-full animate-spin" />
                    <p className="text-sm font-medium text-muted-foreground">Inicializando...</p>
                </div>
            </div>
        );
    }

    // As rotas de auth (login) não devem ter sidebar
    const isAuthRoute = pathname.startsWith('/login');

    if (isAuthRoute) {
        return <>{children}</>;
    }

    // Páginas que precisam de largura total
    const isFullWidth = pathname === '/financeiro/dre' || pathname.startsWith('/financeiro/lancamentos') || pathname.startsWith('/configuracoes');

    // Páginas que tem SecondaryHeader 
    const isPurchases = pathname.startsWith('/compras');
    const isForecast = pathname.startsWith('/vendas/previsao');
    
    const hasSecondaryHeader = isPurchases || isForecast;

    return (
        <div className="flex min-h-screen bg-[#f9f9f9] dark:bg-[#0a0a0a] w-full max-w-[100vw] gap-0 md:gap-3">
            <Sidebar />
            <MobileSidebar />
            
            <div className="flex-1 flex flex-col transition-all duration-300 min-h-screen min-w-0 pr-0 md:pr-4 lg:pr-6 py-0 md:py-6 pt-[70px] md:pt-[44px]">
                <Header />

                {/* Sandbox Mode Banner */}
                {isSandbox && (
                    <div className="mx-0 md:mx-0 mb-3 flex items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <FlaskConical className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="text-sm font-medium text-amber-800 dark:text-amber-300 truncate">
                                🧪 Modo Teste — Dados de demonstração
                            </span>
                        </div>
                        <button
                            onClick={toggleSandbox}
                            className="flex items-center gap-1.5 shrink-0 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-amber-900/40 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/60"
                        >
                            <X className="h-3 w-3" />
                            Desativar
                        </button>
                    </div>
                )}

                <SecondaryHeader />

                <main className={cn(
                    "flex-1 overflow-x-hidden",
                    isFullWidth ? "" : cn(
                        "bg-white dark:bg-[#111111] rounded-xl shadow-sm",
                        pathname === '/vendas' ? "p-4 md:pl-1.5 md:pr-1.5 md:pb-8 md:pt-1" : "p-4 md:p-6"
                    )
                )}>
                    <div className={cn("mx-auto", isFullWidth ? "min-w-full" : "max-w-7xl")}>
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}

