import React from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ImportOperation } from '@/api/purchase';
import { Eye, Edit, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface OperationsTableProps {
    operations: ImportOperation[];
    onDelete?: (id: number) => void;
    onEdit?: (op: ImportOperation) => void;
}

export function OperationsTable({ operations, onDelete, onEdit }: OperationsTableProps) {
    const router = useRouter();

    const getStatusVariant = (status: string) => {
        switch (status.toLowerCase()) {
            case 'pending': return 'warning' as const;
            case 'in_transit': return 'info' as const;
            case 'customs': return 'warning' as const;
            case 'completed': return 'success' as const;
            default: return 'secondary' as const;
        }
    };

    return (
        <div className="rounded-md border bg-card">
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50">
                        <TableHead className="w-[80px]">ID</TableHead>
                        <TableHead>Operação</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Containers</TableHead>
                        <TableHead className="text-right">Valor Total</TableHead>
                        <TableHead>Criado em</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {operations.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center">
                                Nenhuma operação encontrada.
                            </TableCell>
                        </TableRow>
                    ) : (
                        operations.map((op) => {
                            const totalValue = op.containers?.reduce((acc, c) => acc + (c.total_cif || 0), 0) || 0;

                            return (
                                <TableRow key={op.id} className="hover:bg-muted/30">
                                    <TableCell className="font-medium text-muted-foreground">#{op.id}</TableCell>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-foreground">{op.name}</span>
                                            <span className="text-xs text-muted-foreground line-clamp-1">{op.description || 'Sem descrição'}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant={getStatusVariant(op.status)} size="sm" dot>
                                            {op.status.replace('_', ' ').toUpperCase()}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 font-medium">
                                            {op.containers?.length || 0} units
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right font-bold text-green-700">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalValue)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground text-sm">
                                        {new Date(op.created_at).toLocaleDateString('pt-BR')}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-primary"
                                                title="Ver Detalhes"
                                                onClick={() => router.push(`/compras/operacoes/${op.id}`)}
                                            >
                                                <Eye className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground"
                                                title="Editar"
                                                onClick={() => onEdit?.(op)}
                                            >
                                                <Edit className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                                                title="Excluir"
                                                onClick={() => onDelete?.(op.id)}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )
                        })
                    )}
                </TableBody>
            </Table>
        </div>
    );
}
