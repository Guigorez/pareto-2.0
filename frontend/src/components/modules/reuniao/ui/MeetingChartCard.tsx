import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MeetingChartCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  headerRight?: ReactNode;
}

export function MeetingChartCard({
  title,
  subtitle,
  children,
  className,
  headerRight,
}: MeetingChartCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-[16px] bg-white ring-1 ring-slate-200 shadow-sm dark:bg-[#0a0a0a] dark:ring-white/5",
        className
      )}
    >
      <div className="flex flex-row items-center justify-between px-6 md:px-12 pt-6 pb-4">
        <div className="flex flex-col">
          <h3 className="text-[13px] font-black tracking-tight text-slate-950 dark:text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-1 text-[10px] font-mono font-bold text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        {headerRight && <div>{headerRight}</div>}
      </div>
      
      {/* Geometria compacta recomendada pelo design: O gráfico ocupa toda a parte inferior */}
      <div className="flex-1 w-full min-h-0 relative pb-4">
        {children}
      </div>
    </div>
  );
}
