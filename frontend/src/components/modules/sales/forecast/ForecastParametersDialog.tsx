import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ForecastParameters } from "./ForecastTypes";

interface ForecastParametersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parameters: ForecastParameters;
  onSave: (newParams: ForecastParameters) => void;
}

export function ForecastParametersDialog({
  open,
  onOpenChange,
  parameters,
  onSave
}: ForecastParametersDialogProps) {
  const [params, setParams] = useState<ForecastParameters>(parameters);

  useEffect(() => {
    if (open) {
      setParams(parameters);
    }
  }, [open, parameters]);

  const handleChange = (field: keyof ForecastParameters, value: number) => {
    setParams(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    onSave(params);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Ajustar Parâmetros Globais</DialogTitle>
          <DialogDescription>
            Defina as taxas fixas e o saldo inicial para a simulação do DRE e Fluxo de Caixa.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <label className="text-right text-sm font-medium col-span-2">
              Saldo Inicial de Caixa
            </label>
            <input
              type="number"
              className="col-span-2 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
              value={params.startingBalance}
              onChange={(e) => handleChange("startingBalance", Number(e.target.value) || 0)}
            />
          </div>
          
          <div className="grid grid-cols-4 items-center gap-4">
            <label className="text-right text-sm font-medium col-span-2">
              Impostos (%)
            </label>
            <input
              type="number"
              step="0.1"
              className="col-span-2 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
              value={params.taxPercentage}
              onChange={(e) => handleChange("taxPercentage", Number(e.target.value) || 0)}
            />
          </div>
          
          <div className="grid grid-cols-4 items-center gap-4">
            <label className="text-right text-sm font-medium col-span-2">
              Comissões (%)
            </label>
            <input
              type="number"
              step="0.1"
              className="col-span-2 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
              value={params.commissionPercentage}
              onChange={(e) => handleChange("commissionPercentage", Number(e.target.value) || 0)}
            />
          </div>
          
          <div className="grid grid-cols-4 items-center gap-4">
            <label className="text-right text-sm font-medium col-span-2">
              Frete (%)
            </label>
            <input
              type="number"
              step="0.1"
              className="col-span-2 flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
              value={params.freightPercentage}
              onChange={(e) => handleChange("freightPercentage", Number(e.target.value) || 0)}
            />
          </div>
        </div>
        
        <DialogFooter>
          <button
            onClick={handleSave}
            className="bg-indigo-600 text-white hover:bg-indigo-700 px-4 py-2 rounded-md text-sm font-medium transition-colors"
          >
            Salvar Alterações
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
