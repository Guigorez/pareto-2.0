import React from 'react'
import { cn } from '@/lib/utils'

interface PageShellProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode
    className?: string
    id?: string
}

export function PageShell({ children, className, id = 'dashboard-content', ...props }: PageShellProps) {
    return (
        <div
            data-slot="page-shell"
            className="relative overflow-visible transition-colors animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none"
            style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
            <div
                id={id}
                data-slot="page-content"
                className={cn(
                    "relative z-10 text-foreground bg-transparent rounded-xl min-w-0 w-full mx-auto",
                    "[&>*]:animate-in [&>*]:fade-in [&>*]:duration-500 [&>*]:fill-mode-backwards [&>*]:[animation-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:[&>*]:animate-none",
                    "[&>*:nth-child(1)]:[animation-delay:0ms] [&>*:nth-child(2)]:[animation-delay:45ms] [&>*:nth-child(3)]:[animation-delay:90ms] [&>*:nth-child(4)]:[animation-delay:135ms] [&>*:nth-child(5)]:[animation-delay:180ms] [&>*:nth-child(n+6)]:[animation-delay:220ms]",
                    className
                )}
                {...props}
            >
                {children}
            </div>
        </div>
    )
}
