import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useState } from "react";
import { format, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CalendarIcon, AlertCircle, CheckCircle2, Download } from "lucide-react";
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
      <div className="card-surface-elevated flex flex-col sm:flex-row gap-4 items-end bg-white dark:bg-[#131316] p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs">
        <div className="space-y-1.5 w-full sm:w-auto">
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Marketplace</label>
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
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Período</label>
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
                onSelect={(d) => {
                  if (d?.from) {
                    setDate({ from: d.from, to: d.to ?? d.from });
                  }
                }}
                numberOfMonths={2}
                locale={ptBR}
              />
            </PopoverContent>
          </Popover>
        </div>
        
        <Button 
          variant="outline" 
          size="sm"
          className="ml-auto gap-2"
          onClick={handleExportCsv}
          disabled={!data || data.items.length === 0}
        >
          <Download className="w-4 h-4" />
          Exportar CSV
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center bg-white dark:bg-[#131316] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs">
          <Spinner size="lg" variant="primary" />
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
            <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs flex flex-col justify-center">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Total ERP</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-foreground">{data.total_erp_sales}</p>
            </div>
            <div className="card-surface-elevated bg-white dark:bg-[#131316] p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs flex flex-col justify-center">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Consolidados</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{data.consolidated_sales}</p>
            </div>
            <div className="bg-rose-500/5 p-5 rounded-xl border border-rose-500/20 shadow-xs flex flex-col justify-center">
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mb-1">Gap (Faltantes)</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">{data.gap_sales}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131316] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
              <h3 className="font-semibold text-sm text-foreground">Pedidos Faltantes ({data.gap_sales})</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Estes pedidos existem no seu ERP dentro deste período, mas ainda não foram confirmados por nenhuma planilha de consolidação.
              </p>
            </div>
            
            {data.items.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
                title="Tudo certo!"
                description="Nenhum pedido faltante encontrado para o período e marketplace selecionados."
              />
            ) : (
              <div className="overflow-x-auto">
                <Table className="w-full text-xs text-left">
                  <TableHeader className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80">
                    <TableRow>
                      <TableHead className="px-6 py-3 font-medium">Data ERP</TableHead>
                      <TableHead className="px-6 py-3 font-medium">Pedido ERP</TableHead>
                      <TableHead className="px-6 py-3 font-medium">Pedido MKP</TableHead>
                      <TableHead className="px-6 py-3 font-medium">Status ERP</TableHead>
                      <TableHead className="px-6 py-3 font-medium text-right">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {data.items.map((item) => (
                      <TableRow key={item.sale_id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                        <TableCell className="px-6 py-3.5 whitespace-nowrap text-muted-foreground font-mono tabular-nums">
                          {format(new Date(item.issue_date), "dd/MM/yyyy")}
                        </TableCell>
                        <TableCell className="px-6 py-3.5 whitespace-nowrap font-mono font-semibold text-foreground tabular-nums">
                          #{item.erp_order_id}
                        </TableCell>
                        <TableCell className="px-6 py-3.5 whitespace-nowrap text-muted-foreground font-mono tabular-nums">
                          {item.marketplace_order_id || <span className="text-zinc-400 dark:text-zinc-600">Sem ID Externo</span>}
                        </TableCell>
                        <TableCell className="px-6 py-3.5 whitespace-nowrap">
                          <Badge variant="neutral" size="xs">
                            {item.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-6 py-3.5 whitespace-nowrap text-right font-mono font-semibold text-foreground tabular-nums">
                          {formatCurrency(item.total_value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
