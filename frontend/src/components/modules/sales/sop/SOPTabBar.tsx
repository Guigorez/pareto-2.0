"use client";

import React, { useState } from "react";
import { Plus, MoreVertical, Edit2, Trash2, Search, Save, Loader2 } from "lucide-react";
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
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505] pr-4 shrink-0 transition-colors">
        
        {/* Left Side: Tabs + New Tab + Add Product */}
        <div className="flex items-center px-2 h-10 overflow-x-auto no-scrollbar">
          {sheets.map((sheet) => {
            const isActive = sheet.id === activeSheetId;
            return (
              <div
                key={sheet.id}
                className={cn(
                  "h-full px-4 flex items-center cursor-pointer border-b-2 transition-colors shrink-0 group relative",
                  isActive 
                    ? "border-slate-900 text-slate-900 dark:border-[#ededed] dark:text-[#ededed]" 
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:text-white/50 dark:hover:text-white"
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
                    className="h-7 w-24 bg-white dark:bg-[#000] border border-slate-300 dark:border-white/10 rounded px-2 text-sm font-medium outline-none focus:border-slate-900 dark:focus:border-white/30 dark:text-white transition-colors"
                  />
                ) : (
                  <span className="text-sm font-medium">{sheet.name}</span>
                )}

                <div className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <button className="p-0.5 rounded hover:bg-slate-200 text-slate-400">
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-32 bg-white border-slate-200 shadow-xl">
                      <DropdownMenuItem 
                        onClick={(e) => { e.stopPropagation(); handleStartEdit(sheet); }}
                        className="text-[11px] font-bold uppercase tracking-widest text-slate-600 focus:bg-slate-50 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3 mr-2" /> Renomear
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onClick={(e) => { e.stopPropagation(); onDelete(sheet.id); }}
                        className="text-[11px] font-bold uppercase tracking-widest text-rose-600 focus:bg-rose-50 cursor-pointer focus:text-rose-700"
                      >
                        <Trash2 className="w-3 h-3 mr-2" /> Excluir Aba
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
          
          <button
            onClick={() => setIsCreateOpen(true)}
            className="ml-2 h-7 px-2 flex items-center justify-center text-[11px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900 hover:bg-slate-200 dark:text-white/70 dark:hover:text-white dark:hover:bg-white/5 transition-colors rounded-md whitespace-nowrap shrink-0"
            title="Criar nova família (aba)"
          >
            <Plus className="w-3 h-3 mr-1" /> Nova Aba
          </button>
        </div>

        {/* Right Side: Search & Save */}
        <div className="flex items-center gap-3 shrink-0 pl-4 border-l border-slate-200 dark:border-white/[0.08] transition-colors">
          <button
            onClick={onAddProduct}
            disabled={!activeSheetId}
            className="h-7 px-2 flex items-center justify-center text-[11px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900 hover:bg-slate-200 dark:text-white/70 dark:hover:text-white dark:hover:bg-white/5 transition-colors rounded-md whitespace-nowrap shrink-0 disabled:opacity-50 disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
          >
            <Plus className="w-3 h-3 mr-1" /> Produto
          </button>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              placeholder="Buscar SKU..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-white dark:bg-[#000] border border-slate-200 dark:border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm outline-none focus:border-slate-900 dark:focus:border-white/30 text-slate-900 dark:text-white shadow-sm w-48 transition-colors" 
            />
          </div>
        </div>
      </div>

      {/* Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-md bg-white border-slate-100">
          <DialogHeader>
            <DialogTitle className="text-slate-900 font-bold">Criar Nova Família</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              placeholder="Nome da Família (ex: Air Fryer)"
              value={newSheetName}
              onChange={(e) => setNewSheetName(e.target.value)}
              className="bg-slate-50 border-slate-200"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
            <Button size="sm" onClick={handleCreate} className="bg-slate-900 text-white hover:bg-black">Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
