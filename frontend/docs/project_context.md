# Contexto Técnico - Pareto ERP (Frontend)

Este documento resume a arquitetura e o estado atual do frontend para facilitar a colaboração.

## 🚀 Stack Tecnológica
- **Framework**: Next.js 15+ (App Router)
- **Linguagem**: TypeScript
- **Estilização**: Tailwind CSS + shadcn/ui
- **Ícones**: Lucide React
- **Gráficos**: Recharts
- **Gestão de Datas**: date-fns
- **Estado**: React Hooks (useState/useMemo/useEffect) e LocalStorage para persistência temporária.

## 🛠️ Arquitetura e Padrões
- **Componentes**: Localizados em `src/components/ui` (base) e `src/components/modules` (específicos).
- **Roteamento**: Baseado em rotas dinâmicas (ex: `src/app/sales/goals/[period]`).
- **Hooks Customizados**: `useInventory` para buscar dados do catálogo/estoque.
- **Utilitários**: `src/lib/date-utils.ts` centraliza a lógica de períodos de 7 dias.

## 🎯 Módulo Atual: Gestão de Metas (Sales Goals)
O fluxo atual de definição de metas é:
1.  **Lista de Meses**: Seleção da competência (`/sales/goals`).
2.  **Meta Mensal**: Definição de volume total por SKU (`/sales/goals/[period]`).
3.  **Meta Semanal**: Ajuste de preços e simulação de margem por período (`/sales/goals/[period]/weekly`).
4.  **Resumo**: Visão consolidada do faturamento projetado (`/sales/goals/[period]/overview`).

### 📅 Regra de Negócio dos Períodos
- Os períodos têm duração fixa de **7 dias**.
- Um período "pertence" ao mês em que ele **inicia**.
- **Referência (Anchor)**: Período 294 iniciado em **07/01/2026**.
- A lógica de cálculo reside em `src/lib/date-utils.ts`.

## 🎨 Princípios de Design (Visual SaaS)
- **Minimalismo**: Interfaces limpas, foco em dados.
- **Premium**: Uso de headers escuros em tabelas, cards com sombras suaves e micro-interações.
- **KPIs**: Cards centralizados com destaques em gradiente para métricas principais.
- **Responsividade**: Layouts adaptativos para desktop e tablets.

## 📂 Arquivos Chave para Visual
- `src/app/globals.css`: Variáveis de cores e temas.
- `src/components/ui/card.tsx`, `table.tsx`, `button.tsx`: Componentes base.
- `src/app/sales/goals/[period]/weekly/page.tsx`: Interface de simulação de preços.
- `src/app/sales/goals/[period]/overview/page.tsx`: Dashboard de resumo.
