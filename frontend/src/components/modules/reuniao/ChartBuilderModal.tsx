import React, { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  METRIC_CATALOG,
  MetricDefinition,
  ChartType,
  TimePeriod,
  MetricCategory,
} from "@/config/metric-catalog";
import {
  BarChart3,
  LineChart,
  PieChart,
  TrendingUp,
  Table,
  Type,
  Rows3,
  LayoutGrid,
} from "lucide-react";
const generateId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2, 9);

interface ChartBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (widget: any) => void;
}

const PERIODS: { value: TimePeriod; label: string }[] = [
  { value: "this_month", label: "Este Mês" },
  { value: "last_month", label: "Mês Passado" },
  { value: "last_3_months", label: "Últimos 3 Meses" },
  { value: "last_6_months", label: "Últimos 6 Meses" },
  { value: "this_year", label: "Este Ano" },
  { value: "last_12_months", label: "Últimos 12 Meses" },
];

const CATEGORIES: MetricCategory[] = ["Vendas", "Financeiro", "Estoque"];

export function ChartBuilderModal({
  open,
  onOpenChange,
  onSave,
}: ChartBuilderModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<MetricCategory | "">(
    "",
  );
  const [selectedMetricKey, setSelectedMetricKey] = useState<string>("");
  const [selectedChartType, setSelectedChartType] = useState<ChartType | "">(
    "",
  );
  const [selectedPeriod, setSelectedPeriod] =
    useState<TimePeriod>("last_3_months");
  const [customTitle, setCustomTitle] = useState("");
  const [widgetWidth, setWidgetWidth] = useState<1 | 2>(1); // 1 = half width, 2 = full width

  // Filter metrics by category
  const availableMetrics = useMemo(() => {
    if (!selectedCategory) return METRIC_CATALOG;
    return METRIC_CATALOG.filter((m) => m.category === selectedCategory);
  }, [selectedCategory]);

  const currentMetric = useMemo(() => {
    return METRIC_CATALOG.find((m) => m.key === selectedMetricKey);
  }, [selectedMetricKey]);

  // Reset dependents when parent changes
  const handleCategoryChange = (val: string) => {
    setSelectedCategory(val as MetricCategory);
    setSelectedMetricKey("");
    setSelectedChartType("");
  };

  const handleMetricChange = (val: string) => {
    setSelectedMetricKey(val);
    const metric = METRIC_CATALOG.find((m) => m.key === val);
    if (metric && metric.availableCharts.length > 0) {
      setSelectedChartType(metric.availableCharts[0]); // Auto-select first available chart
      setCustomTitle(metric.label); // Auto-fill title
    } else {
      setSelectedChartType("");
    }
  };

  const handleSave = () => {
    if (!currentMetric || !selectedChartType) return;

    const newWidget = {
      id: generateId(),
      metricKey: selectedMetricKey,
      chartType: selectedChartType,
      period: selectedPeriod,
      title: customTitle || currentMetric.label,
      w: widgetWidth,
      h: 1, // Default height
    };

    onSave(newWidget);
    onOpenChange(false);

    // Reset state
    setTimeout(() => {
      setSelectedCategory("");
      setSelectedMetricKey("");
      setSelectedChartType("");
      setCustomTitle("");
      setWidgetWidth(1);
    }, 300);
  };

  const renderChartIcon = (type: string) => {
    switch (type) {
      case "bar":
      case "stacked-bar":
        return <BarChart3 className="w-4 h-4 mr-2" />;
      case "bar-horizontal":
        return <Rows3 className="w-4 h-4 mr-2" />;
      case "line":
      case "area":
        return <LineChart className="w-4 h-4 mr-2" />;
      case "pie":
        return <PieChart className="w-4 h-4 mr-2" />;
      case "kpi":
        return <Type className="w-4 h-4 mr-2" />;
      case "table":
        return <Table className="w-4 h-4 mr-2" />;
      default:
        return <TrendingUp className="w-4 h-4 mr-2" />;
    }
  };

  const getChartLabel = (type: string) => {
    const labels: Record<string, string> = {
      bar: "Gráfico de Barras",
      "stacked-bar": "Barras Empilhadas",
      "bar-horizontal": "Barras Horizontais",
      line: "Gráfico de Linha",
      area: "Gráfico de Área",
      pie: "Gráfico de Pizza",
      kpi: "Indicador (Número Grande)",
      table: "Tabela de Dados",
    };
    return labels[type] || type;
  };

  const isComplete = selectedMetricKey && selectedChartType && selectedPeriod;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] bg-slate-50 dark:bg-slate-950">
        <DialogHeader>
          <DialogTitle>Adicionar Novo Gráfico</DialogTitle>
          <DialogDescription>
            Crie um gráfico personalizado escolhendo os dados de negócio
            disponíveis.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-4">
          {/* Step 1 & 2: Category and Metric */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>1. Categoria (Módulo)</Label>
              <Select
                value={selectedCategory}
                onValueChange={handleCategoryChange}
              >
                <SelectTrigger className="bg-white dark:bg-slate-900">
                  <SelectValue placeholder="Todas as Categorias" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Categorias</SelectItem>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>2. O que você quer analisar?</Label>
              <Select
                value={selectedMetricKey}
                onValueChange={handleMetricChange}
              >
                <SelectTrigger className="bg-white dark:bg-slate-900">
                  <SelectValue placeholder="Selecione a métrica..." />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  {availableMetrics.map((m) => (
                    <SelectItem key={m.key} value={m.key}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {currentMetric && (
            <div className="bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 p-3 rounded-md text-sm border border-blue-100 dark:border-blue-900/50">
              <strong>O que é isso?</strong> {currentMetric.description}
            </div>
          )}

          {/* Step 3: Chart Type */}
          <div className="space-y-3">
            <Label>3. Como quer visualizar?</Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {!currentMetric ? (
                <div className="col-span-full text-sm text-slate-400 p-4 text-center border-2 border-dashed rounded-lg border-slate-200 dark:border-slate-800">
                  Selecione uma métrica primeiro
                </div>
              ) : (
                currentMetric.availableCharts.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedChartType(type)}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all ${
                      selectedChartType === type
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {renderChartIcon(type)}
                    <span className="text-[10px] mt-2 font-medium text-center leading-tight">
                      {getChartLabel(type)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Step 4 & 5: Period and Formatting */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="space-y-2 md:col-span-5">
              <Label>4. Período</Label>
              <Select
                value={selectedPeriod}
                onValueChange={(v: any) => setSelectedPeriod(v)}
              >
                <SelectTrigger className="bg-white dark:bg-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIODS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 md:col-span-7">
              <Label>5. Título do Gráfico (Opcional)</Label>
              <Input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Ex: Margem Líquida Q1"
                className="bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          {/* Layout Preference */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Label className="text-xs text-slate-500 uppercase tracking-wider">
              Tamanho no Painel
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={widgetWidth === 1 ? "default" : "outline"}
                size="sm"
                className="w-full text-xs"
                onClick={() => setWidgetWidth(1)}
              >
                <LayoutGrid className="w-4 h-4 mr-2 shrink-0" /> Metade (1/2)
              </Button>
              <Button
                type="button"
                variant={widgetWidth === 2 ? "default" : "outline"}
                size="sm"
                className="w-full text-xs"
                onClick={() => setWidgetWidth(2)}
              >
                <Rows3 className="w-4 h-4 mr-2 shrink-0" /> Largura Total
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={!isComplete}>
            Adicionar ao Painel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
