import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-all duration-100 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs",
        soft:
          "bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 shadow-2xs",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        danger:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border border-border bg-card text-foreground hover:bg-muted/60 hover:text-foreground dark:bg-card dark:border-border dark:hover:bg-muted/60",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        // Standard desktop action height is 36px (h-9 / min-h-9) and 44px touch on mobile.
        default: "h-9 min-h-9 max-sm:h-11 max-sm:min-h-11 gap-1.5 px-3 py-2 text-xs",
        action: "h-9 min-h-9 max-sm:h-11 max-sm:min-h-11 gap-1.5 px-3 py-2 text-xs",
        field: "h-10 px-3 py-2 text-xs",
        touch: "min-h-11 min-w-11 px-4 py-2.5 text-sm has-[>svg]:px-3.5",
        segmented: "h-8 min-h-8 max-sm:h-11 max-sm:min-h-11 rounded-md px-3 py-1 text-xs has-[>svg]:px-2.5",
        filter: "h-8 min-h-8 max-sm:h-11 max-sm:min-h-11 rounded-lg px-2.5 py-1 text-xs",
        menu: "h-9 min-h-9 w-full justify-between rounded-lg px-3 py-2 text-xs",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7.5 rounded-lg gap-1.5 px-2.5 text-xs has-[>svg]:px-2",
        lg: "h-9 rounded-lg px-4 text-sm has-[>svg]:px-3.5",
        icon: "size-8 rounded-lg",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-lg",
        "icon-lg": "size-9 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
  loadingText?: string
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  isLoading = false,
  loadingText,
  disabled,
  children,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {children}
      </Slot.Root>
    )
  }

  const spinnerVariant =
    variant === "default" || variant === "destructive" || variant === "danger"
      ? "inverted"
      : variant === "soft"
        ? "primary"
        : "current"

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={cn(
        buttonVariants({ variant, size, className }),
        isLoading && "cursor-wait opacity-80"
      )}
      {...props}
    >
      {isLoading ? (
        <>
          <Spinner
            size={size === "xs" || size === "icon-xs" ? "xs" : "sm"}
            variant={spinnerVariant}
          />
          {loadingText ? <span>{loadingText}</span> : children}
        </>
      ) : (
        children
      )}
    </button>
  )
}

export { Button, buttonVariants }
