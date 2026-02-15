"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ReactFlow,
    MiniMap,
    Controls,
    Background,
    useNodesState,
    useEdgesState,
    addEdge,
    Connection,
    Edge,
    Node,
    BackgroundVariant,
    MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import TableNode from './TableNode';
import { ModuleFilter } from './ModuleFilter';
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshCw, Download, AlertTriangle } from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import axios from 'axios';
import routeMapData from './route-map.json';

const nodeTypes = {
    table: TableNode,
};

type SchemaResponse = {
    tables: any[];
    relationships: any[];
    connection?: {
        server: string;
        database: string;
        user: string;
    };
};

const ExplorerCanvas = () => {
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [schema, setSchema] = useState<SchemaResponse | null>(null);
    const [selectedModules, setSelectedModules] = useState<string[]>([]);
    const [availableModules, setAvailableModules] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Route-First Approach
    const [selectedRoute, setSelectedRoute] = useState<string>('Vendas / Pedidos');

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges],
    );

    const fetchSchema = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const response = await axios.get(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/config/erp-meta`,
                { timeout: 10000 } // 10s timeout
            );
            const data = response.data;

            if (!data.tables) {
                throw new Error("Formato de schema inválido.");
            }

            setSchema(data);

            // Extract available modules
            const modules = new Set<string>();
            data.tables.forEach((t: any) => {
                if (t.modules && t.modules.length > 0) {
                    t.modules.forEach((m: string) => modules.add(m));
                } else {
                    modules.add('Outros');
                }
            });
            const moduleList = Array.from(modules).sort();
            setAvailableModules(moduleList);
            setSelectedModules(moduleList); // Select all by default

            const connText = data.connection?.server ? `Conectado: ${data.connection.server}` : 'Schema Carregado';
            toast.success(`${connText} (${data.tables.length} tabelas disponíveis)`);

        } catch (error: any) {
            console.error("Failed to fetch schema", error);
            const msg = error.response?.data?.detail || error.message || "Erro ao carregar schema.";
            setError(msg);
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSchema();
    }, [fetchSchema]);

    // Re-calculate layout when schema, route, or filters change
    useEffect(() => {
        if (!schema) return;

        let filteredTables = schema.tables;

        // 1. Filter by Route (Context)
        if (selectedRoute !== 'all') {
            const routeConfig = (routeMapData.routes as any)[selectedRoute];
            if (routeConfig && routeConfig.tables) {
                const targetTables = new Set<string>(routeConfig.tables);
                filteredTables = filteredTables.filter((t: any) => targetTables.has(t.name));
            }
        }

        // 2. Filter by Module (Secondary filter, mostly for "Show All" mode)
        filteredTables = filteredTables.filter((t: any) => {
            const tableModules = t.modules && t.modules.length > 0 ? t.modules : ['Outros'];
            return tableModules.some((m: string) => selectedModules.includes(m));
        });

        // Smart Grid Layout
        // Group by primary module
        const groups: Record<string, any[]> = {};

        filteredTables.forEach((t: any) => {
            const primaryModule = (t.modules && t.modules.length > 0) ? t.modules[0] : 'Outros';
            if (!groups[primaryModule]) groups[primaryModule] = [];
            groups[primaryModule].push(t);
        });

        const layoutNodes: Node[] = [];
        let currentY = 0;
        const NODE_WIDTH = 350;
        const COLUMNS = 3;

        Object.keys(groups).sort().forEach((moduleName) => {
            const groupTables = groups[moduleName];

            groupTables.forEach((table, index) => {
                const row = Math.floor(index / COLUMNS);
                const col = index % COLUMNS;

                layoutNodes.push({
                    id: table.name,
                    type: 'table',
                    position: {
                        x: col * (NODE_WIDTH + 50),
                        y: currentY + (row * 600) // Much more vertical space for columns
                    },
                    data: {
                        label: table.name,
                        columns: table.columns,
                        rowCount: table.rowCount,
                        modules: table.modules,
                        onNodeClick: (id: string) => console.log('Clicked', id) // Placeholder for detail panel
                    },
                });
            });

            // Move Y down for next group
            const rowsInGroup = Math.ceil(groupTables.length / COLUMNS);
            currentY += (rowsInGroup * 600) + 100;
        });

        setNodes(layoutNodes);

        // Generate Edges
        const newEdges: Edge[] = [];
        const visibleTableNames = new Set(filteredTables.map((t: any) => t.name));

        schema.relationships.forEach((rel: any, index: number) => {
            // Only add edge if both nodes are visible
            if (visibleTableNames.has(rel.fromTable) && visibleTableNames.has(rel.toTable)) {

                // Determine handle IDs based on column names (as defined in TableNode)
                const sourceHandle = `${rel.fromColumn}-source`;
                const targetHandle = `${rel.toColumn}-target`;

                newEdges.push({
                    id: `e-${rel.fromTable}-${rel.fromColumn}-${rel.toTable}-${rel.toColumn}`,
                    source: rel.fromTable,
                    target: rel.toTable,
                    sourceHandle: sourceHandle,
                    targetHandle: targetHandle,
                    animated: true,
                    style: { stroke: '#94a3b8', strokeWidth: 2 },
                    type: 'smoothstep',
                    markerEnd: {
                        type: MarkerType.ArrowClosed,
                        width: 20,
                        height: 20,
                        color: '#94a3b8',
                    },
                    label: '' // Removed label to reduce noise
                });
            }
        });

        setEdges(newEdges);

    }, [schema, selectedRoute, selectedModules, setNodes, setEdges]);

    const toggleModule = (mod: string) => {
        setSelectedModules(prev =>
            prev.includes(mod)
                ? prev.filter(m => m !== mod)
                : [...prev, mod]
        );
    };

    if (isLoading) {
        return (
            <div className="w-full h-full flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin"></div>
                    <p className="text-sm text-muted-foreground animate-pulse">Carregando metadados do ERP...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="w-full h-full flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                <div className="flex flex-col items-center gap-4 max-w-md text-center p-6 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-destructive/20">
                    <div className="p-3 bg-red-100 dark:bg-red-900/20 rounded-full">
                        <RefreshCw className="w-6 h-6 text-red-600 dark:text-red-400" />
                    </div>
                    <h3 className="text-lg font-semibold">Erro na Conexão</h3>
                    <p className="text-sm text-muted-foreground">{error}</p>
                    <p className="text-xs text-muted-foreground/70">Verifique se o backend está rodando e se as credenciais do banco estão corretas.</p>
                    <Button onClick={fetchSchema} variant="outline">Tentar Novamente</Button>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full h-full relative group bg-slate-50/50 dark:bg-slate-950/50">
            {/* Toolbar */}
            <div className="absolute top-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-4 pointer-events-none">
                <div className="pointer-events-auto flex items-center gap-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-1.5 rounded-lg border shadow-sm">

                    {/* Route Selector */}
                    <Select value={selectedRoute} onValueChange={setSelectedRoute}>
                        <SelectTrigger className="w-[200px] h-8 text-xs font-medium">
                            <SelectValue placeholder="Selecione o Contexto" />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.entries(routeMapData.routes).map(([name, config]) => (
                                <SelectItem key={name} value={name} className="text-xs">
                                    {name}
                                </SelectItem>
                            ))}
                            <SelectItem value="all" className="text-xs font-bold text-amber-600">
                                ⚠️ Mostrar TUDO (Lento)
                            </SelectItem>
                        </SelectContent>
                    </Select>

                    <div className="h-4 w-px bg-border mx-2" />

                    <ModuleFilter
                        availableModules={availableModules}
                        selectedModules={selectedModules}
                        onToggleModule={toggleModule}
                    />
                </div>

                <div className="pointer-events-auto flex items-center gap-2">
                    {schema?.connection?.server && (
                        <div className="hidden md:flex items-center gap-2 text-[10px] text-muted-foreground bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm px-2.5 py-1.5 rounded-full border shadow-sm">
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                            <span className="font-semibold text-foreground">{schema.connection.server}</span>
                            <span className="text-slate-400">/</span>
                            <span>{schema.connection.database}</span>
                        </div>
                    )}
                    <Button variant="outline" size="sm" className="gap-2 bg-white dark:bg-slate-900 shadow-sm" onClick={fetchSchema}>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Refresh</span>
                    </Button>
                    <Button variant="outline" size="sm" className="gap-2 bg-white dark:bg-slate-900 shadow-sm">
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Export PNG</span>
                    </Button>
                </div>
            </div>

            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                nodeTypes={nodeTypes}
                fitView
                className="bg-slate-50 dark:bg-slate-950"
                minZoom={0.1}
            >
                <Controls className="bg-white dark:bg-slate-900 border-border shadow-sm" />
                <MiniMap
                    className="bg-white dark:bg-slate-900 border-border shadow-sm"
                    nodeColor={(node) => {
                        // Color minimap nodes by module?
                        // Simple logic for now
                        return '#e2e8f0';
                    }}
                />
                <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#cbd5e1" />
            </ReactFlow>
        </div>
    );
};

export default ExplorerCanvas;
