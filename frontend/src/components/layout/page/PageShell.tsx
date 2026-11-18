import React from 'react'
import { cn } from '@/lib/utils'

interface PageShellProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode
    className?: string
    id?: string
}

export function PageShell({ children, className, id = 'dashboard-content', ...props }: PageShellProps) {
    return (
        <div data-slot="page-shell" className="relative overflow-visible transition-colors">
            <div
                id={id}
                data-slot="page-content"
                className={cn(
                    "relative z-10 text-foreground animate-in fade-in duration-200 bg-transparent rounded-xl min-w-0 w-full mx-auto",
                    className
                )}
                {...props}
            >
                {children}
            </div>
        </div>
    )
}
