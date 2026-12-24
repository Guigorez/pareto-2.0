import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 dark:focus-visible:ring-indigo-400/30 aria-invalid:ring-rose-500/20 dark:aria-invalid:ring-rose-400/20 aria-invalid:border-rose-500 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs",
        soft:
          "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 hover:bg-indigo-500/20",
        destructive:
          "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500/30 dark:bg-rose-600 dark:hover:bg-rose-700 shadow-xs",
        danger:
          "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500/30 dark:bg-rose-600 dark:hover:bg-rose-700 shadow-xs",
        outline:
          "border border-black/[0.10] dark:border-white/[0.10] bg-white dark:bg-[#18181b] text-zinc-950 dark:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-white/[0.06] data-[state=open]:bg-zinc-100 dark:data-[state=open]:bg-white/[0.08] shadow-2xs",
        secondary:
          "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 data-[state=open]:bg-zinc-200/80 dark:data-[state=open]:bg-zinc-700/80",
        ghost:
          "hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 data-[state=open]:bg-zinc-100 dark:data-[state=open]:bg-white/[0.08] data-[state=open]:text-zinc-950 dark:data-[state=open]:text-zinc-50",
        link: "text-zinc-950 dark:text-zinc-50 underline-offset-4 hover:underline",
        unstyled:
          "bg-transparent p-0 text-inherit shadow-none hover:bg-transparent dark:hover:bg-transparent active:scale-100",
      },
      size: {
        // Standard desktop action height is 36px (h-9 / min-h-9) and 40px touch on mobile.
        default: "h-9 min-h-9 max-sm:h-10 max-sm:min-h-10 gap-1.5 px-3 py-2 text-xs",
        action: "h-9 min-h-9 max-sm:h-10 max-sm:min-h-10 gap-1.5 px-3 py-2 text-xs",
        field: "h-9 px-3 py-2 text-xs",
        touch: "min-h-11 min-w-11 px-4 py-2.5 text-sm has-[>svg]:px-3.5",
        segmented: "h-8 min-h-8 rounded-md px-3 py-1 text-xs has-[>svg]:px-2.5",
        filter: "h-8 min-h-8 rounded-lg px-2.5 py-1 text-xs",
        menu: "h-9 min-h-9 w-full justify-between rounded-lg px-3 py-2 text-xs",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 min-h-8 max-sm:h-9 max-sm:min-h-9 rounded-lg gap-1.5 px-2.5 text-xs has-[>svg]:px-2",
        lg: "h-10 min-h-10 rounded-lg px-4 text-sm has-[>svg]:px-3.5",
        icon: "size-8 rounded-lg",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-lg",
        "icon-lg": "size-9 rounded-lg",
        unstyled: "h-auto min-h-0 min-w-0 rounded-none px-0 py-0",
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

/** Global button primitive for controls that intentionally keep a local visual treatment. */
function BareButton(props: ButtonProps) {
  return <Button variant="unstyled" size="unstyled" {...props} />
}

export { BareButton, Button, buttonVariants }
