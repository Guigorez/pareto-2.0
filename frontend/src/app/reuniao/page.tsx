"use client";

import { useState, useEffect } from "react";
import {
  useMeetingDashboard,
  useSaveMeetingDashboard,
  DashboardWidget,
} from "@/hooks/use-meeting-dashboard";
import { MeetingChartWidget } from "@/components/modules/reuniao/MeetingChartWidget";
import { ChartBuilderModal } from "@/components/modules/reuniao/ChartBuilderModal";
import { PresentationViewer } from "@/components/modules/reuniao/PresentationViewer";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Settings,
  Check,
  Loader2,
  LayoutDashboard,
  Play,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { subMonths, format, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function ReuniaoPage() {
  const { data: widgets = [], isLoading } = useMeetingDashboard();
  const { mutate: saveWidgets } = useSaveMeetingDashboard();

  const [localWidgets, setLocalWidgets] = useState<DashboardWidget[]>([]);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Presentation State
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);
  const [isMonthSelectorOpen, setIsMonthSelectorOpen] = useState(false);
  const [selectedMonthOffset, setSelectedMonthOffset] = useState("0");

  // Sync remote data to local state only once when loaded, or when exiting edit mode
  useEffect(() => {
    if (!isEditMode && widgets.length > 0 && localWidgets.length === 0) {
      setLocalWidgets(widgets);
    }
  }, [widgets, isEditMode, localWidgets.length]);

  const handleAddWidget = (newWidget: any) => {
    const updated = [...localWidgets, newWidget];
    setLocalWidgets(updated);
    saveWidgets(updated);
  };

  const handleRemoveWidget = (id: string) => {
    const updated = localWidgets.filter((w) => w.id !== id);
    setLocalWidgets(updated);
    saveWidgets(updated);
  };

  // --- Drag and Drop Handlers ---
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    // Required for standard HTML5 DnD to work
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Necessary to allow dropping
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const updated = [...localWidgets];
    const [movedItem] = updated.splice(draggedIndex, 1);
    updated.splice(dropIndex, 0, movedItem);

    setLocalWidgets(updated);
    saveWidgets(updated);
    setDraggedIndex(null);
  };

  const handleStartPresentation = () => {
    setIsMonthSelectorOpen(false);
    setIsPresentationOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-100px)]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const selectedDate = startOfMonth(
    subMonths(new Date(), parseInt(selectedMonthOffset)),
  );

  return (
    <div className="p-8 max-w-[1600px] mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Reunião Mensal
          </h1>
          <p className="text-muted-foreground mt-1">
            Painel executivo configurável. Crie sua visão personalizada
            arrastando os blocos.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="default"
            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-md border-transparent hidden md:flex"
            onClick={() => setIsMonthSelectorOpen(true)}
          >
            <Play className="w-4 h-4 mr-2 fill-current" />
            Iniciar Apresentação
          </Button>

          {localWidgets.length > 0 && (
            <Button
              variant={isEditMode ? "default" : "outline"}
              onClick={() => setIsEditMode(!isEditMode)}
              className={
                isEditMode
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white border-transparent"
                  : "bg-white dark:bg-slate-900"
              }
            >
              {isEditMode ? (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Concluir Edição
                </>
              ) : (
                <>
                  <Settings className="w-4 h-4 mr-2" />
                  Editar Painel
                </>
              )}
            </Button>
          )}
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Adicionar Gráfico
          </Button>
        </div>
      </div>

      {/* Dashboard Grid */}
      {localWidgets.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32 px-4 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900/50">
          <div className="p-5 bg-white dark:bg-slate-800 rounded-full shadow-sm mb-5">
            <LayoutDashboard className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-2xl font-semibold mb-2 text-slate-900 dark:text-white">
            Seu painel está vazio
          </h2>
          <p className="text-slate-500 text-center max-w-md mb-8">
            Construa a pauta da sua reunião agora. Adicione indicadores de
            vendas, financeiro ou estoque em poucos cliques.
          </p>
          <Button
            onClick={() => setIsModalOpen(true)}
            size="lg"
            className="h-12 px-8"
          >
            <Plus className="w-5 h-5 mr-2" />
            Criar Primeiro Gráfico
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {localWidgets.map((widget, index) => {
            const colSpanClass =
              (widget as any).w === 2
                ? "col-span-1 lg:col-span-2"
                : "col-span-1";

            return (
              <div
                key={widget.id}
                draggable={isEditMode}
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, index)}
                className={`transition-all duration-200 ${colSpanClass} ${
                  isEditMode
                    ? "cursor-move ring-4 ring-transparent hover:ring-primary/20 rounded-xl"
                    : ""
                } ${draggedIndex === index ? "opacity-40 scale-[0.98]" : "opacity-100"}`}
              >
                <MeetingChartWidget
                  config={widget as any}
                  isEditMode={isEditMode}
                  onRemove={handleRemoveWidget}
                />
              </div>
            );
          })}
        </div>
      )}

      <ChartBuilderModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        onSave={handleAddWidget}
      />

      {/* Presentation Month Selector */}
      <Dialog open={isMonthSelectorOpen} onOpenChange={setIsMonthSelectorOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Iniciar Apresentação</DialogTitle>
            <DialogDescription>
              Escolha o mês de referência para gerar a apresentação da reunião.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6">
            <Select
              value={selectedMonthOffset}
              onValueChange={setSelectedMonthOffset}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o mês" />
              </SelectTrigger>
              <SelectContent>
                {[0, 1, 2, 3, 4, 5, 6].map((offset) => {
                  const date = subMonths(new Date(), offset);
                  const label = format(date, "MMMM 'de' yyyy", {
                    locale: ptBR,
                  });
                  const displayLabel =
                    label.charAt(0).toUpperCase() + label.slice(1);
                  return (
                    <SelectItem key={offset} value={offset.toString()}>
                      {offset === 0
                        ? `Este Mês (${displayLabel})`
                        : displayLabel}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsMonthSelectorOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleStartPresentation}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              <Play className="w-4 h-4 mr-2 fill-current" /> Gerar Apresentação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* The Fullscreen Presentation Viewer */}
      {isPresentationOpen && (
        <PresentationViewer
          isOpen={isPresentationOpen}
          onClose={() => setIsPresentationOpen(false)}
          selectedMonth={selectedDate}
        />
      )}
    </div>
  );
}
