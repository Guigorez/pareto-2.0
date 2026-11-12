"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
      <DialogContent className="max-w-3xl bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 transition-colors p-0 overflow-hidden flex flex-col h-[80vh] shadow-xl">
        <div className="p-5 pb-3.5 shrink-0 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30">
          <DialogHeader>
            <DialogTitle className="text-zinc-950 dark:text-zinc-50 font-semibold text-base flex items-center gap-2">
              Adicionar Produtos à Família
            </DialogTitle>
          </DialogHeader>

          <div className="relative mt-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            <Input
              placeholder="Buscar por nome ou SKU do produto..."
              className="pl-9 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 text-xs h-9 text-zinc-950 dark:text-zinc-50"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-white dark:bg-[#131316]">
          <Table className="w-full text-left text-xs border-collapse">
            <TableHeader className="sticky top-0 bg-zinc-50/90 dark:bg-zinc-900/80 backdrop-blur-xs border-b border-zinc-200/80 dark:border-zinc-800/80 z-10 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <TableRow>
                <TableHead className="py-2.5 px-4 w-12 text-center">
                  <span className="sr-only">Selecionar</span>
                </TableHead>
                <TableHead className="py-2.5 px-3 w-32 font-medium">SKU</TableHead>
                <TableHead className="py-2.5 px-3 font-medium">Produto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {loadingProducts ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-16 text-center text-zinc-500 dark:text-zinc-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    <span className="text-xs font-medium">Carregando catálogo de produtos...</span>
                  </TableCell>
                </TableRow>
              ) : filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-16 text-center text-zinc-500 dark:text-zinc-400">
                    <p className="text-xs font-medium">Nenhum produto disponível encontrado.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredProducts.map(p => {
                  const isSelected = selectedIds.has(p.material_id);
                  return (
                    <TableRow 
                      key={p.material_id} 
                      className={cn(
                        "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer transition-colors select-none",
                        isSelected && "bg-indigo-500/5 hover:bg-indigo-500/10"
                      )}
                      onClick={() => toggleSelection(p.material_id)}
                    >
                      <TableCell className="py-2 px-4 text-center">
                        <div className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-colors mx-auto",
                          isSelected ? "bg-primary border-primary text-primary-foreground" : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#131316]"
                        )}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </TableCell>
                      <TableCell className="py-2 px-3 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {p.sku || '—'}
                      </TableCell>
                      <TableCell className="py-2 px-3 text-xs text-zinc-950 dark:text-zinc-50 font-medium">
                        {p.product_name}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="p-4 bg-zinc-50/50 dark:bg-zinc-900/30 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between shrink-0">
          <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            <strong className="text-zinc-950 dark:text-zinc-50 font-semibold">{selectedIds.size}</strong> produto(s) selecionado(s)
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving} className="text-xs cursor-pointer">
              Cancelar
            </Button>
            <Button 
              size="sm"
              onClick={handleAdd} 
              disabled={selectedIds.size === 0 || saving}
              className="text-xs cursor-pointer gap-1.5"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Adicionar {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
