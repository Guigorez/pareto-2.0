"use client";

import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { SecondaryHeader } from "@/components/layout/SecondaryHeader";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useSidebar } from "@/providers/SidebarProvider";
import { cn } from "@/lib/utils";

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isLoading, currentUser } = useUserContext();
    const pathname = usePathname();
    const { isCollapsed } = useSidebar();

    // Se estiver carregando a sessão, mostra um loader bonito
    if (isLoading) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                    <p className="text-sm font-medium text-slate-500 animate-pulse">Carregando ambiente...</p>
                </div>
            </div>
        );
    }

    // As rotas de auth (login) não devem ter sidebar
    const isAuthRoute = pathname.startsWith('/login');

    if (isAuthRoute) {
        return <>{children}</>;
    }

    // Páginas que precisam de largura total (ALARGAAAA)
    const isFullWidth = pathname === '/finance/dre' || pathname.startsWith('/sales/goals');

    // Páginas que não tem SecondaryHeader (precisam de menos padding topo)
    const hasSecondaryHeader = pathname !== '/sales/ads' && pathname !== '/sales/simulator';

    return (
        <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
            <Sidebar />
            <MobileSidebar />
            <div className={cn(
                "flex-1 flex flex-col transition-all duration-300",
                hasSecondaryHeader ? "pt-[120px]" : "pt-16",
                isCollapsed ? "md:ml-20" : "md:ml-[280px]"
            )}>
                <Header />
                <SecondaryHeader />
                <main className={cn("flex-1", isFullWidth ? "p-0" : "p-4 md:p-8")}>
                    <div className={cn("mx-auto", isFullWidth ? "min-w-full" : "max-w-7xl")}>
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
