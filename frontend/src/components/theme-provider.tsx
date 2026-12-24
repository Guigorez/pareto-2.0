"use client"

import * as React from "react"
import { MotionConfig } from "framer-motion"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

function ThemeModeGuard() {
    const { theme, setTheme } = useTheme()

    React.useEffect(() => {
        if (theme && theme !== "light" && theme !== "dark") {
            setTheme("light")
        }
        if (typeof document !== "undefined") {
            document.documentElement.classList.remove("sepia", "scale-xs", "scale-lg")
        }
        try {
            if (typeof window !== "undefined") {
                window.localStorage.removeItem("pareto_customizer_config_v2")
            }
        } catch {
            // ignore storage errors
        }
    }, [theme, setTheme])

    return null
}

export function ThemeProvider({
    children,
    ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
    return (
        <NextThemesProvider {...props}>
            <ThemeModeGuard />
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </NextThemesProvider>
    )
}
