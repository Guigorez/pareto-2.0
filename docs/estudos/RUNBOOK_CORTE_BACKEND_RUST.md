# Runbook de Corte e Reversão — Backend Rust (`pareto-sales-api`)

> Documento operacional de pré-corte, homologação de integrações reais, execução progressiva e reversão imediata do backend Rust para o backend Python (FastAPI). Baseado na inspeção direta de `backend-rust/src/`, `backend/app/`, `.github/workflows/ci.yml`, `backend-rust/Dockerfile`, `backend-rust/paridade/status.json`, `backend-rust/paridade/README.md` e na execução de `backend-rust/paridade/run_legacy_uploads_check.py`.

---

## 1. Checklist de Pré-Corte

### 1.1 CI e Artefato de Container
- [ ] Pipeline [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) verde no commit candidato, em especial o job `backend-rust`:
  - `cargo build --locked --bin pareto-sales-api`
  - `cargo test --locked --all-targets`
  - `cargo check --locked --all-targets --all-features`
  - `docker build --file backend-rust/Dockerfile --tag pareto-rust:ci .`
- [ ] Imagem construída a partir de [`backend-rust/Dockerfile`](../../backend-rust/Dockerfile):
  - Executa como usuário não-root `pareto` (`10001:10001`), `WORKDIR /app`, `EXPOSE 8000`, `TZ=America/Sao_Paulo`, `BIND_ADDR=0.0.0.0:8000`.
  - O estágio final (`debian:bookworm-slim`) cria `/app/uploads` com ownership `10001:10001`.

### 1.2 Variáveis de Ambiente Obrigatórias e Críticas

| Variável | Obrigatória no corte | Observação operacional |
|---|---|---|
| `DATABASE_URL` | **Sim** | Obrigatória no startup (`main.rs`). Aceita `postgres://` ou `postgresql+asyncpg://` (normalizada para `postgres://`). Pool fixo em `max_connections = 10` (`acquire_timeout = 5s`). |
| `BIND_ADDR` | **Sim** | `0.0.0.0:8000` no Dockerfile (default do binário sem env é `127.0.0.1:8788`). |
| `CLERK_ISSUER` | **Sim** | Em produção **não** depender do fallback de dev (`https://moving-katydid-89.clerk.accounts.dev` em `main.rs`). |
| `CLERK_JWKS_URL` | **Sim** | URL JWKS do tenant Clerk de produção (sem env usa `{CLERK_ISSUER}/.well-known/jwks.json`). |
| `SECRET_KEY` | **Sim** | Obrigatória para tickets realtime HS256 de notas de Compras (`purchase_notes.rs`), links assinados de XLSX do Bot (`marketing_extra.rs`) e fallback de `ML_STATE_SECRET`. |
| `PARETO_PRODUCT_PHOTO_DIR` | **Sim** | **Crítica.** Definir `PARETO_PRODUCT_PHOTO_DIR=/app/uploads/products`. Sem ela, `product_photos.rs` usa `CARGO_MANIFEST_DIR/../backend/uploads/products` gravado na compilação (`/src/backend/uploads/products`, inexistente no runtime Docker). |
| `CRON_SECRET` | **Sim** | Obrigatória para autenticar `/api/v1/cron/*` via header `x-cron-secret`. |
| `BACKEND_CORS_ORIGINS` | Recomendada | JSON array ou lista separada por vírgula; sem ela usa lista padrão (`localhost:3000`, `127.0.0.1:3000`, `*.vercel.app`). |
| `CORREIOS_ADAPTER_URL` | Se Correios ativo | Deve apontar obrigatoriamente para loopback (`http://127.0.0.1:...`, `http://localhost:...` ou `http://[::1]:...`); caso contrário retorna `503`. |
| `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI` | Se ML OAuth ativo | `ML_STATE_SECRET` opcional (usa `SECRET_KEY` se ausente). URLs de override exigem `https://` ou loopback. |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_REDIRECT_URI` | Se Microsoft ativo | Opcionais: `MICROSOFT_TENANT_ID` (default `common`), `FRONTEND_URL`. |
| `FORECAST_WRITE_ACTIONS_ENABLED` | Gate explícito | Manter `false` até liberação formal (`POST /forecasting/recommendation` e criação de PO retornam `503` quando desabilitado). |
| `PARETO_MCP_OAUTH_CLIENT_ID`, `PARETO_MCP_HTTP_RESOURCE_URL` | Se Bot/MCP OAuth | `PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS` apenas se clientes dinâmicos forem explicitamente desejados. |
| `RUST_LOG` | Recomendada | Default `info`. |
| `PARETO_*_FIXTURE*` | **Proibidas em prod** | Garantir ausência de `PARETO_SALES_SYNC_FIXTURE`, `PARETO_INVENTORY_SYNC_FIXTURE`, `PARETO_LABELS_FIXTURE_ERP_JSON`, `PARETO_LABELS_FIXTURE_ERP_ERROR`, `PARETO_SYNC_WEIGHTS_FIXTURE_*` e `ENV=test`. |

### 1.3 PostgreSQL e Migrations
- [ ] **O binário Rust não executa DDL nem migrations no startup.** Antes do corte, executar com o backend Python as migrations Alembic (`backend/scripts/migrate.py` / `alembic upgrade head`) e `app.core.migrate_schema` quando aplicável.
- [ ] Confirmar compatibilidade bidirecional do schema durante a janela de corte (não aplicar migrations destrutivas que impeçam o rollback imediato para o Python).
- [ ] Validar snapshot/backup recente do PostgreSQL antes da virada.

### 1.4 Volume `/uploads` e Arquivos Legados
- [ ] Montar o mesmo volume persistente do backend Python em `/app/uploads` no container Rust, com permissão `10001:10001` (`pareto:pareto`) e `WORKDIR=/app` (pois `operation_documents.rs` usa `uploads/purchase` e `boletos.rs` usa `uploads/finance` relativos ao `cwd`).
- [ ] Configurar explicitamente `PARETO_PRODUCT_PHOTO_DIR=/app/uploads/products`.
- [ ] Auditar arquivos legados pré-existentes no volume e registros no banco antes do corte (validado localmente por [`run_legacy_uploads_check.py`](../../backend-rust/paridade/run_legacy_uploads_check.py)):
  1. **`uploads/products/`** (`GET /uploads/products/:filename`):
     - **Funciona:** nomes `<32 hex>.<extensão minúscula>` (`avif`, `gif`, `jpeg`, `jpg`, `png`, `svg`, `webp`). Hex A–F maiúsculo é aceito.
     - **Quebra no corte (404 no Rust, 200 no Python `StaticFiles`):** nomes legados sem 32 hex (ex.: `produto.png`, `{timestamp}_{nome}.png`), extensões em maiúsculo (`.PNG`, `.JPG`), subpastas em `products/` e quaisquer arquivos acessados diretamente em `/uploads/*` fora de `/uploads/products/:filename` (o Rust não monta `StaticFiles` genérico em `/uploads`).
     - **Comportamento adicional:** Rust exige JWT e envia `X-Content-Type-Options: nosniff` e `Content-Security-Policy` restritiva (`sandbox`).
  2. **`uploads/purchase/`** (`GET /api/v1/purchase/operations/documents/file/:filename`):
     - **Funciona:** nomes legados no padrão `{timestamp}_{nome}` com espaços, acentos, parênteses, pontos e `.PDF` maiúsculo, desde que `purchase_operation_document.file_url` seja exatamente `/api/v1/purchase/operations/documents/file/<filename_literal>` e o arquivo esteja na raiz de `uploads/purchase/`.
     - **Quebra no corte (404 no Rust):** registros em `purchase_operation_document` cujo `file_url` contenha `/uploads/purchase/...`, URL absoluta com domínio, ou `%20` literal no banco (porque o Axum decodifica `:filename` para espaço antes da consulta exata `d.file_url = $2`, diferente do `LIKE %/{filename}` do Python). Arquivos não-PDF são servidos com `Content-Type: application/octet-stream`.
  3. **`uploads/finance/`** (`GET /api/v1/finance/uploads/:company_id/:filename`):
     - **Funciona:** arquivos em `uploads/finance/{company_id}/{timestamp}_{nome}` com espaços, pontos, hífens e extensão `.pdf`/`.png`/`.jpg`/`.jpeg` (inclusive `.JPG` maiúsculo), isolados por `company_id`.
     - **Quebra no corte (404 no Rust):** arquivos legados pré-M2 salvos diretamente na raiz `uploads/finance/{arquivo}` sem subpasta `{company_id}/` (caso observado localmente no diretório `backend/uploads/finance/`) ou URLs antigas apontando para `/uploads/finance/...`. Devem ser movidos para `{company_id}/` se ainda referenciados.

---

## 2. Diferenças Comportamentais para Aceite Formal Pré-Corte

Resumo consolidado das divergências documentadas em [`backend-rust/paridade/status.json`](../../backend-rust/paridade/status.json) e [`backend-rust/paridade/README.md`](../../backend-rust/paridade/README.md):

| Área / Rota | Python (legado) | Rust (`pareto-sales-api`) | Impacto / Decisão requerida |
|---|---|---|---|
| `GET /api/v1/sales/dashboard` | `cached: true` na repetição | `cached: false` | Metadado de cache difere; payloads de KPIs/séries idênticos. |
| `GET /api/v1/sales/analytics/retrospective` | Mês inválido (`month=13`) retorna `500` | Mês inválido retorna `400` | Validação mais estrita no Rust; aceitar `400`. |
| `POST /api/v1/tasks/boards` | Falha em trigger de auditoria retorna `201` (com rollback) | Falha de auditoria retorna `500` (com rollback) | Ambos mantêm atomicidade; status HTTP de falha difere. |
| `POST/PATCH` Tarefas (`/api/v1/tasks/...`) | Textos de erro próprios; títulos em branco e falha de auditoria divergem; `supervisors` retorna `500` (tabela `roles` removida) | Campos extras de evidência; alias de listagem; `supervisors` retorna `200` | Aceitar correção em `supervisors` e mensagens/status do Rust. |
| `GET /api/v1/tasks/calendar-events` (com filtro de datas) | Retorna `500` | Retorna lista esperada com `200` | Correção no Rust; validar na UI de calendário. |
| Foco / Meu Dia e RMA (`RFC 3339` com fuso) | Retorna `500` para timestamp com offset | Retorna `200` e normaliza para UTC | Correção no Rust para payload do editor web. |
| `GET /api/v1/tasks/redistribution-suggestions` | `403` gera eventos de auditoria no middleware | `403` não gera evento de auditoria | Aceitar ausência de log de negação nessa rota de leitura. |
| `POST /api/v1/tasks/execution-proposals/:id/apply` | Concorrência gera itens/atividades duplicadas (5 em 5); texto 404 próprio | Serializa/deduplica (1 item/atividade sob contenção); texto 404 difere | Aceitar proteção contra duplicidade e texto 404 do Rust. |
| Bot Tarefas (`run_bot_tasks_http.py`) | Expõe/edita tarefa de outra equipe e ignora `scope` inválido | Restringe à equipe/escopo e retorna `400` para `scope` inválido | Listado em `behavior_exercised_with_difference`; aceitar endurecimento. |
| `POST`/`DELETE /api/v1/organization/teams` | `POST` sem `/` redireciona `307`; reusa nome de outra empresa; `DELETE` falha `500` (FK) | Aceita com/sem `/`; `409` em nome de outra empresa; `DELETE` `200` (1ª) / `404` (repetida) | Aceitar isolamento multi-empresa e correção de exclusão. |
| `POST`/`PATCH /api/v1/organization/members` e `admin/companies` | Regras de duplicata/escopo legado | `200` repetição visível; `409` colisão fora do escopo/edição; `404` membro externo; superusuário explícito em `admin/companies` | Aceitar endurecimento de escopo e superusuário. |
| `PUT /api/v1/organization/config` (`value: null`) | Retorna `500` | Retorna `422` | Validação explícita no Rust. |
| Catálogo / Itens / Simulação de Compras | Exclusão de catálogo deixa variantes órfãs; `POST .../items` devolve EXW informado (`11,00`) antes de `PATCH`; simulação `dual` retorna `500` | Zero variantes órfãs; `POST .../items` devolve EXW recalculado (`3,75`); simulação `dual` retorna `200` | Aceitar limpeza de órfãs, recálculo imediato no POST e correção do simulador. |
| `POST /api/v1/purchase/operations/extract-pdf` | PDF vazio/sem dados retorna `200` zerado | Falha fechada (`400`/`422`) | Frontend deve tratar `400`/`422` em PDF ilegível. |
| `POST /api/v1/purchase/operations/:id/review` | Omite campos de aprovação na resposta HTTP | Persiste mesmo estado no banco | Conferir se frontend depende de campos omitidos ou recarrega operação. |
| `POST /api/v1/purchase/labels/export` | Aceita `.xls` e fallback legado para 2ª empresa | Rejeita `.xls` (só CSV/XLSX), sem fallback para 2ª empresa, limite 25 MiB, lotes ERP de 500 | Aceitar remoção de `.xls` e isolamento estrito de empresa. |
| Ingestão Shopee / ML (`/finance/marketplace/...`) | ML CSV com cabeçalho inválido grava pedido vazio; Shopee aceita `.xls` | ML cabeçalho inválido retorna `400` sem gravar; `.xls` pendente | Aceitar rejeição `400` e confirmar se `.xls` ainda é usado em produção. |
| `POST /api/v1/finance/parse-boleto` e `/boletos/parse` | Executa leitor óptico em imagens (`.png`/`.jpg`/`.jpeg`) | Salva imagem e retorna `boleto: null` (extração apenas em PDF textual) | Aceitar limitação para imagens ou manter fallback se OCR de imagem for crítico. |
| Previsão (`/api/v1/forecasting/...`) | Suporta `ETS`, `Ridge ARX`, reversão adaptativa | Indisponíveis no Rust (`seasonal_naive`, `moving_average`, `croston_sba` e `TimesFM` indisponível alinhados) | Confirmar que `ETS`/`Ridge ARX` não são exigidos em produção no corte. |
| `POST /api/v1/cron/sync/sales` | Grava em `sync_runs` e jobs | Usa `system_jobs` para vendas (não grava `sync_runs` nesse scheduler) | Conferir painéis/monitoramento que leem `sync_runs`. |
| `/uploads/*` (`StaticFiles`) e rotas sem `/` | Monta `/uploads` aberto a qualquer arquivo; `notifications`, `purchase/operations`, `search` diferem em barra final | Apenas rotas específicas; validações estritas em `/uploads/products`, `purchase` e `finance` | Executar saneamento de `/uploads` legados antes do corte. |
| `GET /api/v1/openapi.json` e `GET /health` | OpenAPI completo (exceto `romaneio`); `/health` JSON | `openapi.json` mínimo em `infra_http.rs`; `infra_http.rs` atual retorna `/health` em JSON (histórico antigo citava texto `ok`) | Confirmar no smoke test se consumidores externos dependem do `/api/v1/openapi.json` completo. |

---

## 3. Roteiro de Homologação de Integrações Reais (Pré-Corte / Staging)

Executar contra ambiente de homologação (ou container Rust apontado para ambiente controlado **sem** flags `PARETO_*_FIXTURE*`), registrando evidência de cada item:

1. **Clerk (Identidade e Multiempresa)**
   - Emitir JWT real de usuário comum e de superusuário via Clerk configurado em `CLERK_ISSUER` / `CLERK_JWKS_URL`.
   - Validar `GET /api/v1/auth/companies`, troca de contexto via `x-company-slug`, acesso negado (`403`) para empresa não vinculada e rejeição (`401`) para token expirado/inválido.
2. **SQL Server ERP (AtonERP)**
   - `GET /api/v1/config/erp-meta` com empresa real configurada (`companies.erp_*`): confirmar retorno do schema sem exposição de `erp_password` nos logs ou JSON e respeitando timeouts (`15s` login / `60s` query).
   - `POST /api/v1/inventory/sync-weights` (preferencialmente em modo/empresa controlada) e `POST /api/v1/purchase/labels/export` com pedidos reais para confirmar leitura via `tiberius` no SQL Server de produção/homologação.
3. **Correios (`CORREIOS_ADAPTER_URL`)**
   - Subir o adaptador local em loopback no mesmo host/pod e configurar `CORREIOS_ADAPTER_URL=http://127.0.0.1:<porta>`.
   - Validar `GET /api/v1/correios/setup`, `GET /api/v1/correios/cep/{cep}`, `GET /api/v1/correios/rastreio/{code}` e criação/cancelamento de pré-postagem em homologação com `Idempotency-Key` (e replay idempotente).
4. **Mercado Livre OAuth**
   - Validar `GET /api/v1/ml/auth/login` -> consentimento no portal ML -> retorno em `GET /api/v1/ml/auth/callback` com assinatura HS256 (`ML_STATE_SECRET` ou `SECRET_KEY`).
   - Confirmar persistência em `mercado_livre_auth` para a empresa correta e ausência de `access_token`/`refresh_token` em logs e `audit_events`.
5. **Microsoft Graph (Teams / Outlook Calendar)**
   - Validar `GET /api/v1/integrations/microsoft/authorize` -> `callback` -> `status` (`connected: true`) -> `POST /api/v1/integrations/microsoft/sync` -> `POST /api/v1/integrations/microsoft/create-meeting`.
6. **Crons de Execução Única (Janela Controlada)**
   - **Regra:** nunca executar o mesmo cron simultaneamente nos dois backends.
   - Pausar os agendadores apontados para o Python e disparar manualmente uma execução única com header `x-cron-secret`:
     - `POST /api/v1/cron/sync/sales?sync_type=delta`
     - `POST /api/v1/cron/sync/inventory`
     - `POST /api/v1/cron/sync/all?sync_type=delta`
     - `POST /api/v1/cron/ads/safety-profiles/rebuild`
     - `POST /api/v1/cron/forecast/inventory-health-audit`
     - `POST /api/v1/cron/forecast/shadow-accuracy-audit`
   - Verificar `403` com segredo ausente/inválido, `200`/`accepted` com segredo válido e conclusão normal em `system_jobs`, `sync_locks` e `audit_events`.

---

## 4. Procedimento de Corte Progressivo e Reversão Imediata

### 4.1 Corte Progressivo
1. **Preparação (T-30 min)**
   - Confirmar aceite formal da tabela de diferenças (Seção 2), migrations aplicadas no PostgreSQL e saneamento do volume `/app/uploads` (Seção 1.4).
   - Subir o serviço Rust (`pareto-sales-api`) em paralelo ao Python, conectado ao mesmo PostgreSQL e montando o mesmo volume `/app/uploads`, com **crons ainda desabilitados** no Rust.
   - Rodar smoke checks diretamente no endpoint interno do Rust:
     - `GET /health` e `GET /api/v1/health` -> HTTP `200`
     - `GET /api/v1/sales/dashboard` com token Clerk real -> HTTP `200`
     - `GET /uploads/products/<uuid32>.png`, `GET /api/v1/purchase/operations/documents/file/<nome>` e `GET /api/v1/finance/uploads/<company_id>/<nome>` para amostras reais de produção -> HTTP `200`.
2. **Fase 1 — Tráfego de Leitura e `/uploads` (ou Canary por rota/usuário)**
   - Se o proxy/ingress suportar roteamento por método/caminho, direcionar primeiro `GET`/`HEAD` (incluindo `/uploads/products/*`, `/api/v1/sales/*`, `/api/v1/finance/*`, `/api/v1/forecasting/*`, `/api/v1/reports/*`, `/api/v1/bot-query/*`) para o upstream Rust.
   - Caso o roteamento seja único (upstream global), executar o switch completo no Passo 3 mantendo o container Python ativo em `standby`.
3. **Fase 2 — Mutações HTTP e WebSocket**
   - Direcionar `POST`/`PUT`/`PATCH`/`DELETE` e WebSocket de notas de Compras para o Rust.
   - Monitorar por 15–30 minutos: logs (`RUST_LOG`), taxa de erros `4xx`/`5xx`, tempo de aquisição de conexão no pool SQLx (`max_connections = 10`) e ausência de 404 inesperados em `/uploads`.
4. **Fase 3 — Transferência dos Crons**
   - Desabilitar os triggers de cron apontados para o Python; confirmar ausência de `sync_locks` ativos.
   - Apontar o agendador para os endpoints `/api/v1/cron/*` do Rust e acompanhar a primeira execução completa de `sync/all` e auditorias de previsão.
5. **Estabilização (24h)**
   - Manter o serviço Python em `standby` (sem receber tráfego nem crons) durante as primeiras 24h após o corte para permitir reversão em segundos.

### 4.2 Critérios Objetivos de Rollback
Acionar rollback imediato se ocorrer qualquer uma das condições abaixo:
- Taxa de respostas HTTP `5xx` sustentada acima de `1%` ou erro sistemático em fluxo crítico (login/empresa, vendas, financeiro, compras, bot).
- Falha de validação JWT/JWKS do Clerk impedindo autenticação de usuários válidos.
- Arquivos de produção em `/uploads/products`, `uploads/purchase` ou `uploads/finance` retornando `404` indevido para registros ativos.
- Falha recorrente ou timeout na integração com SQL Server ERP, Correios (`503`/`502`), Mercado Livre ou Microsoft.
- Saturação persistente de conexões PostgreSQL (`acquire_timeout`) ou degradação severa de latência sem recuperação.
- Divergência financeira/DRE/estoque confirmada após o corte.

### 4.3 Reversão Imediata para o Backend Python
1. **Chavear tráfego HTTP/WS:** redirecionar o upstream do proxy/load balancer de volta para o serviço Python (sem necessidade de downgrade de banco, pois o Rust não introduziu schema incompatível).
2. **Reverter Crons:** suspender os disparos para o Rust e reativar os agendadores para o Python somente após verificar que não há job em execução bloqueando `sync_locks`.
3. **Compatibilidade de arquivos gravados durante a janela Rust:**
   - Fotos gravadas em `uploads/products/<32hex>.<ext>`, documentos em `uploads/purchase/<32hex>.<ext>` e anexos em `uploads/finance/<company_id>/<ts>_<name>` permanecem imediatamente legíveis pelo Python no mesmo volume `/app/uploads`.
4. **Preservar evidências:** antes de encerrar ou reiniciar o container Rust, coletar stdout/stderr (`RUST_LOG`), `audit_events`, `system_jobs` e métricas da janela para diagnóstico pós-incidente.
