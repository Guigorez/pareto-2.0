# Análise Técnica: Módulo de Tarefas (Tasks)

Este documento detalha o funcionamento interno, a arquitetura e os pontos de atenção do módulo de Tarefas do Pareto ERP.

## 🧭 Visão Geral da Arquitetura

O módulo de tarefas é o mais complexo do sistema, permitindo a gestão de atividades em múltiplas visualizações (Kanban, Calendário, Timeline, Checklist e Agenda Diária).

### Fluxo de Dados
1.  **Backend (`app/modules/tasks/`):** Utiliza SQLModel para persistência. Campos complexos como `assignees`, `tags` e `subtasks` são armazenados como strings JSON no banco de dados para flexibilidade.
2.  **Frontend (`app/tasks/page.tsx`):** Centralizador de estado. Busca dados da API e distribui para as sub-views via Props. Gerencia o "Lock" de edição para evitar que dois usuários editem a mesma tarefa simultaneamente.

---

## 🛠️ Componentes e Funcionalidades

### 1. BoardView (Kanban)
- **Tecnologia:** Baseado em `@dnd-kit`.
- **Lógica de Drag & Drop:** Gerencia movimentação de tarefas entre colunas e a reordenação das próprias colunas.
- **Modo Compacto:** Utilizado na visão de Agenda para exibir uma versão reduzida do Kanban.

### 2. TeamSchedule (Agenda Diária)
- **Visualização:** Exibe tarefas e eventos em uma grade horária de 24h.
- **Algoritmo de Empacotamento:** Possui lógica interna para evitar sobreposição visual de cards que ocorrem no mesmo horário (cria "raias" extras dinamicamente).
- **Consolidação:** Mescla `Tasks` (Tarefas de longo prazo/status) com `CalendarEvents` (Reuniões/Compromissos).

### 3. Controle de Acesso (Permissions)
- **Escopos:** `general` (todos), `team` (apenas membros do time) e `personal` (apenas o dono).
- **Roles:**
  - `Admin`: Controle total.
  - `Supervisor`: Visualização total, mas **Read-Only** (bloqueado via props `readOnly`).
  - `User`: Edita apenas o que lhe é permitido pelo escopo e lock.

---

## 📋 Itens Estáticos e Hardcoded (Pontos de Atenção)

Durante a análise, identificamos os seguintes itens que estão "chumbados" no código:

### Frontend (`page.tsx`)
- `teamNameById`: Mapeamento manual de IDs de times para nomes amigáveis (Ex: `financeiro` -> `Financeiro`).
- `getUserHeaders`: O `X-Team-Id` padrão está fixo como `team_default` caso o usuário não tenha time.

### BoardView (`BoardView.tsx`)
- `getColumnStyles`: Cores e ícones de status (`todo`, `in_progress`, `review`, `done`) estão fixos em um `switch`.
- `getProgressByStatus`: Percentuais de progresso fixos (Ex: `review` é sempre 55%).
- `getTagStyle`: Lógica de cores baseada no resto da divisão do ID da tarefa por 3.

### Regras de Negócio (Checklist)
- `priority`: Sempre 'medium' por padrão ao criar via checklist.
- `project`: Sempre 'Inbox' por padrão ao criar via checklist.

## 🔗 Dependências Críticas
- `@dnd-kit/core` & `@dnd-kit/sortable`: Responsável por toda a interatividade do Kanban.
- `date-fns`: Utilizada extensivamente para cálculos de Raia de Tempo e formatação.
- `sqlmodel`: No backend, garantindo a tipagem entre API e Banco de Dados.

---
*Este guia deve ser consultado antes de qualquer refatoração no módulo de tarefas para garantir que a lógica de permissões e os algoritmos de visualização não sejam quebrados.*
