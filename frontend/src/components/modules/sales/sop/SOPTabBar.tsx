"use client";

import React, { useState } from "react";
import { Plus, MoreVertical, Edit2, Trash2, Search, X, FolderPlus, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPSheet } from "./types";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SOPTabBarProps {
  sheets: SOPSheet[];
  activeSheetId: number | null;
  onSelect: (id: number) => void;
  onCreate: (name: string) => void;
  onUpdate: (id: number, name: string) => void;
  onDelete: (id: number) => void;
  onAddProduct: () => void;
  searchTerm: string;
  setSearchTerm: (s: string) => void;
}

export function SOPTabBar({ 
  sheets, activeSheetId, onSelect, onCreate, onUpdate, onDelete,
  onAddProduct, searchTerm, setSearchTerm
}: SOPTabBarProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newSheetName, setNewSheetName] = useState("");
  
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");

  const handleCreate = () => {
    if (!newSheetName.trim()) return;
    onCreate(newSheetName.trim());
    setNewSheetName("");
    setIsCreateOpen(false);
  };

  const handleStartEdit = (sheet: SOPSheet) => {
    setEditingId(sheet.id);
    setEditName(sheet.name);
  };

  const handleSaveEdit = () => {
    if (editingId && editName.trim()) {
      onUpdate(editingId, editName.trim());
    }
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSaveEdit();
    if (e.key === "Escape") setEditingId(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between border-b border-border bg-card px-4 py-3 gap-3 shrink-0">
        
        {/* Left Side: Family Tabs (Standard Pareto Segmented Tabs) */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5 text-xs gap-0.5">
            {sheets.map((sheet) => {
              const isActive = sheet.id === activeSheetId;
              return (
                <div
                  key={sheet.id}
                  className={cn(
                    "group relative flex items-center px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer select-none",
                    isActive
                      ? "bg-white dark:bg-zinc-800 text-foreground font-semibold shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-transparent"
                  )}
                  onClick={() => onSelect(sheet.id)}
                  onDoubleClick={() => handleStartEdit(sheet)}
                >
                  {editingId === sheet.id ? (
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                      onClick={(e) => e.stopPropagation()}
                      className="h-5 w-24 bg-background border border-primary rounded px-1.5 text-xs font-semibold outline-none text-foreground"
                    />
                  ) : (
                    <span>{sheet.name}</span>
                  )}

                  <div className="ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <button className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer">
                          <MoreVertical className="w-3 h-3" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-36 bg-popover border-border shadow-lg">
                        <DropdownMenuItem 
                          onClick={(e) => { e.stopPropagation(); handleStartEdit(sheet); }}
                          className="text-xs font-medium text-foreground focus:bg-muted cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 mr-2 text-muted-foreground" /> Renomear
                        </DropdownMenuItem>
                        <DropdownMenuItem 
                          onClick={(e) => { e.stopPropagation(); onDelete(sheet.id); }}
                          className="text-xs font-medium text-destructive focus:bg-destructive/10 cursor-pointer focus:text-destructive"
                        >
                          <Trash2 className="w-3 h-3 mr-2" /> Excluir Família
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
          
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-dashed border-border transition-colors cursor-pointer"
            title="Criar nova família (aba)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Família</span>
          </button>
        </div>

        {/* Right Side: Search & Add Product */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-60 sm:w-72 relative">
            <input 
              placeholder="Filtrar por SKU ou nome..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-3 pr-8 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all" 
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Button
            size="sm"
            onClick={onAddProduct}
            disabled={!activeSheetId}
            className="h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar Produto
          </Button>
        </div>
      </div>

      {/* Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground font-bold flex items-center gap-2 text-base">
              <FolderPlus className="w-4 h-4 text-primary" />
              Criar Nova Família de Produtos
            </DialogTitle>
          </DialogHeader>
          <div className="py-3">
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Nome da Família / Linha</label>
            <Input
              placeholder="Ex: Air Fryers, Liquidificadores, Panelas..."
              value={newSheetName}
              onChange={(e) => setNewSheetName(e.target.value)}
              className="bg-background border-border text-sm h-9"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsCreateOpen(false)} className="text-xs cursor-pointer">
              Cancelar
            </Button>
            <Button size="sm" onClick={handleCreate} className="text-xs bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer">
              Criar Família
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
