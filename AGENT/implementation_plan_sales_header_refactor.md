# Refatoração da Home Page (Dados Reais)

O objetivo é transformar a página `Home` em um painel de controle operacional real, substituindo os widgets de exemplo por dados vivos dos módulos de Vendas, Estoque e Tarefas.

## User Review Required

> [!IMPORTANT]
> A página Home passará a realizar múltiplas requisições ao carregar (Vendas, Estoque, Tarefas). Isso pode impactar levemente o tempo de carregamento inicial.

## Proposed Changes

### Frontend Components

#### [NEW] [HomeWidgets.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/components/modules/home/HomeWidgets.tsx)
Criar conjunto de widgets específicos para a Home:
- `ExecutiveSummary`: Cards de KPI consolidados (Faturamento, Pedidos, Tarefas Pendentes, Alerta de Estoque).
- `TurnoverChart`: Gráfico simplificado de Receita Diária vs Meta.
- `MyAgenda`: Lista compacta de tarefas e eventos do dia.
- `TopProductsWidget`: Lista dos top 5 produtos (reutilizando lógica do ranking).

### Frontend Pages

#### [MODIFY] [page.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/app/home/page.tsx)
- Importar hooks `useSalesDashboard` e `useInventory`.
- Importar `tasksApi`.
- Implementar `useEffect` para carregar tarefas do usuário.
- Substituir layout estático pelos novos widgets conectados aos dados.

### Refatoração da Home Page (Dados Reais)
- ... (conteúdo anterior)

### [MODIFY] [SecondaryHeader.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/components/layout/SecondaryHeader.tsx)
- Ocultar botões na home (`/` e `/home`) para um visual mais limpo.

## Verification Plan

### Manual Verification
- Acessar `/home`.
- Verificar se o "Faturamento" corresponde ao valor no módulo de Vendas.
- Verificar se "Tarefas Pendentes" corresponde ao número de tarefas do usuário na aba Tarefas.
- Verificar se "Alerta de Estoque" (Ruptura) corresponde ao valor no módulo de Estoque.
- Clicar nos widgets para garantir que levam aos módulos respectivos.
