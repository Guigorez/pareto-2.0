"use client";

import React, { useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DayPicker, useNavigation, DateRange, type MonthProps } from "react-day-picker";
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { subDays, format, isSameDay, addYears, subYears, addMonths, subMonths, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";
import { BareButton, Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";

const calendarStyles = `
  /* Intervalo selecionado no calendário */
  .pareto-cal .pareto-range-middle {
    background-color: var(--muted);
    transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .pareto-cal .pareto-week-row > .pareto-range-middle:first-child {
    border-radius: 4px 0 0 4px;
  }
  .pareto-cal .pareto-week-row > .pareto-range-middle:last-child {
    border-radius: 0 4px 4px 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .pareto-cal .pareto-range-middle {
      transition: none;
    }
  }
`;

const navIconTransition = "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

const calendarDayButtonClass =
  "w-8 h-8 text-xs font-medium text-foreground rounded-md hover:bg-muted hover:text-foreground transition-[background-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer select-none";

const calendarSelectedDayClass =
  "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:font-semibold [&>button]:rounded-md [&>button]:shadow-sm hover:[&>button]:bg-primary/90 hover:[&>button]:text-primary-foreground [&>button]:active:scale-[0.92] [&>button]:transition-[background-color,color,box-shadow,transform] [&>button]:duration-200 [&>button]:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:[&>button]:transition-none motion-reduce:[&>button]:active:scale-100";

const calendarRangeMiddleClass =
  "pareto-range-middle [&>button]:bg-transparent [&>button]:text-foreground [&>button]:rounded-none hover:[&>button]:bg-foreground/[0.06] hover:[&>button]:text-foreground motion-reduce:[&>button]:transition-none";

export const PRESETS = [
  { label: "Hoje", getValue: () => { const t = new Date(); return { from: t, to: t } } },
  { label: "Ontem", getValue: () => { const t = new Date(); return { from: subDays(t, 1), to: subDays(t, 1) } } },
  { label: "Última semana", getValue: () => { const t = new Date(); return { from: subDays(t, 7), to: t } } },
  { label: "Mês atual", getValue: () => { const t = new Date(); return { from: startOfMonth(t), to: endOfMonth(t) } } },
  { label: "Último mês", getValue: () => { const t = new Date(); return { from: subDays(t, 30), to: t } } },
  { label: "Últimos 3 meses", getValue: () => { const t = new Date(); return { from: subDays(t, 90), to: t } } },
  { label: "Ano atual", getValue: () => { const t = new Date(); return { from: startOfYear(t), to: endOfYear(t) } } },
];

function AnimatedMonth({
  className,
  calendarMonth,
  displayIndex,
  children,
  ...props
}: MonthProps) {
  void displayIndex;
  const shouldReduceMotion = useReducedMotion();
  const monthDate = calendarMonth.date;
  const monthTime = monthDate.getTime();
  const [monthTracker, setMonthTracker] = useState<{
    current: number;
    previous: number | null;
  }>({ current: monthTime, previous: null });

  if (monthTracker.current !== monthTime) {
    setMonthTracker({ current: monthTime, previous: monthTracker.current });
  }

  const previousTime =
    monthTracker.current === monthTime ? monthTracker.previous : monthTracker.current;
  const previousMonth = previousTime !== null ? new Date(previousTime) : null;

  const direction =
    previousMonth && monthTime !== previousMonth.getTime()
      ? monthDate > previousMonth
        ? 1
        : -1
      : 0;
  const shouldAnimate = !shouldReduceMotion && previousMonth !== null;

  return (
    <div className={className} {...props}>
      <motion.div
        key={monthTime}
        initial={shouldAnimate ? { opacity: 0, x: direction * 10 } : false}
        animate={{ opacity: 1, x: 0 }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
        }
      >
        {children}
      </motion.div>
    </div>
  );
}

const calendarNavButtonClass =
  "p-1 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer group";

function MonthCaption(props: any) {
  const { calendarMonth } = props;
  const { goToMonth } = useNavigation();
  const displayMonth = calendarMonth?.date || new Date();

  return (
    <div className="flex items-center justify-between w-full h-7 px-1">
      <div className="flex items-center gap-0.5">
        <BareButton onClick={() => goToMonth(subYears(displayMonth, 1))} className={calendarNavButtonClass} type="button">
          <ChevronsLeft className={cn("w-3.5 h-3.5 motion-safe:group-hover:-translate-x-0.5", navIconTransition)} />
        </BareButton>
        <BareButton onClick={() => goToMonth(subMonths(displayMonth, 1))} className={calendarNavButtonClass} type="button">
          <ChevronLeft className={cn("w-3.5 h-3.5 motion-safe:group-hover:-translate-x-0.5", navIconTransition)} />
        </BareButton>
      </div>
      <span className="text-xs font-semibold text-foreground lowercase tracking-wide">
        {format(displayMonth, "LLLL yyyy", { locale: ptBR })}
      </span>
      <div className="flex items-center gap-0.5">
        <BareButton onClick={() => goToMonth(addMonths(displayMonth, 1))} className={calendarNavButtonClass} type="button">
          <ChevronRight className={cn("w-3.5 h-3.5 motion-safe:group-hover:translate-x-0.5", navIconTransition)} />
        </BareButton>
        <BareButton onClick={() => goToMonth(addYears(displayMonth, 1))} className={calendarNavButtonClass} type="button">
          <ChevronsRight className={cn("w-3.5 h-3.5 motion-safe:group-hover:translate-x-0.5", navIconTransition)} />
        </BareButton>
      </div>
    </div>
  );
}

interface SmartDatePickerProps {
  value?: DateRange;
  onChange?: (range: DateRange | undefined, presetName: string) => void;
  defaultPreset?: string;
  hideSidebar?: boolean;
}

export function SmartDatePicker({ value, onChange, defaultPreset = "Mês atual", hideSidebar = false }: SmartDatePickerProps) {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const [internalDate, setInternalDate] = useState<DateRange | undefined>(() => {
    const p = PRESETS.find(x => x.label === defaultPreset)
    return p ? p.getValue() : undefined
  });
  const [preset, setPreset] = useState<string>(defaultPreset);
  const [month, setMonth] = useState<Date>(internalDate?.from || new Date());

  const date = value !== undefined ? value : internalDate;

  useEffect(() => {
    if (value?.from) {
      setMonth(value.from);
    }
  }, [value?.from]);

  const handlePresetClick = (p: typeof PRESETS[0]) => {
    const newDate = p.getValue();
    setPreset(p.label);
    if (!value) {
      setInternalDate(newDate);
    }
    if (newDate.from) setMonth(newDate.from);
    onChange?.(newDate, p.label);
  };

  const handleSelect = (range: DateRange | undefined) => {
    setPreset("Customizado");
    if (!value) {
      setInternalDate(range);
    }
    onChange?.(range, "Customizado");
  };

  const displayString = date?.from
    ? (date.to && !isSameDay(date.from, date.to))
      ? `${format(date.from, "dd/MM")} - ${format(date.to, "dd/MM")}`
      : format(date.from, "dd/MM/yyyy")
    : "Selecione...";

  return (
    <>
      <style>{calendarStyles}</style>
      <Popover>
        <PopoverTrigger asChild>
          <div className="flex flex-row bg-muted border border-border rounded-md p-0.5 items-center cursor-pointer w-fit">
            <BareButton className="px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-[background-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 flex items-center justify-center gap-1.5 whitespace-nowrap bg-background text-foreground font-semibold">
              <CalendarIcon className="w-3 h-3 text-muted-foreground" />
              <span>{displayString}</span>
            </BareButton>
          </div>
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-0 rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="flex flex-col md:flex-row items-stretch min-w-0 max-w-full">
            {/* Sidebar */}
            {!hideSidebar && (
              <div className="max-w-full overflow-x-auto no-scrollbar border-b md:border-b-0 md:w-[130px] md:border-r border-border bg-muted/40 flex flex-row md:flex-col p-2 md:pt-3 md:pb-3 gap-0.5">
                {PRESETS.map((p) => {
                  const isSelected = preset === p.label;
                  return (
                    <BareButton
                      key={p.label}
                      onClick={() => handlePresetClick(p)}
                      className={cn(
                        "shrink-0 md:w-full whitespace-nowrap text-left px-2 h-9 md:h-7 flex items-center rounded-md text-xs font-medium transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 justify-between cursor-pointer",
                        isSelected 
                          ? "bg-accent text-accent-foreground font-semibold" 
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                      {p.label}
                      {isSelected && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
                    </BareButton>
                  );
                })}
              </div>
            )}

            {/* Calendário */}
            <div className="pt-3 px-4 pb-4 flex justify-center md:block">
              <DayPicker
                mode="range"
                month={month}
                onMonthChange={setMonth}
                selected={date}
                onSelect={handleSelect}
                numberOfMonths={isMobile ? 1 : 2}
                locale={ptBR}
                hideNavigation
                components={{ Month: AnimatedMonth, MonthCaption: MonthCaption }}
                classNames={{
                  root: "pareto-cal",
                  months: "flex gap-4",
                  month: "flex flex-col gap-0",
                  month_caption: "w-full",
                  weekdays: "flex mt-2",
                  weekday: "text-[10px] font-medium text-muted-foreground/75 lowercase w-8 text-center select-none",
                  weeks: "flex flex-col mt-0.5",
                  week: "pareto-week-row flex",
                  day: "w-8 h-8 p-0 relative",
                  day_button: calendarDayButtonClass,
                  range_start: calendarSelectedDayClass,
                  range_end: calendarSelectedDayClass,
                  range_middle: calendarRangeMiddleClass,
                  today: "[&>button]:font-bold [&>button]:text-foreground",
                  outside: "[&>button]:text-muted-foreground/40",
                  selected: "",
                }}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}

export interface SmartSingleDatePickerProps {
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  appearance?: "default" | "action";
}

export function SmartSingleDatePicker({ value, onChange, appearance = "default" }: SmartSingleDatePickerProps) {
  const [internalDate, setInternalDate] = useState<Date | undefined>(new Date());
  const [month, setMonth] = useState<Date>(value || internalDate || new Date());

  const date = value !== undefined ? value : internalDate;

  useEffect(() => {
    if (value) {
      setMonth(value);
    }
  }, [value]);

  const handleSelect = (d: Date | undefined) => {
    if (!value) {
      setInternalDate(d);
    }
    onChange?.(d);
  };

  const displayString = date
    ? format(date, "dd/MM/yyyy")
    : "Selecione...";

  return (
    <>
      <style>{calendarStyles}</style>
      <Popover>
        <PopoverTrigger asChild>
          {appearance === "action" ? (
            <Button type="button" variant="outline" size="sm">
              <CalendarIcon className="size-3.5" />
              <span>{displayString}</span>
            </Button>
          ) : (
            <div className="flex flex-row bg-muted border border-border rounded-md p-0.5 items-center cursor-pointer w-fit">
            <BareButton className="px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-[background-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 flex items-center justify-center gap-1.5 whitespace-nowrap bg-background text-foreground font-semibold">
              <CalendarIcon className="w-3 h-3 text-muted-foreground" />
              <span>{displayString}</span>
            </BareButton>
          </div>
          )}
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-0 rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="pt-3 px-4 pb-4">
            <DayPicker
              mode="single"
              month={month}
              onMonthChange={setMonth}
              selected={date}
              onSelect={handleSelect}
              numberOfMonths={1}
              locale={ptBR}
              hideNavigation
              components={{ Month: AnimatedMonth, MonthCaption: MonthCaption }}
              classNames={{
                root: "pareto-cal",
                months: "flex gap-4",
                month: "flex flex-col gap-0",
                month_caption: "w-full",
                weekdays: "flex mt-2",
                weekday: "text-[10px] font-medium text-muted-foreground/75 lowercase w-8 text-center select-none",
                weeks: "flex flex-col mt-0.5",
                week: "pareto-week-row flex",
                day: "w-8 h-8 p-0 relative",
                day_button: calendarDayButtonClass,
                today: "[&>button]:font-bold [&>button]:text-foreground",
                outside: "[&>button]:text-muted-foreground/40",
                selected: calendarSelectedDayClass,
              }}
            />
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}

export interface SmartMonthPickerProps {
  value?: Date;
  onChange?: (date: Date) => void;
  appearance?: "default" | "action" | "segmented";
  className?: string;
}

export function SmartMonthPicker({ value, onChange, appearance = "default", className }: SmartMonthPickerProps) {
  const [internalDate, setInternalDate] = useState<Date>(new Date());
  const [displayYear, setDisplayYear] = useState<number>((value || internalDate).getFullYear());

  const date = value || internalDate;

  useEffect(() => {
    if (value) {
      setDisplayYear(value.getFullYear());
    }
  }, [value]);

  const handleSelect = (monthIndex: number) => {
    const newDate = new Date(displayYear, monthIndex, 1);
    if (!value) setInternalDate(newDate);
    onChange?.(newDate);
  };

  const displayString = date ? format(date, "MMM yyyy", { locale: ptBR }) : "Selecione...";

  const months = [
    "jan", "fev", "mar", "abr", "mai", "jun",
    "jul", "ago", "set", "out", "nov", "dez"
  ];

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          {appearance === "segmented" ? (
            <BareButton
              type="button"
              className={cn(
                "h-7 px-2.5 rounded-md bg-card border border-border/60 text-xs font-semibold text-foreground shadow-2xs hover:bg-muted/40 transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer select-none",
                className
              )}
            >
              <CalendarIcon className="size-3.5 text-muted-foreground" />
              <span>{displayString}</span>
            </BareButton>
          ) : appearance === "action" ? (
            <Button type="button" variant="outline" size="sm" className={className}>
              <CalendarIcon className="size-3.5" />
              <span>{displayString}</span>
            </Button>
          ) : (
            <div className="flex flex-row bg-muted border border-border rounded-md p-0.5 items-center cursor-pointer w-fit">
            <BareButton className="px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-[background-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 flex items-center justify-center gap-1.5 whitespace-nowrap bg-background text-foreground font-semibold">
              <CalendarIcon className="w-3 h-3 text-muted-foreground" />
              <span>{displayString}</span>
            </BareButton>
          </div>
          )}
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-4 rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="flex flex-col gap-3 w-[220px]">
            {/* Header / Year Selector */}
            <div className="flex items-center justify-between px-1">
              <BareButton onClick={() => setDisplayYear(y => y - 1)} className={calendarNavButtonClass} type="button">
                <ChevronLeft className={cn("w-3.5 h-3.5 motion-safe:group-hover:-translate-x-0.5", navIconTransition)} />
              </BareButton>
              <span className="text-xs font-semibold text-foreground tracking-wide">
                {displayYear}
              </span>
              <BareButton onClick={() => setDisplayYear(y => y + 1)} className={calendarNavButtonClass} type="button">
                <ChevronRight className={cn("w-3.5 h-3.5 motion-safe:group-hover:translate-x-0.5", navIconTransition)} />
              </BareButton>
            </div>

            {/* Months Grid */}
            <div className="grid grid-cols-3 gap-2">
              {months.map((m, idx) => {
                const isSelected = date.getFullYear() === displayYear && date.getMonth() === idx;
                return (
                  <BareButton
                    key={m}
                    onClick={() => handleSelect(idx)}
                    className={cn(
                      "h-9 rounded-md text-xs lowercase font-medium transition-[background-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer flex items-center justify-center select-none",
                      isSelected
                        ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    {m}
                  </BareButton>
                );
              })}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
