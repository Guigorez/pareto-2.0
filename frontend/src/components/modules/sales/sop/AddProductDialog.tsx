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
      <DialogContent className="max-w-3xl bg-card border-border transition-colors p-0 overflow-hidden flex flex-col h-[80vh] shadow-2xl">
        <div className="p-5 pb-3 shrink-0 border-b border-border bg-muted/20">
          <DialogHeader>
            <DialogTitle className="text-foreground font-bold text-base flex items-center gap-2">
              Adicionar Produtos à Família
            </DialogTitle>
          </DialogHeader>

          <div className="relative mt-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Buscar por nome ou SKU do produto..."
              className="pl-9 bg-background border-border text-xs h-9 text-foreground focus-visible:ring-1 focus-visible:ring-primary shadow-2xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-card">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-muted/40 backdrop-blur-xs border-b border-border shadow-2xs z-10 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-2.5 px-4 w-12 text-center">
                  <span className="sr-only">Selecionar</span>
                </th>
                <th className="py-2.5 px-3 w-32 font-medium">SKU</th>
                <th className="py-2.5 px-3 font-medium">Produto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loadingProducts ? (
                <tr>
                  <td colSpan={3} className="py-16 text-center text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    <span className="text-xs font-medium">Carregando catálogo de produtos...</span>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-16 text-center text-muted-foreground">
                    <p className="text-xs font-medium">Nenhum produto disponível encontrado.</p>
                  </td>
                </tr>
              ) : (
                filteredProducts.map(p => {
                  const isSelected = selectedIds.has(p.material_id);
                  return (
                    <tr 
                      key={p.material_id} 
                      className={cn(
                        "hover:bg-muted/40 cursor-pointer transition-colors select-none",
                        isSelected && "bg-primary/5 hover:bg-primary/10"
                      )}
                      onClick={() => toggleSelection(p.material_id)}
                    >
                      <td className="py-2 px-4 text-center">
                        <div className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-colors mx-auto",
                          isSelected ? "bg-primary border-primary text-primary-foreground" : "border-border bg-background"
                        )}>
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-xs font-mono text-muted-foreground">
                        {p.sku || '—'}
                      </td>
                      <td className="py-2 px-3 text-xs text-foreground font-medium">
                        {p.product_name}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-muted/20 border-t border-border flex items-center justify-between shrink-0">
          <div className="text-xs font-mono text-muted-foreground">
            <strong className="text-foreground font-semibold">{selectedIds.size}</strong> produto(s) selecionado(s)
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving} className="text-xs border-border cursor-pointer">
              Cancelar
            </Button>
            <Button 
              size="sm"
              onClick={handleAdd} 
              disabled={selectedIds.size === 0 || saving}
              className="text-xs bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs cursor-pointer gap-1.5"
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
