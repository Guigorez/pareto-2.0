"use client";

import { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Loader2, ChevronDown, ChevronRight, Check } from "lucide-react";
import { AvailableProduct } from "./types";
import api from "@/services/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import React, { useEffect } from "react";

interface AddProductDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sheetId: number;
  onAdded: () => void;
}

export function AddProductDialog({ isOpen, onClose, sheetId, onAdded }: AddProductDialogProps) {
  const [availableProducts, setAvailableProducts] = useState<AvailableProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
      loadProducts();
    }
  }, [isOpen]);

  const loadProducts = async () => {
    setLoadingProducts(true);
    try {
      const { data } = await api.get(`/sales/sop/available-products?sheet_id=${sheetId}`);
      setAvailableProducts(data.items || data);
    } catch (error) {
      toast.error("Erro ao carregar produtos");
    } finally {
      setLoadingProducts(false);
    }
  };

  const getCategory = (name: string) => {
    const firstWord = name.split(" ")[0];
    if (!firstWord || firstWord.length <= 2) return "GERAL";
    return firstWord.toUpperCase();
  };

  const filteredProducts = useMemo(() => {
    if (!searchTerm.trim()) return availableProducts;
    const term = searchTerm.toLowerCase();
    return availableProducts.filter(p => 
      p.product_name.toLowerCase().includes(term) || 
      (p.sku && p.sku.toLowerCase().includes(term))
    );
  }, [availableProducts, searchTerm]);

  const toggleSelection = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const toggleCategorySelection = (cat: string, items: AvailableProduct[]) => {
    const allSelected = items.every(i => selectedIds.has(i.material_id));
    const next = new Set(selectedIds);
    if (allSelected) {
      items.forEach(i => next.delete(i.material_id));
    } else {
      items.forEach(i => next.add(i.material_id));
    }
    setSelectedIds(next);
  };

  const handleAdd = async () => {
    if (selectedIds.size === 0) return;
    
    setSaving(true);
    try {
      const promises = Array.from(selectedIds).map(matId => 
        api.post(`/sales/sop/sheets/${sheetId}/products`, { material_id: matId })
      );
      await Promise.all(promises);
      toast.success(`${selectedIds.size} produto(s) adicionado(s) com sucesso`);
      onAdded();
      onClose();
    } catch (error) {
      toast.error("Erro ao adicionar produtos");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl bg-white dark:bg-[#0a0a0a] border-slate-100 dark:border-white/[0.08] transition-colors p-0 overflow-hidden flex flex-col h-[80vh]">
        <div className="p-6 pb-2 shrink-0">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-[#ededed] font-bold">Adicionar Produtos à Aba</DialogTitle>
          </DialogHeader>

          <div className="relative mt-4">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-white/40" />
            <Input
              placeholder="Buscar por nome ou SKU..."
              className="pl-9 bg-slate-50 dark:bg-[#000] border-slate-200 dark:border-white/10 text-sm h-9 dark:text-[#ededed] focus-visible:ring-slate-900 dark:focus-visible:ring-white/30 transition-colors"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50/50 dark:bg-[#000] mt-2 border-y border-slate-100 dark:border-white/[0.08]">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#111] shadow-sm z-10 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-white/40">
              <tr>
                <th className="py-2 px-4 w-10"></th>
                <th className="py-2 px-2 w-32">SKU</th>
                <th className="py-2 px-2">Produto</th>
              </tr>
            </thead>
            <tbody>
              {loadingProducts ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-slate-400 text-sm">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    Carregando produtos...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-slate-400 text-sm">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              ) : (
                filteredProducts.map(p => {
                  const isSelected = selectedIds.has(p.material_id);
                  return (
                    <tr 
                      key={p.material_id} 
                      className={cn(
                        "hover:bg-slate-50 dark:hover:bg-white/[0.02] cursor-pointer transition-colors",
                        isSelected && "bg-emerald-50/50 dark:bg-emerald-900/10"
                      )}
                      onClick={() => toggleSelection(p.material_id)}
                    >
                      <td className="py-1.5 px-4 border-b border-slate-100 dark:border-white/5">
                        <div className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                          isSelected ? "bg-emerald-500 border-emerald-500" : "border-slate-300 dark:border-white/30"
                        )}>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 border-b border-slate-100 dark:border-white/5 text-xs text-slate-600 dark:text-white/60 font-mono">
                        {p.sku || '-'}
                      </td>
                      <td className="py-1.5 px-2 border-b border-slate-100 dark:border-white/5 text-xs text-slate-800 dark:text-[#ededed]">
                        {p.product_name}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-white dark:bg-[#0a0a0a] flex items-center justify-between shrink-0">
          <div className="text-sm text-slate-500 dark:text-white/50">
            {selectedIds.size} produto(s) selecionado(s)
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving} className="text-slate-600 dark:text-white/70">
              Cancelar
            </Button>
            <Button 
              onClick={handleAdd} 
              disabled={selectedIds.size === 0 || saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Adicionar Selecionados
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
