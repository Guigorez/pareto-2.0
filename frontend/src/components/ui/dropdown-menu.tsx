"use client"
import { Input } from "@/components/ui/input"

import * as React from "react"
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-react"
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function DropdownMenu({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}

function DropdownMenuPortal({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Portal>) {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  )
}

function DropdownMenuTrigger({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  )
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  usePortal = true,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content> & {
  usePortal?: boolean
}) {
  const content = (
    <DropdownMenuPrimitive.Content
      data-slot="dropdown-menu-content"
      sideOffset={sideOffset}
      className={cn(
        "bg-popover text-popover-foreground z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-[8rem] origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-xl border border-border p-1 shadow-lg shadow-black/[0.06] dark:shadow-black/30 outline-none",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
        "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
        "data-[state=open]:zoom-in-96 data-[state=closed]:zoom-out-96",
        "data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1",
        "data-[side=bottom]:slide-out-to-top-1 data-[side=left]:slide-out-to-right-1 data-[side=right]:slide-out-to-left-1 data-[side=top]:slide-out-to-bottom-1",
        "data-[state=open]:duration-200 data-[state=closed]:duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )

  if (!usePortal) {
    return content
  }

  return (
    <DropdownMenuPrimitive.Portal>
      {content}
    </DropdownMenuPrimitive.Portal>
  )
}

function DropdownMenuGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Group>) {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  )
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  selected = false,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean
  variant?: "default" | "destructive"
  selected?: boolean
}) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      data-selected={selected}
      className={cn(
        "relative flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-normal outline-hidden select-none transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none",
        "hover:bg-zinc-100/70 hover:text-zinc-950 dark:hover:bg-white/[0.05] dark:hover:text-zinc-50 focus:bg-zinc-100/90 dark:focus:bg-white/[0.07] focus:text-zinc-950 dark:focus:text-zinc-50 text-zinc-800 dark:text-zinc-200",
        "data-[selected=true]:bg-zinc-100 dark:data-[selected=true]:bg-white/[0.08] data-[selected=true]:text-zinc-950 dark:data-[selected=true]:text-zinc-50 data-[selected=true]:font-medium data-[selected=true]:hover:bg-zinc-100 dark:data-[selected=true]:hover:bg-white/[0.08]",
        "data-[variant=destructive]:text-rose-600 dark:data-[variant=destructive]:text-rose-400 data-[variant=destructive]:hover:bg-rose-500/10 dark:data-[variant=destructive]:hover:bg-rose-500/15 data-[variant=destructive]:hover:text-rose-600 dark:data-[variant=destructive]:hover:text-rose-400 data-[variant=destructive]:focus:bg-rose-500/10 dark:data-[variant=destructive]:focus:bg-rose-500/15 data-[variant=destructive]:focus:text-rose-600 dark:data-[variant=destructive]:focus:text-rose-400",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[disabled]:active:scale-100",
        "data-[inset]:pl-8",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-zinc-500 dark:[&_svg:not([class*='text-'])]:text-zinc-400",
        "data-[variant=destructive]:*:[svg]:!text-rose-600 dark:data-[variant=destructive]:*:[svg]:!text-rose-400",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(
        "group relative flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 pr-2.5 pl-8 text-[13px] font-normal outline-hidden select-none transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none",
        "focus:bg-zinc-100/90 dark:focus:bg-white/[0.07] focus:text-zinc-950 dark:focus:text-zinc-50 hover:text-zinc-950 dark:hover:text-zinc-50 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/[0.05]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[disabled]:active:scale-100",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      checked={checked}
      {...props}
    >
      <span className="pointer-events-none absolute left-2.5 flex size-4 items-center justify-center rounded-sm border border-black/[0.16] dark:border-white/[0.20] bg-white dark:bg-transparent transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary group-data-[state=checked]:text-primary-foreground">
        <DropdownMenuPrimitive.ItemIndicator className="flex items-center justify-center text-current">
          <CheckIcon className="size-3 text-primary-foreground stroke-[2.75]" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  )
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        "group relative flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 pr-2.5 pl-8 text-[13px] font-normal outline-hidden select-none transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none",
        "focus:bg-zinc-100/90 dark:focus:bg-white/[0.07] focus:text-zinc-950 dark:focus:text-zinc-50 hover:text-zinc-950 dark:hover:text-zinc-50 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/70 dark:hover:bg-white/[0.05]",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[disabled]:active:scale-100",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <span className="pointer-events-none absolute left-2.5 flex size-4 items-center justify-center rounded-full border border-black/[0.16] dark:border-white/[0.20] bg-white dark:bg-transparent transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none group-data-[state=checked]:border-primary">
        <DropdownMenuPrimitive.ItemIndicator className="flex items-center justify-center">
          <CircleIcon className="size-2 fill-primary text-primary" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  )
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & {
  inset?: boolean
}) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-2.5 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 data-[inset]:pl-8",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("bg-black/[0.06] dark:bg-white/[0.08] -mx-1 my-1 h-px", className)}
      {...props}
    />
  )
}

function DropdownMenuShortcut({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto pl-3 text-[11px] font-sans font-normal tracking-wider text-zinc-400 dark:text-zinc-500 flex items-center gap-0.5",
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}

function DropdownMenuSearchInput({
  className,
  placeholder = "Buscar ação...",
  value,
  onChange,
  onKeyDown,
  icon: Icon,
  action,
  autoFocus = true,
  ...props
}: {
  className?: string
  placeholder?: string
  value?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  icon?: React.ComponentType<{ className?: string }>
  action?: React.ReactNode
  autoFocus?: boolean
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "onKeyDown">) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] -mx-1 mb-1 text-muted-foreground">
      {Icon && <Icon className="size-3.5 shrink-0 text-muted-foreground/70" />}
      <Input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        autoFocus={autoFocus}
        onKeyDown={(e) => {
          e.stopPropagation()
          onKeyDown?.(e)
        }}
        className={cn(
          "w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/60 outline-none focus:outline-none border-none p-0 h-6",
          className
        )}
        {...props}
      />
      {action}
    </div>
  )
}

function DropdownMenuActionHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 px-2.5 py-1.5 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] -mx-1 mb-1 text-xs text-muted-foreground",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

function DropdownMenuSub({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Sub>) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {
  inset?: boolean
}) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        "relative flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-normal outline-hidden select-none transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none",
        "hover:bg-zinc-100/70 hover:text-zinc-950 dark:hover:bg-white/[0.05] dark:hover:text-zinc-50 focus:bg-zinc-100/90 dark:focus:bg-white/[0.07] focus:text-zinc-950 dark:focus:text-zinc-50 text-zinc-800 dark:text-zinc-200 data-[state=open]:bg-zinc-100/90 dark:data-[state=open]:bg-white/[0.07] data-[state=open]:text-zinc-950 dark:data-[state=open]:text-zinc-50",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[disabled]:active:scale-100",
        "data-[inset]:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-zinc-500 dark:[&_svg:not([class*='text-'])]:text-zinc-400",
        className
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-3.5 text-zinc-400 dark:text-zinc-500" />
    </DropdownMenuPrimitive.SubTrigger>
  )
}

function DropdownMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      className={cn(
        "bg-popover text-popover-foreground z-50 min-w-[10rem] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-xl border border-border p-1 shadow-lg shadow-black/[0.06] dark:shadow-black/30 outline-none",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
        "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
        "data-[state=open]:zoom-in-96 data-[state=closed]:zoom-out-96",
        "data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1",
        "data-[side=bottom]:slide-out-to-top-1 data-[side=left]:slide-out-to-right-1 data-[side=right]:slide-out-to-left-1 data-[side=top]:slide-out-to-bottom-1",
        "data-[state=open]:duration-200 data-[state=closed]:duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSearchInput,
  DropdownMenuActionHeader,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
