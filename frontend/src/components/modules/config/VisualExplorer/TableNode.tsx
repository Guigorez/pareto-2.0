import { memo } from 'react';
import { Handle, Position, NodeProps, Node } from '@xyflow/react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Database, Key, Link2, TableProperties } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Column = {
    name: string;
    type: string;
    nullable: boolean;
    isPrimaryKey?: boolean;
    isForeignKey?: boolean;
};

// Define the data shape
type TableNodeData = {
    label: string;
    columns: Column[];
    rowCount?: number;
    modules?: string[];
    onNodeClick?: (nodeId: string) => void;
} & Record<string, unknown>;

// Define the Node type
type TableNodeType = Node<TableNodeData, 'table'>;

const getModuleColor = (module: string) => {
    switch (module.toLowerCase()) {
        case 'vendas': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800';
        case 'estoque': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
        case 'compras': return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800';
        case 'sync': return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-800';
        case 'crm': return 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 border-rose-200 dark:border-rose-800';
        default: return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-800';
    }
}

const formatNumber = (num?: number) => {
    if (num === undefined) return '-';
    return new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(num);
}

const TableNode = ({ id, data }: NodeProps<TableNodeType>) => {
    return (
        <Card
            className="min-w-[280px] shadow-lg border-2 border-slate-200 dark:border-slate-800 bg-card group/card hover:border-primary/50 transition-colors cursor-pointer"
            onClick={() => data.onNodeClick?.(id)}
        >
            <CardHeader className="p-3 bg-muted/30 border-b space-y-2">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                        <Database className="w-4 h-4 text-primary" />
                        <span className="truncate max-w-[180px]" title={data.label}>{data.label}</span>
                    </CardTitle>
                    <div className="flex items-center text-[10px] text-muted-foreground bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full border">
                        <TableProperties className="w-3 h-3 mr-1" />
                        {formatNumber(data.rowCount)}
                    </div>
                </div>

                {data.modules && data.modules.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {data.modules.map((mod: string) => (
                            <Badge key={mod} variant="outline" className={`text-[9px] px-1 py-0 h-4 border ${getModuleColor(mod)}`}>
                                {mod}
                            </Badge>
                        ))}
                    </div>
                )}
            </CardHeader>

            <CardContent className="p-0">
                <ScrollArea className="h-[250px] w-full">
                    <div className="flex flex-col">
                        {data.columns.map((col: Column) => (
                            <div
                                key={col.name}
                                className="relative flex items-center justify-between px-3 py-1.5 text-xs hover:bg-muted/50 transition-colors group border-b border-border/40 last:border-0"
                            >
                                {/* Left Handle (Incoming) */}
                                <Handle
                                    type="target"
                                    position={Position.Left}
                                    id={`${col.name}-target`}
                                    className="w-2 h-2 !bg-slate-400 !border-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                    style={{ left: -5 }}
                                />

                                <div className="flex items-center gap-2 overflow-hidden">
                                    {col.isPrimaryKey && <Key className="w-3 h-3 text-amber-500 shrink-0" />}
                                    {col.isForeignKey && <Link2 className="w-3 h-3 text-blue-500 shrink-0" />}
                                    <span className={`font-medium text-foreground truncate ${col.isPrimaryKey ? 'text-amber-700 dark:text-amber-400' : ''}`}>
                                        {col.name}
                                    </span>
                                </div>
                                <span className="text-muted-foreground font-mono text-[9px] ml-2 shrink-0">{col.type}</span>

                                {/* Right Handle (Outgoing) */}
                                <Handle
                                    type="source"
                                    position={Position.Right}
                                    id={`${col.name}-source`}
                                    className="w-2 h-2 !bg-primary !border-primary opacity-0 group-hover:opacity-100 transition-opacity"
                                    style={{ right: -5 }}
                                />
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
};

export default memo(TableNode);
