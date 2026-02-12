# Vivificação dos KPIs de Estoque

Este plano detalha as mudanças necessárias para que os KPIs e análises do módulo de Estoque reflitam dados reais de giro e classificação estratégica, resolvendo o problema de "KPIs mortos".

## Mudanças Propostas

### 1. Backend: Enriquecimento de Dados de Giro
Summary: Modificar o endpoint de estoque para incluir o volume de vendas dos últimos 30 dias para cada item.

#### [MODIFY] [inventory/router.py](file:///c:/Users/clara/OneDrive/Documentos/Pareto ERP/backend/app/modules/inventory/router.py)
- Importar `AnalyticsService` do módulo de sales.
- No endpoint `get_inventory`, calcular o volume de vendas (`sales_period`) dos últimos 30 dias buscando no cache local de vendas.
- Mapear esse valor para o campo `sales_period` do schema.

### 2. Frontend: Lógica de Análise Estratégica
Summary: Refatorar o componente de Estoque para usar os novos dados e calcular classificações dinamicamente.

#### [MODIFY] [InventoryPage.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto ERP/frontend/src/app/sales/inventory/page.tsx)
- **Classificação ABC Real**: Implementar o cálculo da curva ABC baseado no valor total em estoque (ou receita).
- **Giro e Cobertura**: Substituir `Math.random()` pelo cálculo real: `p.sales_period / 30`.
- **Matriz de Oportunidade**: Atualizar o gráfico de dispersão para usar os dados reais de cobertura (Eixo X) e margem/valor (Eixo Y).
- **Gráfico ABC**: Refletir a distribuição real dos valores.

## Plano de Verificação

### Verificação Automatizada
- Testar o endpoint `/inventory/` e verificar se o campo `sales_period` contém valores diferentes de zero (para produtos que tiveram vendas no período).

### Verificação Manual
- Validar se a coluna "Cobertura" na tabela de produtos faz sentido (ex: se um produto tem 100 unidades e vendeu 30 no mês, a cobertura deve ser ~100 dias).
- Confirmar se os emblemas A, B, C estão distribuídos corretamente (A sendo os de maior valor acumulado).
