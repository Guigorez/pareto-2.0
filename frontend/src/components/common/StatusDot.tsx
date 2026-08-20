import { cn } from "@/lib/utils"

interface StatusDotProps {
  status?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'accent'
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'accent'
  size?: 'sm' | 'md' | 'lg'
  className?: string
  pulse?: boolean
  label?: string
}

const statusColors: Record<NonNullable<StatusDotProps['status']>, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500',
  info: 'bg-blue-500',
  neutral: 'bg-gray-400',
  accent: 'bg-purple-500',
}

const sizeClasses: Record<NonNullable<StatusDotProps['size']>, string> = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
}

/**
 * A simple colored dot to indicate status.
 * Replaces `StatusDot` from `@astryxdesign/core/StatusDot`.
 */
export function StatusDot({ status, variant, size = 'md', className, pulse = false, label }: StatusDotProps) {
  const activeStatus = status || variant || 'neutral';
  return (
    <span
      className={cn(
        'inline-block rounded-full shrink-0',
        statusColors[activeStatus],
        sizeClasses[size],
        pulse && 'animate-pulse',
        className
      )}
      aria-label={label}
    />
  )
}
