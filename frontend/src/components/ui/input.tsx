import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const inputVariants = cva(
  "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground border-border hover:border-ring/35 aria-invalid:hover:border-destructive w-full min-w-0 rounded-lg border bg-card text-foreground shadow-none transition-[border-color,background-color,color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none outline-none file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-xs file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
  {
    variants: {
      sizeVariant: {
        default: "h-10 px-3 py-1 text-sm",
        md: "h-9 px-3 py-1 text-xs",
        sm: "h-8 px-2.5 py-1 text-xs",
        xs: "h-7 px-2 py-0.5 text-[11px]",
        lg: "h-10 px-3 py-1 text-sm",
      },
    },
    defaultVariants: {
      sizeVariant: "default",
    },
  }
)

export interface InputProps
  extends Omit<React.ComponentProps<"input">, "size">,
    VariantProps<typeof inputVariants> {
  size?: "default" | "md" | "sm" | "xs" | "lg" | number
}

function Input({ className, type, sizeVariant, size, ...props }: InputProps) {
  const isVariantSize = typeof size === "string" && ["default", "md", "sm", "xs", "lg"].includes(size)
  const resolvedSize = sizeVariant || (isVariantSize ? (size as "default" | "md" | "sm" | "xs" | "lg") : "default")
  const htmlSize = typeof size === "number" ? size : undefined

  return (
    <input
      type={type}
      size={htmlSize}
      data-slot="input"
      data-size={resolvedSize}
      className={cn(inputVariants({ sizeVariant: resolvedSize }), className)}
      {...props}
    />
  )
}

export { Input, inputVariants }

