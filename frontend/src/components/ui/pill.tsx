import { BareButton } from "@/components/ui/button"
import * as React from "react";
import { cn } from "@/lib/utils";

export interface PillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  label: string;
}

const Pill = React.forwardRef<HTMLButtonElement, PillProps>(
  ({ icon, label, className, type = "button", ...props }, ref) => {
    return (
      <BareButton
        ref={ref}
        type={type}
        data-slot="pill"
        className={cn(
          "inline-flex items-center gap-1.5 px-2 py-1 text-xs leading-none font-medium text-foreground bg-card hover:bg-muted/60 border border-border rounded-md cursor-pointer transition-colors select-none disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
        {...props}
      >
        {icon && (
          <span className="size-3.5 text-muted-foreground flex shrink-0 items-center justify-center">
            {icon}
          </span>
        )}
        <span>{label}</span>
      </BareButton>
    );
  }
);

Pill.displayName = "Pill";

export { Pill };
