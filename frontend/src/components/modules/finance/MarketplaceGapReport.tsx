import { useState, useMemo } from "react";
import { format, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CalendarIcon, Loader2, AlertCircle, ExternalLink, Download } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { MARKETPLACE_LABELS } from "@/types/marketplace";

interface GapReportItem {
  sale_id: number;
  erp_order_id: number;
  marketplace_order_id: string | null;
  issue_date: string;
  total_value: number;
  channel: string;
  status: string;
  posicao: string | null;
}

interface GapReportResponse {
  marketplace: string;
  start_date: string;
  end_date: string;
  total_erp_sales: number;
  consolidated_sales: number;
  gap_sales: number;
  items: GapReportItem[];
}

function formatCurrency(val: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);
}

export function MarketplaceGapReport() {
  const [marketplace, setMarketplace] = useState<string>("shopee");
  const [date, setDate] = useState<{ from: Date; to: Date }>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });

  const startDateStr = format(date.from, "yyyy-MM-dd");
  const endDateStr = format(date.to, "yyyy-MM-dd");

  const { data, isLoading, error } = useQuery<GapReportResponse>({
    queryKey: ["gap-report", marketplace, startDateStr, endDateStr],
    queryFn: async () => {
      const res = await api.get("/finance/marketplace/gap-report", {
        params: { marketplace, start_date: startDateStr, end_date: endDateStr },
      });
      return res.data;
    },
  });

  const handleExportCsv = () => {
    if (!data || data.items.length === 0) return;
    
    const headers = ["Data", "ID Pedido ERP", "ID Pedido MKP", "Canal", "Status", "Valor Total"];
    const rows = data.items.map(item => [
      item.issue_date,
      item.erp_order_id,
      item.marketplace_order_id || "-",
      item.channel,
      item.status,
      item.total_value.toString()
    ]);
    
    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `gap_report_${marketplace}_${startDateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-end bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="space-y-1.5 w-full sm:w-auto">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Marketplace</label>
          <Select value={marketplace} onValueChange={setMarketplace}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(MARKETPLACE_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5 w-full sm:w-auto">
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Período</label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn("w-full sm:w-[260px] justify-start text-left font-normal", !date && "text-muted-foreground")}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "dd/MM/yyyy")} - {format(date.to, "dd/MM/yyyy")}
                    </>
                  ) : (
                    format(date.from, "dd/MM/yyyy")
                  )
                ) : (
                  <span>Selecione um período</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={date?.from}
                selected={date}
                onSelect={(d: any) => d && setDate(d)}
                numberOfMonths={2}
                locale={ptBR}
              />
            </PopoverContent>
          </Popover>
        </div>
        
        <Button 
          variant="outline" 
          className="ml-auto flex items-center gap-2"
          onClick={handleExportCsv}
          disabled={!data || data.items.length === 0}
        >
          <Download className="w-4 h-4" />
          Exportar CSV
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center bg-white rounded-xl border border-slate-200">
          <Loader2 className="h-8 w-8 text-slate-800 animate-spin" />
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Erro ao carregar relatório</AlertTitle>
          <AlertDescription>Ocorreu um erro ao buscar os dados. Tente novamente mais tarde.</AlertDescription>
        </Alert>
      ) : data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total ERP</p>
              <p className="text-3xl font-bold text-slate-800">{data.total_erp_sales}</p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Consolidados</p>
              <p className="text-3xl font-bold text-emerald-600">{data.consolidated_sales}</p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-rose-200 shadow-sm flex flex-col justify-center bg-rose-50/50">
              <p className="text-xs font-semibold text-rose-500 uppercase tracking-wider mb-1">Gap (Faltantes)</p>
              <p className="text-3xl font-bold text-rose-600">{data.gap_sales}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/50">
              <h3 className="font-semibold text-slate-800">Pedidos Faltantes ({data.gap_sales})</h3>
              <p className="text-sm text-slate-500">
                Estes pedidos existem no seu ERP dentro deste período, mas ainda não foram confirmados por nenhuma planilha de consolidação.
              </p>
            </div>
            
            {data.items.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center text-slate-500">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                </div>
                <h4 className="text-lg font-semibold text-slate-700 mb-1">Tudo certo!</h4>
                <p>Nenhum pedido faltante encontrado para o período e marketplace selecionados.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 bg-slate-50 border-b border-slate-200 uppercase">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Data ERP</th>
                      <th className="px-6 py-3 font-semibold">Pedido ERP</th>
                      <th className="px-6 py-3 font-semibold">Pedido MKP</th>
                      <th className="px-6 py-3 font-semibold">Status ERP</th>
                      <th className="px-6 py-3 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((item) => (
                      <tr key={item.sale_id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                          {format(new Date(item.issue_date), "dd/MM/yyyy")}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-900">
                          #{item.erp_order_id}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-500 font-mono">
                          {item.marketplace_order_id || <span className="text-slate-300">Sem ID Externo</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                            {item.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right font-medium text-slate-900 tabular-nums">
                          {formatCurrency(item.total_value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
