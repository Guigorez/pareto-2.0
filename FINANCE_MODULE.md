# 🏦 Módulo Financeiro - Pareto 2.0

O módulo financeiro do Pareto ERP atua como o "cofre" da operação, gerenciando o fluxo de caixa, lançamentos de contas a pagar/receber e a geração do DRE (Demonstrativo de Resultado do Exercício).

## 🏗️ Arquitetura e Fluxo

O módulo segue o padrão de **Vertical Slicing** do projeto, com a lógica encapsulada em `backend/app/modules/finance/` e a interface em `frontend/src/app/finance/`.

### Fluxo de Desenvolvimento (Back-to-Front)
1. **Modelagem**: SQLModel com suporte a `company_id` para multi-tenancy.
2. **Serviços**: Lógica de negócio isolada (Ex: processamento de recorrências, cálculo de DRE).
3. **API**: FastAPI expondo endpoints RESTful.
4. **Interface**: Dashboard administrativo com KPIs em tempo real e gestão de lançamentos.

---

## ⚙️ Backend (Python/FastAPI)

### Modelagem de Dados (`models.py`)
- **`FinancialPosting`**: Core do módulo. 
  - Suporta tipos `payable` (saída) e `receivable` (entrada).
  - Campos de valores utilizam `Decimal` para precisão monetária.
  - Campos para Multa (`fines`) e Juros (`interest`).
  - Suporte a anexos (armazenados como JSON string).
  - Classificação para o DRE via `dre_subcategory`.
- **`FinancialCategory`**: Cadastro flexível de categorias com cor e nome, isolado por empresa.

### Serviços e Lógica (`services.py`, `dre_service.py`)
- **Gestão de Recorrências**: Criação automática de parcelas baseada em contagem e período (semanal/mensal).
- **Relatório DRE**: 
  - Cálculo dinâmico de Margem Bruta, EBITDA e Lucro Líquido.
  - Agregação de dados de `Sales`, `Refunds`, `AdSpend` e `FinancialPostings`.
  - Suporte a modos de impostos: Automático, Estimado ou Real.

### Segurança e Multi-tenancy
- Todos os registros são filtrados por `company_id` extraído do middleware de autenticação.
- **Uploads**: Arquivos salvos em diretórios estruturados por empresa (`uploads/finance/{company_id}/`).

---

## 🖥️ Frontend (Next.js/TS/Shadcn)

### Dashboard Principal (`page.tsx`)
- **KPIs**: Cartões de resumo com Total a Pagar/Receber (mês atual), Vencidos e Saldo Projetado.
- **Gráficos**: Evolução mensal de Receitas vs Despesas (últimos 6 meses) usando **Recharts**.
- **Distribuição**: Espaço reservado para análise de gastos por categoria.

### Gestão de Lançamentos
- **`PostingList.tsx`**:
  - Agrupamento inteligente por mês de vencimento.
  - Status visuais dinâmicos: **Vencido** (Rose), **Pago** (Emerald), **Pagar Hoje** (Amber).
  - Ações rápidas: Marcar como pago, Excluir, **Cópia para WhatsApp** (mensagem formatada).
  - Ações em lote: Pagamento e Exclusão múltipla.
- **`CreatePostingSheet.tsx`**:
  - Formulário robusto com validação **Zod**.
  - Seleção de categoria via **Combobox** (dados reais do banco).
  - Upload de arquivos com drag-and-drop.
  - Classificação DRE em tempo real.

### Configurações (`CategoryManagementModal.tsx`)
- Interface dedicada para o "Dicionário de Categorias", permitindo que o usuário personalize sua organização financeira com cores e nomes.

---

## 🚀 Próximos Passos
1. **Paginação**: Implementar infinite scroll na lista de lançamentos para escalas maiores.
2. **Filtros Avançados**: Busca por favorecido, período específico e categoria.
3. **Dashboards Mobile**: Otimização das tabelas para visualização em dispositivos móveis.

---
*Atualizado em: 07/03/2026*
