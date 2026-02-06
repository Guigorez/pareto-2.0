'use client'

import { Sidebar } from "@/components/layout/Sidebar"
import { Header } from "@/components/layout/Header"
import { useSidebar } from "@/providers/SidebarProvider"
import { cn } from "@/lib/utils"

import { MobileSidebar } from "@/components/layout/MobileSidebar"

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isCollapsed } = useSidebar()

    return (
        <div className="flex min-h-screen">
            <Sidebar />
            <MobileSidebar />
            <div className={cn(
                "flex-1 flex flex-col transition-all duration-300",
                isCollapsed ? "md:ml-20" : "md:ml-48"
            )}>
                <Header />
                <main className="flex-1 mt-16 bg-background">
                    {children}
                </main>
            </div>
        </div>
    )
}
