"use client";

import React, { useCallback, useEffect } from 'react';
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
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import TableNode from './TableNode';
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import axios from 'axios';

const nodeTypes = {
    table: TableNode,
};

const ExplorerCanvas = () => {
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges],
    );

    const fetchSchema = useCallback(async () => {
        try {
            const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/config/erp-meta`);
            const schemaData = response.data;

            if (!Array.isArray(schemaData)) {
                throw new Error("Invalid schema format");
            }

            // Transform schema to nodes
            // Simple grid layout for now
            const layoutNodes: Node[] = schemaData.map((table, index) => {
                const colCount = 4; // 4 tables per row
                const row = Math.floor(index / colCount);
                const col = index % colCount;

                return {
                    id: table.name,
                    type: 'table',
                    position: { x: col * 350, y: row * 500 },
                    data: {
                        label: table.name,
                        columns: table.columns
                    },
                };
            });

            setNodes(layoutNodes);
            toast.success(`Loaded ${layoutNodes.length} tables from ERP`);

        } catch (error) {
            console.error("Failed to fetch schema", error);
            toast.error("Failed to load ERP schema. Is the backend running?");
        }
    }, [setNodes]);

    useEffect(() => {
        fetchSchema();
    }, [fetchSchema]);

    return (
        <div className="w-full h-full relative group">
            <div className="absolute top-4 right-4 z-10">
                <Button onClick={fetchSchema} variant="outline" size="sm" className="gap-2">
                    <RefreshCw className="w-4 h-4" />
                    Refresh Schema
                </Button>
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
            >
                <Controls />
                <MiniMap />
                <Background variant={BackgroundVariant.Dots} gap={12} size={1} />
            </ReactFlow>
        </div>
    );
};

export default ExplorerCanvas;
