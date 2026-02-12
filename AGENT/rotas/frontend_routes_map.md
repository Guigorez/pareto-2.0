# Mapa de Rotas Frontend (Pareto 2.0)

Este documento descreve as rotas disponíveis na aplicação frontend (`localhost:3000`).

## 🏠 Home & Core
- `/` ou `/home`: Dashboard operacional com widgets integrados (Resumo Executivo, Gráfico de Receita, Agenda, Top Produtos).
- `/tasks`: Gestão de tarefas com múltiplas visões (Checklist, Kanban, Timeline e Agenda/Timeline horária).
- `/settings`: Configurações de perfil, preferências de sistema e temas.

## 📊 Vendas (Sales)
- `/sales`: Módulo principal de vendas.
    - **Tab Operacional**: Dashboard de KPIs do dia/mês.
    - **Tab Estratégico**: Visão tática de performance.
- `/sales/analytics`: Análises avançadas de dados históricos, GMROI e tendências.
- `/sales/goals`: Listagem geral de metas de vendas.
- `/sales/goals/[period]`: Detalhe de metas para períodos específicos (ex: mensal, semanal).
- `/sales/competition`: Monitoramento de concorrência e posicionamento de mercado.
- `/sales/refunds`: Controle de devoluções e estornos.

## 📦 Estoque (Inventory)
- `/sales/inventory`: Gestão de catálogo e analytics de estoque.
    - **Tab Catálogo**: Lista de produtos, preços e status.
    - **Tab Analytics**: Saúde do estoque, envelhecimento e sugestões de compra.

## 🛠️ Compras & Config
- `/purchases`: Módulo de gestão de compras (em desenvolvimento).
- `/config/explorer`: **SQL Data Explorer** - Ferramenta visual para consulta e exploração de dados do banco.

---
*Atualizado em: 12/02/2026*
