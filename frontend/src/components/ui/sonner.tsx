"use client"

import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"

import { cn } from "@/lib/utils"

import styles from "./sonner.module.css"

type ToasterProps = React.ComponentProps<typeof Sonner>

const auroraIcons: NonNullable<ToasterProps["icons"]> = {
    success: <CheckCircle2 size={15} aria-hidden="true" />,
    error: <XCircle size={15} aria-hidden="true" />,
    warning: <AlertTriangle size={15} aria-hidden="true" />,
    info: <Info size={15} aria-hidden="true" />,
    loading: (
        <Loader2
            size={15}
            className="animate-spin motion-reduce:animate-none"
            style={{ animationDuration: "0.85s", animationTimingFunction: "cubic-bezier(0.55, 0.05, 0.35, 0.95)" }}
            aria-hidden="true"
        />
    ),
}

const Toaster = ({
    className,
    icons,
    theme,
    toastOptions,
    ...props
}: ToasterProps) => {
    const { resolvedTheme } = useTheme()

    return (
        <Sonner
            theme={theme ?? (resolvedTheme === "dark" ? "dark" : "light")}
            mobileOffset={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom))", left: "12px", right: "12px" }}
            className={cn("toaster group", styles.toaster, className)}
            icons={{ ...auroraIcons, ...icons }}
            toastOptions={{
                ...toastOptions,
                classNames: {
                    toast: cn("group toast", styles.toast),
                    title: styles.title,
                    description: styles.description,
                    content: styles.content,
                    icon: styles.icon,
                    actionButton: styles.actionButton,
                    cancelButton: styles.cancelButton,
                    closeButton: styles.closeButton,
                    ...toastOptions?.classNames,
                },
            }}
            {...props}
        />
    )
}

export { Toaster }
