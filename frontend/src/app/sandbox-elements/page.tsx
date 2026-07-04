"use client";

import React, { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DayPicker, useNavigation } from "react-day-picker";
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { subDays, format, isSameDay, addYears, subYears, addMonths, subMonths, startOfMonth, endOfMonth, startOfYear, endOfYear } from "date-fns";
import { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";

// CSS injetado diretamente — suporta tema claro e escuro
const calendarStyles = `
  /* TEMA ESCURO */
  .pareto-cal-dark .pareto-range-middle {
    background-color: #1c1c1c;
  }
  .pareto-cal-dark .pareto-week-row > .pareto-range-middle:first-child {
    border-radius: 4px 0 0 4px;
  }
  .pareto-cal-dark .pareto-week-row > .pareto-range-middle:last-child {
    border-radius: 0 4px 4px 0;
  }

  /* TEMA CLARO */
  .pareto-cal-light .pareto-range-middle {
    background-color: #f1f5f9; /* slate-100 */
  }
  .pareto-cal-light .pareto-week-row > .pareto-range-middle:first-child {
    border-radius: 4px 0 0 4px;
  }
  .pareto-cal-light .pareto-week-row > .pareto-range-middle:last-child {
    border-radius: 0 4px 4px 0;
  }
`;

const PRESETS = [
  { label: "Hoje", getValue: () => { const t = new Date(); return { from: t, to: t } } },
  { label: "Ontem", getValue: () => { const t = new Date(); return { from: subDays(t, 1), to: subDays(t, 1) } } },
  { label: "Última semana", getValue: () => { const t = new Date(); return { from: subDays(t, 7), to: t } } },
  { label: "Mês atual", getValue: () => { const t = new Date(); return { from: startOfMonth(t), to: endOfMonth(t) } } },
  { label: "Último mês", getValue: () => { const t = new Date(); return { from: subDays(t, 30), to: t } } },
  { label: "Últimos 3 meses", getValue: () => { const t = new Date(); return { from: subDays(t, 90), to: t } } },
  { label: "Ano atual", getValue: () => { const t = new Date(); return { from: startOfYear(t), to: endOfYear(t) } } },
];

function DarkMonthCaption(props: any) {
  const { calendarMonth } = props;
  const { goToMonth } = useNavigation();
  const displayMonth = calendarMonth?.date || new Date();

  return (
    <div className="flex items-center justify-between w-full h-[28px] px-1">
      <div className="flex items-center gap-0.5">
        <button onClick={() => goToMonth(subYears(displayMonth, 1))} className="p-1 text-white/30 hover:text-white transition-colors cursor-pointer" type="button">
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => goToMonth(subMonths(displayMonth, 1))} className="p-1 text-white/30 hover:text-white transition-colors cursor-pointer" type="button">
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>
      <span className="text-[12px] font-semibold text-[#ededed] lowercase tracking-wide">
        {format(displayMonth, "LLLL yyyy", { locale: ptBR })}
      </span>
      <div className="flex items-center gap-0.5">
        <button onClick={() => goToMonth(addMonths(displayMonth, 1))} className="p-1 text-white/30 hover:text-white transition-colors cursor-pointer" type="button">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => goToMonth(addYears(displayMonth, 1))} className="p-1 text-white/30 hover:text-white transition-colors cursor-pointer" type="button">
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function LightMonthCaption(props: any) {
  const { calendarMonth } = props;
  const { goToMonth } = useNavigation();
  const displayMonth = calendarMonth?.date || new Date();

  return (
    <div className="flex items-center justify-between w-full h-[28px] px-1">
      <div className="flex items-center gap-0.5">
        <button onClick={() => goToMonth(subYears(displayMonth, 1))} className="p-1 text-slate-400 hover:text-slate-900 transition-colors cursor-pointer" type="button">
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => goToMonth(subMonths(displayMonth, 1))} className="p-1 text-slate-400 hover:text-slate-900 transition-colors cursor-pointer" type="button">
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>
      <span className="text-[12px] font-semibold text-slate-900 lowercase tracking-wide">
        {format(displayMonth, "LLLL yyyy", { locale: ptBR })}
      </span>
      <div className="flex items-center gap-0.5">
        <button onClick={() => goToMonth(addMonths(displayMonth, 1))} className="p-1 text-slate-400 hover:text-slate-900 transition-colors cursor-pointer" type="button">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button onClick={() => goToMonth(addYears(displayMonth, 1))} className="p-1 text-slate-400 hover:text-slate-900 transition-colors cursor-pointer" type="button">
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function DarkDatePicker() {
  const [date, setDate] = useState<DateRange | undefined>({ from: subDays(new Date(), 14), to: new Date() });
  const [preset, setPreset] = useState<string>("Customizado");
  const [month, setMonth] = useState<Date>(date?.from || new Date());

  const handlePresetClick = (p: typeof PRESETS[0]) => {
    const newDate = p.getValue();
    setDate(newDate);
    setPreset(p.label);
    if (newDate.from) setMonth(newDate.from);
  };

  const displayString = date?.from
    ? (date.to && !isSameDay(date.from, date.to))
      ? `${format(date.from, "dd/MM")} - ${format(date.to, "dd/MM")}`
      : format(date.from, "dd/MM/yyyy")
    : "Selecione...";

  return (
    <div className="p-8 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-2xl w-full flex items-center justify-center min-h-[400px]">
      <Popover>
        <PopoverTrigger asChild>
          <div className="flex flex-row bg-white/[0.04] border border-white/[0.08] rounded-md p-0.5 items-center cursor-pointer shadow-lg">
            <button className="px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 whitespace-nowrap bg-[#0a0a0a] text-[#ededed] shadow-sm font-semibold">
              <CalendarIcon className="w-3 h-3 opacity-60" />
              <span>{displayString}</span>
            </button>
          </div>
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-0 rounded-2xl border border-white/[0.08] bg-[#050505] shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="flex items-stretch">
            {/* Sidebar */}
            <div className="w-[130px] border-r border-white/[0.08] bg-[#000] flex flex-col pt-3 px-2 pb-3 gap-0.5">
              {PRESETS.map((p) => {
                const isSelected = preset === p.label;
                return (
                  <button
                    key={p.label}
                    onClick={() => handlePresetClick(p)}
                    className={cn(
                      "w-full text-left px-2 h-[28px] flex items-center rounded-md text-[12px] font-medium transition-colors justify-between",
                      isSelected ? "bg-white/10 text-white" : "text-white/50 hover:text-[#ededed] hover:bg-white/5"
                    )}
                  >
                    {p.label}
                    {isSelected && <ChevronRight className="w-3 h-3 text-white/60" />}
                  </button>
                );
              })}
            </div>

            {/* Calendário */}
            <div className="pt-3 px-4 pb-4">
              <DayPicker
                mode="range"
                month={month}
                onMonthChange={setMonth}
                selected={date}
                onSelect={(range) => { setDate(range); setPreset("Customizado"); }}
                numberOfMonths={2}
                locale={ptBR}
                hideNavigation
                components={{ MonthCaption: DarkMonthCaption }}
                classNames={{
                  root: "pareto-cal-dark",
                  months: "flex gap-4",
                  month: "flex flex-col gap-0",
                  month_caption: "w-full",
                  weekdays: "flex mt-2",
                  weekday: "text-[10px] font-normal text-white/35 lowercase w-8 text-center select-none",
                  weeks: "flex flex-col mt-0.5",
                  week: "pareto-week-row flex",
                  day: "w-8 h-8 p-0 relative",
                  day_button: "w-8 h-8 text-[12px] font-normal text-white/80 rounded-md hover:bg-white/10 hover:text-white transition-colors cursor-pointer",
                  range_start: "[&>button]:bg-white [&>button]:text-black [&>button]:font-semibold [&>button]:rounded-md [&>button:hover]:bg-white",
                  range_end: "[&>button]:bg-white [&>button]:text-black [&>button]:font-semibold [&>button]:rounded-md [&>button:hover]:bg-white",
                  range_middle: "pareto-range-middle [&>button]:bg-transparent [&>button]:text-white/85 [&>button]:rounded-none",
                  today: "[&>button]:font-bold [&>button]:text-white",
                  outside: "[&>button]:text-white/20",
                  selected: "",
                }}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function LightDatePicker() {
  const [date, setDate] = useState<DateRange | undefined>({ from: subDays(new Date(), 14), to: new Date() });
  const [preset, setPreset] = useState<string>("Customizado");
  const [month, setMonth] = useState<Date>(date?.from || new Date());

  const handlePresetClick = (p: typeof PRESETS[0]) => {
    const newDate = p.getValue();
    setDate(newDate);
    setPreset(p.label);
    if (newDate.from) setMonth(newDate.from);
  };

  const displayString = date?.from
    ? (date.to && !isSameDay(date.from, date.to))
      ? `${format(date.from, "dd/MM")} - ${format(date.to, "dd/MM")}`
      : format(date.from, "dd/MM/yyyy")
    : "Selecione...";

  return (
    <div className="p-8 border border-slate-200 rounded-2xl bg-white shadow-xl w-full flex items-center justify-center min-h-[400px]">
      <Popover>
        <PopoverTrigger asChild>
          <div className="flex flex-row bg-slate-100 border border-slate-200 rounded-md p-0.5 items-center cursor-pointer shadow-sm">
            <button className="px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 whitespace-nowrap bg-white text-slate-900 shadow-sm font-semibold">
              <CalendarIcon className="w-3 h-3 text-slate-500" />
              <span>{displayString}</span>
            </button>
          </div>
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-0 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          align="end"
        >
          <div className="flex items-stretch">
            {/* Sidebar */}
            <div className="w-[130px] border-r border-slate-200 bg-slate-50 flex flex-col pt-3 px-2 pb-3 gap-0.5">
              {PRESETS.map((p) => {
                const isSelected = preset === p.label;
                return (
                  <button
                    key={p.label}
                    onClick={() => handlePresetClick(p)}
                    className={cn(
                      "w-full text-left px-2 h-[28px] flex items-center rounded-md text-[12px] font-medium transition-colors justify-between",
                      isSelected ? "bg-slate-200 text-slate-900" : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                    )}
                  >
                    {p.label}
                    {isSelected && <ChevronRight className="w-3 h-3 text-slate-500" />}
                  </button>
                );
              })}
            </div>

            {/* Calendário */}
            <div className="pt-3 px-4 pb-4">
              <DayPicker
                mode="range"
                month={month}
                onMonthChange={setMonth}
                selected={date}
                onSelect={(range) => { setDate(range); setPreset("Customizado"); }}
                numberOfMonths={2}
                locale={ptBR}
                hideNavigation
                components={{ MonthCaption: LightMonthCaption }}
                classNames={{
                  root: "pareto-cal-light",
                  months: "flex gap-4",
                  month: "flex flex-col gap-0",
                  month_caption: "w-full",
                  weekdays: "flex mt-2",
                  weekday: "text-[10px] font-medium text-slate-400 lowercase w-8 text-center select-none",
                  weeks: "flex flex-col mt-0.5",
                  week: "pareto-week-row flex",
                  day: "w-8 h-8 p-0 relative",
                  day_button: "w-8 h-8 text-[12px] font-medium text-slate-700 rounded-md hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer",
                  range_start: "[&>button]:bg-slate-900 [&>button]:text-white [&>button]:font-semibold [&>button]:rounded-md [&>button:hover]:bg-slate-900",
                  range_end: "[&>button]:bg-slate-900 [&>button]:text-white [&>button]:font-semibold [&>button]:rounded-md [&>button:hover]:bg-slate-900",
                  range_middle: "pareto-range-middle [&>button]:bg-transparent [&>button]:text-slate-700 [&>button]:rounded-none",
                  today: "[&>button]:font-bold [&>button]:text-slate-900",
                  outside: "[&>button]:text-slate-300",
                  selected: "",
                }}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export default function SandboxElementsPage() {
  return (
    <div className="min-h-screen p-6 md:p-12 w-full bg-[#000000] overflow-hidden relative">
      <style>{calendarStyles}</style>

      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none z-0" />

      <div className="relative z-10 max-w-6xl mx-auto space-y-16 animate-in fade-in duration-700">

        <div className="space-y-4 border-b border-white/[0.08] pb-6">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-white/40">Pareto</span>
            <span className="text-white/40">/</span>
            <span className="font-medium text-[#ededed]">Smart Calendars</span>
          </div>
          <h1 className="text-3xl font-sans tracking-tight text-[#ededed]">O "Smart" Date Picker</h1>
        </div>

        <div className="pb-20 space-y-12">
          
          <section className="space-y-4">
            <h2 className="text-sm font-medium text-[#ededed]">Tema Escuro (Sales)</h2>
            <DarkDatePicker />
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-medium text-[#ededed]">Tema Claro</h2>
            {/* Um container branco só para o calendário claro aparecer no fundo escuro da página */}
            <div className="p-8 rounded-3xl bg-slate-50 w-full border border-white/[0.08]">
              <LightDatePicker />
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
