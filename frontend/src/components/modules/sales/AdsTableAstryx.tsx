'use client';

import { useState, useMemo } from 'react';
import { Table, proportional, pixel, useTableGroupedRows } from '@astryxdesign/core/Table';
import type { TableColumn } from '@astryxdesign/core/Table';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { ButtonGroup } from '@astryxdesign/core/ButtonGroup';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { VStack, HStack } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { Card } from '@astryxdesign/core/Card';
import { ChevronRight, ChevronLeft, ChevronDown, Trash2 } from 'lucide-react';
import { DailyMetricsPopover } from '@/components/modules/sales/DailyMetricsPopover';
import { cn } from '@/lib/utils';
import { DAYS_SHORT, formatCurrency, formatDateLabel } from './ads-utils';
import type { AdSpendWeeklyGrid, AdSpendDailyGrid } from '@/hooks/use-ads';
import type { TablePlugin, BodyRowRenderProps } from '@astryxdesign/core/Table';

export interface AdsItem extends Record<string, unknown> {
  id: string;
  category: string;
  product: string;
  sku: string;
  decision: 'Escalar' | 'Aumentar' | 'Manter' | 'Reduzir' | 'Pausar' | string;
  budget: number;
  spent: number;
  usage: number;
  ads: number;
  total: number;
  acos_week: number;
  tacos_week: number;
  isDailyRow?: boolean;
  isDailyRowContainer?: boolean;
  isExpanded?: boolean;
  date?: string;
  originalRow?: any;
}

const decisionVariant: Record<string, 'green' | 'blue' | 'purple' | 'red' | 'neutral'> = {
  Escalar: 'green',
  Aumentar: 'blue',
  Manter: 'purple',
  Reduzir: 'neutral',
  Pausar: 'red',
};

const formatBRL = (val: number) =>
  `R$ ${Number(val || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatPct = (val: number) => `${Number(val || 0).toFixed(1).replace('.', ',')}%`;

export interface AdsTableAstryxProps {
  data: AdsItem[];
  currentMonday: Date;
  onNextWeek: () => void;
  onPreviousWeek: () => void;
  onExportExcel: () => void;
  onImportCsv: () => void;
  onNewPlan: () => void;
  onBatchDelete: () => void;
  onToggleExpand?: (id: string) => void;
  renderExpandedRow?: (item: AdsItem) => React.ReactNode;
}

// Marker to identify group-header rows
const IS_GROUP_HEADER = '__isGroupHeader';

export default function AdsTableAstryx({
  data,
  currentMonday,
  onNextWeek,
  onPreviousWeek,
  onExportExcel,
  onImportCsv,
  onNewPlan,
  onBatchDelete,
  onToggleExpand,
  renderExpandedRow,
}: AdsTableAstryxProps) {
  const [search, setSearch] = useState('');
  const [filterDecision, setFilterDecision] = useState('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);

  const weekEnd = useMemo(() => {
    const end = new Date(currentMonday);
    end.setDate(end.getDate() + 6);
    return end;
  }, [currentMonday]);

  const columns = useMemo<TableColumn<AdsItem>[]>(() => [
    {
      key: 'product',
      header: 'Produto',
      width: proportional(1),
      renderCell: item => {
        if (item[IS_GROUP_HEADER]) {
          const isCollapsed = collapsedGroups.has(item.category as string);
          return (
            <HStack gap={2} vAlign="center">
              {isCollapsed ? (
                <ChevronRight style={{ width: 14, height: 14, color: '#64748b' }} />
              ) : (
                <ChevronDown style={{ width: 14, height: 14, color: '#64748b' }} />
              )}
              <Text type="body" weight="bold">{item.category as string}</Text>
              <Badge label={String(item.__count ?? '')} variant="neutral" />
            </HStack>
          );
        }
        if (item.isDailyRow) {
          return (
            <div style={{ paddingLeft: '28px' }}>
              <Text type="body" color="secondary" weight="bold">{item.product as string}</Text>
            </div>
          );
        }
        return (
          <HStack gap={2} vAlign="center">
            <button 
              onClick={(e) => { e.stopPropagation(); onToggleExpand?.(item.id); }}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 0 }}
            >
              {item.isExpanded ? (
                <ChevronDown style={{ width: 14, height: 14, color: '#64748b' }} />
              ) : (
                <ChevronRight style={{ width: 14, height: 14, color: '#64748b' }} />
              )}
            </button>
            <VStack gap={0}>
              <Text type="body" weight="bold">
                {item.product as string}
              </Text>
              <Text type="supporting" color="secondary">
                {item.sku as string}
              </Text>
            </VStack>
          </HStack>
        );
      },
    },
    {
      key: 'decision',
      header: 'Decisão',
      width: pixel(110),
      renderCell: item => {
        if (item[IS_GROUP_HEADER] || item.isDailyRow) return null;
        return (
          <Badge
            label={(item.decision as string) || 'Manter'}
            variant={decisionVariant[item.decision as string] ?? 'neutral'}
          />
        );
      },
    },
    {
      key: 'budget',
      header: 'Orçamento',
      width: pixel(130),
      renderCell: item => (
        <Text type="body" color="secondary">
          {formatBRL(item.budget as number)}
        </Text>
      ),
    },
    {
      key: 'spent',
      header: 'Gasto',
      width: pixel(130),
      renderCell: item => (
        <Text type="body" weight="bold">
          {formatBRL(item.spent as number)}
        </Text>
      ),
    },
    {
      key: 'usage',
      header: 'Uso',
      width: pixel(90),
      renderCell: item => (
        <Text type="body" weight="bold" style={{ color: '#f43f5e' }}>
          {formatPct(item.usage as number)}
        </Text>
      ),
    },
    {
      key: 'ads',
      header: 'Ads',
      width: pixel(80),
      renderCell: item => (
        <Text type="body" weight="bold">
          {item.ads as number}
        </Text>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      width: pixel(80),
      renderCell: item => {
        if (item.isDailyRow) {
          return <Text type="body" color="secondary">-</Text>;
        }
        return (
          <Text type="body" color="primary">
            {item.total as number}
          </Text>
        );
      },
    },
    {
      key: 'acos_week',
      header: 'ACOS semana',
      width: pixel(120),
      renderCell: item => {
        if (item.isDailyRow) {
          return <Text type="body" color="secondary">-</Text>;
        }
        return (
          <Text type="body" weight="bold" style={{ color: '#3b82f6' }}>
            {formatPct(item.acos_week as number)}
          </Text>
        );
      },
    },
    {
      key: 'tacos_week',
      header: 'TACOS semana',
      width: pixel(120),
      renderCell: item => {
        if (item.isDailyRow) {
          return <Text type="body" color="secondary">-</Text>;
        }
        return (
          <Text type="body" weight="bold" style={{ color: '#22c55e' }}>
            {formatPct(item.tacos_week as number)}
          </Text>
        );
      },
    },
  ], [collapsedGroups, onToggleExpand]);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      const matchSearch =
        !search ||
        item.product.toLowerCase().includes(search.toLowerCase()) ||
        item.sku.toLowerCase().includes(search.toLowerCase());
      const matchDecision =
        filterDecision === 'all' || item.decision === filterDecision;
      return matchSearch && matchDecision;
    });
  }, [data, search, filterDecision]);

  // Pre-compute totals per group and inject group-header rows
  const dataWithGroupHeaders = useMemo(() => {
    const groups = new Map<string, AdsItem[]>();
    for (const item of filteredData) {
      const bucket = groups.get(item.category);
      if (bucket) bucket.push(item);
      else groups.set(item.category, [item]);
    }

    const rows: AdsItem[] = [];
    for (const [groupKey, items] of groups) {
      const budget = items.reduce((acc, i) => acc + i.budget, 0);
      const spent = items.reduce((acc, i) => acc + i.spent, 0);
      const ads = items.reduce((acc, i) => acc + i.ads, 0);
      const total = items.reduce((acc, i) => acc + i.total, 0);
      const usage = budget > 0 ? (spent / budget) * 100 : 0;
      const acos = items.reduce((acc, i) => acc + i.acos_week, 0) / (items.length || 1);
      const tacos = items.reduce((acc, i) => acc + i.tacos_week, 0) / (items.length || 1);

      // Group header row — same shape as AdsItem so renderCell sees it
      const headerRow: AdsItem = {
        id: `__group_${groupKey}`,
        [IS_GROUP_HEADER]: true,
        __count: items.length,
        category: groupKey,
        product: groupKey,
        sku: '',
        decision: '',
        budget,
        spent,
        usage,
        ads,
        total,
        acos_week: acos,
        tacos_week: tacos,
      };

      rows.push(headerRow);
      if (!collapsedGroups.has(groupKey)) {
        rows.push(...items);
      }
    }
    return rows;
  }, [filteredData, collapsedGroups]);

  // Custom plugin: handle group headers and daily containers
  const rowPlugin = useMemo<TablePlugin<AdsItem>>(() => ({
    transformBodyRow(props: BodyRowRenderProps, item: AdsItem) {
      if (item.isDailyRowContainer && renderExpandedRow) {
        return {
          ...props,
          children: (
            <td colSpan={columns.length} style={{ padding: 0 }}>
              {renderExpandedRow(item)}
            </td>
          )
        };
      }
      if (!item[IS_GROUP_HEADER]) return props;
      const groupKey = item.category;
      const collapsed = collapsedGroups.has(groupKey);
      return {
        ...props,
        htmlProps: {
          ...(props.htmlProps as Record<string, unknown> ?? {}),
          onClick: () => setCollapsedGroups(prev => {
            const next = new Set(prev);
            next.has(groupKey) ? next.delete(groupKey) : next.add(groupKey);
            return next;
          }),
          'aria-expanded': !collapsed,
          style: { cursor: 'pointer', backgroundColor: 'var(--color-surface-raised, #f8fafc)' },
        },
      };
    },
  }), [collapsedGroups, renderExpandedRow]);

  return (
    <VStack gap={6} hAlign="stretch">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <HStack gap={4} vAlign="center">
          {/* Seletor de Período */}
          <HStack gap={1} vAlign="center">
            <Button
              label=""
              icon={<ChevronLeft style={{ width: 14, height: 14 }} />}
              variant="ghost"
              size="sm"
              onClick={onPreviousWeek}
            />
            <div style={{ padding: '6px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#fff' }}>
              <Text type="supporting" weight="bold">
                {`${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`}
              </Text>
            </div>
            <Button
              label=""
              icon={<ChevronRight style={{ width: 14, height: 14 }} />}
              variant="ghost"
              size="sm"
              onClick={onNextWeek}
            />
          </HStack>

          <TextInput
            label=""
            placeholder="Buscar produto ou SKU..."
            value={search}
            onChange={setSearch}
          />
          <Selector
            label=""
            value={filterDecision}
            onChange={setFilterDecision}
            options={[
              { value: 'all', label: 'Todas as Decisões' },
              { value: 'Escalar', label: 'Escalar' },
              { value: 'Aumentar', label: 'Aumentar' },
              { value: 'Manter', label: 'Manter' },
              { value: 'Reduzir', label: 'Reduzir' },
              { value: 'Pausar', label: 'Pausar' },
            ]}
          />
        </HStack>

        <HStack gap={2} vAlign="center">
          <ButtonGroup label="Ações de planilha">
            <Button onClick={onImportCsv} label="Importar CSV Shopee" variant="secondary" size="md" style={{ fontWeight: 'normal' }} />
            <Button onClick={onExportExcel} label="Exportar Excel" variant="secondary" size="md" style={{ fontWeight: 'normal' }} />
          </ButtonGroup>

          <div style={{ position: 'relative' }}>
            <ButtonGroup label="Ações de planejamento">
              <Button
                onClick={onNewPlan}
                label="Novo planejamento"
                size="md"
                style={{ backgroundColor: '#18181b', color: '#ffffff', borderColor: '#18181b', fontWeight: 'normal', borderRight: '1px solid rgba(255, 255, 255, 0.2)' }}
              />
              <Button
                label="Abrir menu de opções"
                isIconOnly
                icon={<ChevronDown style={{ width: 14, height: 14 }} />}
                size="md"
                style={{ backgroundColor: '#18181b', color: '#ffffff', borderColor: '#18181b' }}
                onClick={() => setIsPlanMenuOpen(prev => !prev)}
              />
            </ButtonGroup>

            {isPlanMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  right: 0,
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                  zIndex: 100,
                  minWidth: '130px',
                  padding: '4px 0',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanMenuOpen(false);
                    onBatchDelete();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px 12px',
                    fontSize: '13px',
                    fontWeight: 400,
                    color: '#ef4444',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#fef2f2')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <Trash2 style={{ width: 14, height: 14 }} />
                  Excluir
                </button>
              </div>
            )}
          </div>
        </HStack>
      </div>

      {/* Main Table */}
      <Card>
        <Table
          data={dataWithGroupHeaders}
          columns={columns}
          density="compact"
          verticalAlign="middle"
          dividers="rows"
          hasHover
          plugins={{ groupedRows: rowPlugin }}
        />
      </Card>
    </VStack>
  );
}
