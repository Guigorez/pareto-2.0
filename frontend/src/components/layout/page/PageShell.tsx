import React from 'react'
import { cn } from '@/lib/utils'

interface PageShellProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode
    className?: string
    id?: string
}

export function PageShell({ children, className, id = 'dashboard-content', ...props }: PageShellProps) {
    return (
        <div data-slot="page-shell" className="relative overflow-hidden transition-colors">
            {/* Efeito de luz ambiente padrão do design system */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-background/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />

            <div
                id={id}
                data-slot="page-content"
                className={cn(
                    "relative z-10 text-foreground animate-in fade-in duration-700 bg-transparent rounded-xl min-w-0 w-full mx-auto",
                    className
                )}
                {...props}
            >
                {children}
            </div>
        </div>
    )
}
