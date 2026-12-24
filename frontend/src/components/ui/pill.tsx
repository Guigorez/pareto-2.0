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
          "group inline-flex items-center gap-1.5 px-2 py-1 text-xs leading-none font-medium text-foreground bg-card hover:bg-muted/60 hover:border-border/70 hover:shadow-xs border border-border rounded-md cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-card disabled:hover:border-border disabled:hover:shadow-none transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none motion-reduce:active:scale-100",
          className
        )}
        {...props}
      >
        {icon && (
          <span className="size-3.5 text-muted-foreground flex shrink-0 items-center justify-center transition-colors duration-200 group-hover:text-foreground motion-reduce:transition-none">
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
