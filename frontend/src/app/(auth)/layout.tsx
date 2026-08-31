import React from 'react'

export default function AuthLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <div className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="w-full max-w-md space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                {/* Logo Section */}
                <div className="flex flex-col items-center gap-4">
                    <div className="w-16 h-16 bg-[#1e2952] rounded-2xl flex items-center justify-center text-white shadow-xl shadow-blue-500/10">
                        <svg fill="none" height="32" viewBox="0 0 24 24" width="32" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 2V22M2 12H22M4.929 4.929L19.071 19.071M4.929 19.071L19.071 4.929" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5"></path>
                        </svg>
                    </div>
                    <div className="text-center space-y-1">
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Pareto 2.0</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Sistema Operacional do Economista</p>
                    </div>
                </div>

                {/* Content */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl shadow-slate-200/50 dark:shadow-none relative overflow-hidden group">
                    {/* Subtle background gradient blob */}
                    <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors duration-700" />

                    <div className="relative z-10">
                        {children}
                    </div>
                </div>

                {/* Footer */}
                <div className="text-center">
                    <p className="text-xs text-slate-400 font-medium">
                        &copy; {new Date().getFullYear()} ParetoAPI. Versão alpha 0.9
                    </p>
                </div>
            </div>
        </div>
    )
}
