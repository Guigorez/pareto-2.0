# PLAN: Hardening do Módulo de Lançamentos Financeiros

> **Status:** PLANNING — nenhum código será escrito neste documento.
> **Escopo:** Levar o módulo de `financial_postings` de ~70% para ~95% de prontidão para uso real.

---

## Diagnóstico Atual

| Área | Status | Nota |
|:---|:---:|:---|
| CRUD Postings | ✅ | Create, Read, Update, Delete funcionando |
| Multi-Tenant | ✅ | `company_id` adicionado e filtrado em todas as queries |
| Recorrências | ✅ | Parcelas automáticas com `dateutil` |
| Upload de Anexos | ✅ | Funcional, salva no disco |
| Categorias | ⚠️ | **Sem `company_id`** — dados compartilhados entre empresas |
| Validações | ⚠️ | Sem guards de edge cases (recurrence count, valores negativos) |
| Testes | ❌ | Zero testes automatizados |
| DRE Integration | ❌ | Lançamentos não alimentam o P&L |

---

## Tarefas — Divididas por Executor

### 🟢 Nós (Manual, Agora) — Tarefas que exigem contexto do sistema

Estas tarefas requerem conhecimento profundo da arquitetura multi-tenant e das dependências entre módulos. Melhor fazer juntos.

#### T1. Categorias Multi-Tenant (~10 min)
- **Arquivo:** [models.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/finance/models.py)
- Adicionar `company_id` a `FinancialCategory`
- Atualizar `CategoryService` para filtrar por `company_id`
- Migrar tabela existente com `ALTER TABLE`
- **Por que nós:** Toca diretamente na lógica de isolamento que acabamos de construir.

#### T2. Status automático "Vencido" (~15 min)
- **Arquivo:** [services.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/finance/services.py)
- Ao listar postings, verificar se `due_date < today` e `status == pending` → mudar para `overdue`
- **Por que nós:** Lógica de negócio que precisa de decisão sobre quando/como atualizar.

#### T3. Auto-pay ao preencher `payment_date` (~5 min)
- **Arquivo:** [services.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/finance/services.py)
- No `update_posting`, se `payment_date` for preenchida → setar `status = paid`
- **Por que nós:** Regra de negócio simples mas crítica.

---

### 🔵 Google Jules — Tarefas bem definidas e isoladas

Estas tarefas são mecânicas, bem definidas se forem devidamente descritas, e não precisam de contexto profundo do sistema.

#### T4. Testes Unitários do Finance Service (~2h)
- **Escopo:** Criar `tests/test_finance_service.py`
- Testar: `create_posting`, `list_postings`, `get_posting`, `update_posting`, `delete_posting`
- Testar: recorrências (count=3, count=1, count=0)
- Testar: filtros por status, type, date range
- **Prompt sugerido para Jules:**
```
Crie testes unitários para o módulo de finanças em backend/app/modules/finance/services.py.
Use pytest + pytest-asyncio. Mock o AsyncSession do SQLAlchemy.
Cubra: CRUD completo, recorrências, filtros, edge cases (count=0, valores negativos).
Arquivo de saída: backend/tests/test_finance_service.py
```

#### T5. Validações de Input nos Schemas (~30 min)
- **Escopo:** Adicionar validators ao Pydantic em `schemas.py`
- `amount` > 0
- `recurrence.count` entre 1 e 60
- `title` não vazio, max 200 chars
- `beneficiary` não vazio
- **Prompt sugerido para Jules:**
```
Adicione validações Pydantic (field_validator) ao arquivo backend/app/modules/finance/schemas.py:
- amount deve ser > 0
- recurrence.count entre 1 e 60
- title: min 1, max 200 caracteres
- beneficiary: obrigatório, min 1 char
Não altere a estrutura dos schemas, apenas adicione validators.
```

#### T6. Testes E2E do Router (~1h)
- **Escopo:** Criar `tests/test_finance_router.py`
- Testar endpoints via `TestClient` do FastAPI
- Verificar isolamento multi-tenant (empresa A não vê dados da B)
- **Prompt sugerido para Jules:**
```
Crie testes E2E para backend/app/modules/finance/router.py usando TestClient do FastAPI.
Teste: criar posting, listar, editar, deletar.
Teste crítico: criar posting com company_id=1, listar com company_id=2 deve retornar vazio.
Use fixtures para simular request.state.company.
Arquivo: backend/tests/test_finance_router.py
```

#### T7. Migrar `amount` de `float` para `Decimal` (~1h)
- **Escopo:** Trocar `float` por `Decimal` em `models.py` e `schemas.py`
- Atualizar serialização/deserialização
- **Prompt sugerido para Jules:**
```
Migre todos os campos financeiros (amount, fines, interest) de float para Decimal
nos arquivos:
- backend/app/modules/finance/models.py
- backend/app/modules/finance/schemas.py
- backend/app/modules/finance/services.py
Use sa_column com Numeric(12, 2) no SQLModel. Atualize os schemas Pydantic para usar Decimal.
```

---

## Prioridade de Execução

| Ordem | Task | Executor | Impacto |
|:---:|:---|:---|:---|
| 1 | T1 — Categorias Multi-Tenant | 🟢 Nós | **Crítico** — vazamento de dados |
| 2 | T2 — Status "Vencido" automático | 🟢 Nós | **Alto** — UX incorreta |
| 3 | T3 — Auto-pay | 🟢 Nós | **Médio** — conveniência |
| 4 | T5 — Validações de Input | 🔵 Jules | **Alto** — segurança |
| 5 | T4 — Testes Unitários | 🔵 Jules | **Médio** — qualidade |
| 6 | T6 — Testes E2E | 🔵 Jules | **Médio** — confiança |
| 7 | T7 — Float → Decimal | 🔵 Jules | **Baixo** — precisão |

---

## Verificação Final

- [ ] Criar posting na AnimoShop → NÃO aparece na Novoon
- [ ] Criar posting na Novoon → NÃO aparece na AnimoShop
- [ ] Categorias isoladas por empresa
- [ ] Posting vencido muda status automaticamente
- [ ] Preencher `payment_date` → status vira "paid"
- [ ] Testes passando (`pytest tests/test_finance_*`)
