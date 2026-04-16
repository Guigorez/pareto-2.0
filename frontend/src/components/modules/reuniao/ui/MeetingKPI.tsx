import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface MeetingKPIProps {
  label: string;
  value: string | number | ReactNode;
  secondaryValue?: string | number | ReactNode;
  trend?: number | null;
  trendFormat?: "percent" | "number";
  inverseTrendColoring?: boolean; // If true, negative trend is green, positive is red
  className?: string;
}

export function MeetingKPI({
  label,
  value,
  secondaryValue,
  trend,
  trendFormat = "percent",
  inverseTrendColoring = false,
  className,
}: MeetingKPIProps) {
  // Determine colors and icons based on trend
  let trendColor = "text-slate-500 dark:text-slate-400";
  let TrendIcon = Minus;

  if (trend !== undefined && trend !== null) {
    if (trend > 0) {
      trendColor = inverseTrendColoring
        ? "text-rose-500 dark:text-rose-400"
        : "text-emerald-500 dark:text-emerald-400";
      TrendIcon = TrendingUp;
    } else if (trend < 0) {
      trendColor = inverseTrendColoring
        ? "text-emerald-500 dark:text-emerald-400"
        : "text-rose-500 dark:text-rose-400";
      TrendIcon = TrendingDown;
    }
  }

  const formatTrend = (t: number) => {
    const abs = Math.abs(t);
    if (trendFormat === "percent") {
      return `${abs.toFixed(1)}%`;
    }
    return abs.toString();
  };

  return (
    <div
      className={cn(
        "flex flex-col justify-between overflow-hidden rounded-[16px] bg-white ring-1 ring-slate-200 shadow-sm dark:bg-[#0a0a0a] dark:ring-white/5",
        className
      )}
    >
      <div className="flex flex-col px-6 pt-5 pb-4">
        {/* Value */}
        <div className="flex items-baseline gap-2 truncate">
          <span className="text-[18px] md:text-[22px] font-black tracking-tighter text-slate-950 dark:text-white">
            {value}
          </span>
          {secondaryValue && (
            <span className="text-[10px] font-mono font-bold text-slate-500">
              {secondaryValue}
            </span>
          )}
        </div>

        {/* Label */}
        <span className="mt-1 text-[9px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
          {label}
        </span>
      </div>

      {/* Footer / Trend */}
      {trend !== undefined && trend !== null && (
        <div className="flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/50 px-6 py-2.5 dark:border-white/5 dark:bg-white/[0.01]">
          <TrendIcon className={cn("h-3 w-3 stroke-[2.5px]", trendColor)} />
          <span className={cn("text-[10px] font-mono font-bold", trendColor)}>
            {formatTrend(trend)} {trendFormat === "percent" ? "vs. mês ant." : ""}
          </span>
        </div>
      )}
    </div>
  );
}
