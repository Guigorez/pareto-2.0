# 🔴 Plano de Prioridade Alta — Confiabilidade & Developer Experience

> **Objetivo:** Solidificar a base técnica do Pareto ERP para que qualquer feature futura seja construída sobre alicerces firmes.  
> **Estimativa total:** ~4-6 horas de trabalho  
> **Risco de não fazer:** Dívida técnica acumulada, dificuldade de onboarding, bugs silenciosos em produção.

---

## 1. Grande Limpeza do Backend 🧹

### Problema
A pasta `backend/` contém **110+ arquivos** na raiz — scripts de debug avulsos, dumps SQL, logs de teste, verificações pontuais. Isso gera:
- Confusão ao navegar o projeto
- Risco de executar scripts de debug acidentalmente
- Dificuldade para novos desenvolvedores entenderem a estrutura

### Arquivos identificados para remoção/organização

```
📁 Scripts de Debug (32 arquivos)
   debug_500.py, debug_brazil_man.py, debug_excel_formulas.py,
   debug_goals.py, debug_items_json.py, debug_join_ids.py,
   debug_meta.py, debug_performance.py, debug_router_logic.py,
   debug_sqlalchemy.py, check_cors.py, check_erp_columns.py,
   check_erp_counts.py, check_gestor_cliente.py, check_import.py,
   check_item_costs.py, check_lock.py, check_ncms_count.py,
   check_op_fees.py, check_syntax.py, check_tipocli.py,
   dump_brazil.py, dump_descriptions.py, dump_formulas.py,
   dump_row6.py, dump_row6_margin.py, find_headers.py,
   get_acre_formulas.py, get_brazil_man.py, get_headers.py,
   inspect_op.py, diagnose_api.py, diagnose_api_urllib.py,
   diagnose_db.py

📁 Scripts de Verificação (12 arquivos)
   verify_8001.ps1, verify_acre_results.py, verify_api.py,
   verify_channels.ps1, verify_db_acre.py, verify_fix.py,
   verify_formulas.py, verify_local_data.py, verify_recalc.py,
   verify_reload.ps1, verification_result.txt

📁 Logs e Dumps (15 arquivos)
   api_error.log, backend_output.log, server.log, server_diag.log,
   server_log.txt, server_output.log, server_output2.log,
   server_test.log, startup_error.log, startup_log.txt,
   debug_log.txt, debug_output.txt, error_log.txt,
   diagnose_output.txt, seed_error.log

📁 Arquivos temporários (10 arquivos)
   curl_body.txt, curl_body_origin.txt, curl_output.txt,
   curl_output_origin.txt, op_data.txt, buyer_profile_output.json,
   excel_formulas_dump.txt, row6_full_dump.txt, pytest_error.txt,
   pytest_error_utf8.txt, pytest_errors.txt

📁 Scripts de Teste Avulsos (8 arquivos)
   test_api.py, test_buyer_api.py, test_channels.py,
   test_db_write.py, test_product_channels.py, test_sku.py,
   test_sku2.py, recalc_order.py

📁 DBs temporários (3 arquivos)
   local_database.db, repro.db, temp_baseline.db

📁 Outros (5 arquivos)
   stitch_modal.html, stitch_modal_v2.html, temp_models.py,
   update_db.py, update_db_sqlite.py
```

### Plano de Ação

| Etapa | Ação | Detalhe |
|-------|------|---------|
| 1 | Criar `OLD/backend-debug/` | Pasta de quarentena |
| 2 | Mover scripts de debug | 32 arquivos → `OLD/backend-debug/` |
| 3 | Mover verificações | 12 arquivos → `OLD/backend-debug/` |
| 4 | Deletar logs e dumps | 15 arquivos de log (não pertencem ao repo) |
| 5 | Deletar temporários | 10 arquivos de curl/dump |
| 6 | Mover testes avulsos | 8 arquivos → `backend/tests/exploratory/` |
| 7 | Deletar DBs temp | 3 arquivos `.db` temporários |
| 8 | Atualizar `.gitignore` | `*.log`, `*.db` (exceto padrão), `OLD/` |
| 9 | Validar startup | `uvicorn app.main:app --reload` funciona |

### Resultado Esperado
```
backend/
├── app/            # Código fonte
├── alembic/        # Migrações
├── tests/          # Testes organizados
├── scripts/        # Seeds e utilitários mantidos
├── venv/           # Ambiente virtual
├── .env            # Config
├── requirements.txt
├── pyproject.toml
└── alembic.ini
```

De **110+ arquivos** para **~10 arquivos** na raiz. Limpeza radical.

---

## 2. Migração SQLite → PostgreSQL 🐘

### Problema
O SQLite (`pareto_app.db` com 22MB) apresenta limitações para um ERP em crescimento:
- **Sem concorrência real** — Write Lock bloqueia reads
- **Sem tipos avançados** — JSONB, arrays, full-text search
- **Backup complicado** — Arquivo único no disco
- **Sync 4x/dia** — Pode causar locks durante escritas massivas

### Plano de Ação

| Etapa | Ação | Estimativa |
|-------|------|------------|
| 1 | Instalar PostgreSQL localmente | 15 min |
| 2 | Criar database `pareto_erp` | 5 min |
| 3 | Atualizar `DATABASE_URL` no `.env` | 5 min |
| 4 | Ajustar `database.py` (engine async) | 30 min |
| 5 | Gerar nova migração Alembic | 15 min |
| 6 | Migrar dados existentes (script) | 30 min |
| 7 | Testar todos os endpoints | 30 min |
| 8 | Atualizar `requirements.txt` | 5 min |

### Mudanças Técnicas

```python
# Antes (SQLite)
DATABASE_URL=sqlite+aiosqlite:///./pareto_app.db

# Depois (PostgreSQL)
DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/pareto_erp
```

### Dependências Novas
```
asyncpg        # Driver async PostgreSQL
psycopg2-binary # Para Alembic (sync)
```

### Decisão do Usuário Necessária
- Quer usar PostgreSQL local ou um serviço gerenciado (Supabase, Neon, Railway)?
- Quer manter SQLite como opção de desenvolvimento rápido?

---

## 3. Docker Compose — Ambiente Unificado 🐳

### Problema
Hoje para rodar o projeto são necessários:
1. Abrir terminal → `cd backend && uvicorn ...`
2. Abrir outro terminal → `cd frontend && npm run dev`
3. Lembrar das portas certas (8000 vs 8001)
4. Garantir que o `.env.local` está sincronizado

### Plano de Ação

| Etapa | Ação | Estimativa |
|-------|------|------------|
| 1 | Criar `Dockerfile` para backend | 20 min |
| 2 | Criar `Dockerfile` para frontend | 20 min |
| 3 | Criar `docker-compose.yml` | 15 min |
| 4 | Adicionar PostgreSQL ao compose | 10 min |
| 5 | Configurar variáveis de ambiente | 10 min |
| 6 | Testar `docker compose up` | 15 min |
| 7 | Documentar no README | 10 min |

### Estrutura Proposta

```yaml
# docker-compose.yml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: pareto_erp
      POSTGRES_USER: pareto
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  backend:
    build: ./backend
    ports:
      - "8000:8000"
    depends_on:
      - db
    environment:
      DATABASE_URL: postgresql+asyncpg://pareto:${DB_PASSWORD}@db:5432/pareto_erp

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:8000/api/v1
```

### Resultado
```bash
# Um comando para subir tudo
docker compose up -d

# Um comando para derrubar tudo
docker compose down
```

### Decisão do Usuário Necessária
- Quer manter a opção de rodar sem Docker (para dev rápido)?
- Tem Docker Desktop instalado no Windows? (ou quer usar WSL2?)

---

## Resumo de Impacto

| Item | Esforço | Impacto | Risco |
|------|---------|---------|-------|
| Limpeza Backend | 🟢 Baixo (30min) | 🔴 Alto | Nenhum |
| PostgreSQL | 🟡 Médio (2-3h) | 🔴 Alto | Médio (migração) |
| Docker Compose | 🟡 Médio (2h) | 🟡 Médio | Baixo |

> **Recomendação:** Começar pela **Limpeza** (impacto imediato, zero risco), depois **PostgreSQL**, e por último **Docker** (que depende do Postgres estar configurado).
