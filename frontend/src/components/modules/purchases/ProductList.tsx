import React, { useState } from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PurchaseItem } from "@/api/purchase";
import { Trash2, Edit, Calculator } from "lucide-react";
import { ProductDetailModal } from "./ProductDetailModal";

interface ProductListProps {
    items: PurchaseItem[];
    exchangeRate: number;
    onEdit?: (item: PurchaseItem) => void;
    onDelete?: (itemId: number) => void;
}

export function ProductList({ items, exchangeRate, onEdit, onDelete }: ProductListProps) {
    const [selectedItem, setSelectedItem] = useState<PurchaseItem | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);

    if (!items || items.length === 0) {
        return (
            <div className="text-center p-8 border rounded-lg bg-muted/10">
                <p className="text-muted-foreground">Nenhum produto cadastrado neste contêiner.</p>
            </div>
        );
    }

    const openDetail = (item: PurchaseItem) => {
        setSelectedItem(item);
        setIsDetailOpen(true);
    }

    return (
        <div className="border rounded-md">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead>NCM</TableHead>
                        <TableHead className="text-right">Qtd.</TableHead>
                        <TableHead className="text-right">Unit. (USD)</TableHead>
                        <TableHead className="text-right">Total (USD)</TableHead>
                        <TableHead className="text-right">Total (BRL)</TableHead>
                        <TableHead className="w-[100px] text-right">Ações</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {items.map((item) => (
                        <TableRow key={item.id}>
                            <TableCell className="font-medium">
                                <button
                                    onClick={() => openDetail(item)}
                                    className="hover:text-primary hover:underline text-left transition-colors flex items-center gap-2 group"
                                >
                                    {item.product_name}
                                    <Calculator className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </button>
                            </TableCell>
                            <TableCell>{item.ncm_code}</TableCell>
                            <TableCell className="text-right">{item.quantity}</TableCell>
                            <TableCell className="text-right">
                                {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(item.unit_fob)}
                            </TableCell>
                            <TableCell className="text-right">
                                {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(item.total_fob)}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.total_fob * (exchangeRate || 1))}
                            </TableCell>
                            <TableCell className="text-right">
                                <div className="flex justify-end gap-2">
                                    <Button variant="ghost" size="icon" onClick={() => onEdit?.(item)} title="Editar manual">
                                        <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onDelete?.(item.id)} title="Excluir">
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>

            <ProductDetailModal
                item={selectedItem}
                exchangeRate={exchangeRate}
                open={isDetailOpen}
                onOpenChange={setIsDetailOpen}
            />
        </div>
    );
}
