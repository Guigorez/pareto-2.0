# Análise Técnica: Módulo de Estoque (Inventory)

Este documento descreve a estrutura, o funcionamento e as dependências do módulo de Estoque, localizado em `src/app/sales/inventory/`.

## 🧭 Visão Geral

O módulo de estoque é focado em **Supply Chain Intelligence**, integrando visão de catálogo com análises de giro, cobertura e lucratividade. Atualmente, o módulo utiliza uma base de dados real do ERP, mas muitas métricas de decisão ainda são simuladas ou baseadas em constantes.

### Fluxo de Dados
- **Frontend Page:** `src/app/sales/inventory/page.tsx`
- **Hook de Dados:** `src/hooks/use-inventory.ts`
- **Backend Module:** `app/modules/inventory/`
- **Fonte de Dados:** Tabela `dbo.ESTOQUE_MATERIAIS` e `dbo.MATERIAIS` no SQL Server.

---

## 🛠️ Componentes Principais

### 1. Dashboard de KPIs (Top Bar)
- Exibe o valor total do inventário, SKUs ativos e itens em ruptura.
- **GMROI (Gross Margin Return on Investment):** Calculado como `Potencial de Margem / Valor Total de Estoque`. Atualmente é uma métrica global baseada no estoque parado.

### 2. Matriz de Oportunidade (Gráfico de Dispersão)
- **Eixo X:** Dias de Cobertura (Dias que o estoque dura).
- **Eixo Y:** Margem de Contribuição (%).
- **Eixo Z (Tamanho):** Capital Imobilizado (Custo).

### 3. Simulador de Estratégia (`ProductStrategySheet`)
Uma "Intelligence Sheet" que abre ao clicar em um produto:
- **Modelo EOQ (Economic Order Quantity):** Calcula o lote econômico de compra com base na demanda anual e custos de pedido/armazenagem.
- **Simulador de Elasticidade:** Estima como a mudança no preço impacta a receita diária.

---

## 📋 Itens Estáticos e Hardcoded (Pontos de Atenção)

Para que o módulo se torne 100% real, os seguintes pontos precisam de integração com histórico de vendas:

### Lógica de Giro e Cobertura (`page.tsx`)
- **Venda Diária (`dailySales`):** Atualmente é um `Math.random() * 2`. Precisa ser trocado pela média de saída real dos últimos 90 dias.
- **Lead Time:** Fixo em `30` dias. Idealmente viria do cadastro do fornecedor.
- **Preço de Venda:** Calculado como `Custo * 2`. Precisa ler o `VLR_VENDA` real do banco.
- **Curva ABC:** Calculada de forma estática baseada na posição do item no array (Primeiros 50 = A). Deve ser baseada no Princípio de Pareto (80/20) sobre o faturamento.

### Simulador de Estratégia (`ProductStrategySheet.tsx`)
- **Elasticidade de Preço:** Fixa em `-1.5` (Demanda Elástica).
- **Histórico de Vendas:** O gráfico de histórico é gerado via "Random Walk".
- **Preço de Mercado:** Simulado como `Preço Atual * (+/- 10%)`.

---

## 🔗 Próximos Passos Sugeridos
1.  **Integração com Vendas:** Criar um endpoint no backend que retorne o `giro_diario_medio` por produto.
2.  **Sincronização de Preços:** Puxar o preço de venda real do ERP para calcular margens verdadeiras.
3.  **Refatoração da Curva ABC:** Implementar o cálculo dinâmico de Pareto no backend ou via SQL.

---
*Documento gerado em 11/02/2026 para planejamento de desenvolvimento.*
