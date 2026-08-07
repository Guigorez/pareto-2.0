import { forwardRef, type ReactNode, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: ReactNode;
  label: string;
}

const Pill = forwardRef<HTMLButtonElement, PillProps>(
  ({ icon, label, className, style, ...props }, ref) => {
    return (
      <button
        ref={ref}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "4px 8px",
          fontSize: "12px",
          lineHeight: "16px",
          color: "#374151",
          backgroundColor: "#fff",
          border: "1px solid #e5e7eb",
          borderRadius: "6px",
          boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
          cursor: "pointer",
          transition: "background-color 0.15s",
          ...style,
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.backgroundColor = "#f9fafb";
          props.onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.backgroundColor = "#fff";
          props.onMouseLeave?.(e);
        }}
        className={className}
        {...props}
      >
        {icon && (
          <span style={{ width: "14px", height: "14px", color: "#6b7280", display: "flex", flexShrink: 0 }}>
            {icon}
          </span>
        )}
        {label}
      </button>
    );
  }
);

Pill.displayName = "Pill";

export { Pill };
