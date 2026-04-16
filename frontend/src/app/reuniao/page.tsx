"use client";

import { useState } from "react";
import { format, subMonths } from "date-fns";
import { Loader2, AlertCircle } from "lucide-react";

import { useMeetingBI } from "@/hooks/use-meeting-bi";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExecutiveView } from "@/components/modules/reuniao/tabs/ExecutiveView";
import { ProductMarginView } from "@/components/modules/reuniao/tabs/ProductMarginView";
import { MarketplaceGeoView } from "@/components/modules/reuniao/tabs/MarketplaceGeoView";
import { FreightGeoView } from "@/components/modules/reuniao/tabs/FreightGeoView";
import { DeepDiveView } from "@/components/modules/reuniao/tabs/DeepDiveView";

// Utility to mount previous 12 months for selector
function buildMonthOptions() {
  const options = [];
  const today = new Date();
  for (let i = 0; i < 12; i++) {
    const d = subMonths(today, i);
    options.push({
      value: format(d, "yyyy-MM"),
      label: format(d, "MM/yyyy"),
    });
  }
  return options;
}

export default function ReuniaoPage() {
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => {
    const defaultDate = new Date();
    defaultDate.setDate(0); // Ultimo dia do mes anterior
    return format(defaultDate, "yyyy-MM");
  });
  
  const [genderChannelFilter, setGenderChannelFilter] = useState<string>("all");
  const [genderProductFilter, setGenderProductFilter] = useState<string>("all");

  const monthOptions = buildMonthOptions();

  // O Hook faz todo o trabalho pesado nos bastidores
  const hookData = useMeetingBI(selectedPeriod, genderChannelFilter, genderProductFilter);

  if (hookData.isLoading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          <p className="text-sm font-semibold uppercase tracking-widest">Processando milhares de dados...</p>
        </div>
      </div>
    );
  }

  if (hookData.isError) {
    return (
      <div className="flex h-[80vh] items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center text-center">
          <AlertCircle className="mb-4 h-12 w-12 text-rose-500" />
          <h2 className="mb-2 text-lg font-black tracking-tight text-slate-900 dark:text-white">
            Falha ao carregar o Business Intelligence
          </h2>
          <p className="text-sm font-bold text-slate-500">
            Não foi possível montar as séries temporais. Verifique a conexão com a API de Vendas.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 p-4 md:p-8">
      {/* Header & Filtros Style: Pílula (Compact SaaS) */}
      <div className="flex flex-col items-start gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tighter text-slate-900 dark:text-white">
            Reunião Mensal
          </h1>
          <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-400">
            Performance, Margens e Marketplaces
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="h-10 w-[140px] rounded-[12px] ring-1 ring-slate-200 border-0 shadow-sm text-[11px] font-extrabold uppercase dark:bg-[#0a0a0a] dark:ring-white/5">
              <SelectValue placeholder="Mês" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {monthOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs font-semibold">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={genderChannelFilter} onValueChange={setGenderChannelFilter}>
            <SelectTrigger className="h-10 w-[160px] rounded-[12px] ring-1 ring-slate-200 border-0 shadow-sm text-[11px] font-extrabold uppercase dark:bg-[#0a0a0a] dark:ring-white/5">
              <SelectValue placeholder="Marketplace" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="text-xs font-semibold">Todos</SelectItem>
              {hookData.genderChannelOptions.map((opt: string) => (
                <SelectItem key={opt} value={opt} className="text-xs font-semibold">{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={genderProductFilter} onValueChange={setGenderProductFilter}>
            <SelectTrigger className="h-10 w-[200px] rounded-[12px] ring-1 ring-slate-200 border-0 shadow-sm text-[11px] font-extrabold uppercase dark:bg-[#0a0a0a] dark:ring-white/5">
              <SelectValue placeholder="Produto" />
            </SelectTrigger>
            <SelectContent className="rounded-xl max-h-[300px]">
              <SelectItem value="all" className="text-xs font-semibold">Todos</SelectItem>
              {hookData.genderProductOptions.map((opt: string) => (
                <SelectItem key={opt} value={opt} className="text-xs font-semibold">{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabs Container */}
      <Tabs defaultValue="executive" className="w-full">
        {/* Style Pílula/Inativo vs Ativo para a TabsList */}
        <div className="mb-6 overflow-x-auto pb-2">
          <TabsList className="inline-flex h-11 items-center justify-start rounded-[14px] bg-slate-100 p-1 dark:bg-white/5">
            <TabsTrigger 
              value="executive" 
              className="rounded-[10px] px-4 py-2 text-[11px] font-extrabold uppercase text-slate-500 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#0a0a0a] dark:data-[state=active]:text-white transition-all"
            >
              Visão Executiva
            </TabsTrigger>
            <TabsTrigger 
              value="products" 
              className="rounded-[10px] px-4 py-2 text-[11px] font-extrabold uppercase text-slate-500 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#0a0a0a] dark:data-[state=active]:text-white transition-all"
            >
              Produtos & Margem
            </TabsTrigger>
            <TabsTrigger 
              value="marketplaces" 
              className="rounded-[10px] px-4 py-2 text-[11px] font-extrabold uppercase text-slate-500 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#0a0a0a] dark:data-[state=active]:text-white transition-all"
            >
              Marketplaces
            </TabsTrigger>
            <TabsTrigger 
              value="freight" 
              className="rounded-[10px] px-4 py-2 text-[11px] font-extrabold uppercase text-slate-500 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#0a0a0a] dark:data-[state=active]:text-white transition-all"
            >
              Frete & Geografia
            </TabsTrigger>
            <TabsTrigger 
              value="deepdive" 
              className="rounded-[10px] px-4 py-2 text-[11px] font-extrabold uppercase text-slate-500 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-[#0a0a0a] dark:data-[state=active]:text-white transition-all"
            >
              Deep Dive
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="mt-2 min-h-[500px]">
          <TabsContent value="executive" className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <ExecutiveView hookData={hookData} />
          </TabsContent>
          <TabsContent value="products" className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <ProductMarginView hookData={hookData} />
          </TabsContent>
          <TabsContent value="marketplaces" className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <MarketplaceGeoView hookData={hookData} />
          </TabsContent>
          <TabsContent value="freight" className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <FreightGeoView hookData={hookData} />
          </TabsContent>
          <TabsContent value="deepdive" className="m-0 focus-visible:outline-none focus-visible:ring-0">
            <DeepDiveView hookData={hookData} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
