# MCP Pareto (`bot_query` + escrita híbrida HITL)

## Visão geral

O módulo `app.modules.bot_query` expõe endpoints dedicados sob `/api/v1/bot-query` e um servidor MCP único (`Streamable HTTP` em `/mcp`, integrado diretamente em `app.main:app` ou standalone, além de `stdio` local).

### Modelo de acesso e segurança

- **Quem entra**: usuários autenticados no **Clerk** que pertençam à(s) empresa(s) no Pareto (`UserCompany`, `TeamCompany` ou superusuário explícito).
- **O que pode fazer.** O usuário autenticado usa as ferramentas MCP da empresa autorizada. As consultas de Correios exigem `operations.view`. As escritas de Correios exigem `operations.manage` e as de inventário exigem `inventory.update`. As operações de escrita registram `AuditEvent` com o `actor_id` real do usuário, `actor_type="agent"` e `source_client="mcp"`.
- **Escopos OAuth (Clerk)**:
  - `pareto:read`: obrigatório para estabelecer sessão MCP e executar consultas (`GET /api/v1/bot-query*`).
  - `pareto:write` é obrigatório para ferramentas e rotas de escrita com token OAuth. Tokens de sessão Clerk usam as permissões do usuário e da empresa.
- **Compatibilidade com Clerk Public OAuth App**: tokens OAuth do cliente configurado (`PARETO_MCP_OAUTH_CLIENT_ID`) são aceitos com `aud == PARETO_MCP_HTTP_RESOURCE_URL`, `aud == PARETO_MCP_OAUTH_CLIENT_ID`, ou `aud` ausente quando `client_id` corresponde ao cliente esperado. Tokens com `aud` divergente ou `client_id` inválido continuam sendo rejeitados com `401`.
- **Isolamento multiempresa sem separar servidores**:
  - `GET /api/v1/bot-query/companies` e a ferramenta `pareto_companies_list` listam apenas as empresas autorizadas para o usuário autenticado.
  - Todas as ferramentas aceitam `company_slug` opcional (ou header `x-company-slug`): se o usuário tem 1 empresa, ela é selecionada automaticamente; se tem várias e nenhuma foi informada, a ferramenta retorna `error_code: "company_selection_required"` com `available_companies`.
- **Isolamento no `CompanyMiddleware`**: tokens OAuth (`client_id`/`scope`) ficam restritos exclusivamente às rotas `/api/v1/bot-query` e `/api/v1/bot-query/*` (recebendo `403` fora delas).
- **Modelo Híbrido HITL (Human-in-the-Loop)**:
  - Solicitações de aprovação (`submit_for_approval=True` / `submit_for_review=True` / `status="ACTION_PROPOSED"`) criam um `ApprovalRequest` pendente (`approval_state="pending"`). Não há ferramenta MCP de aprovação humana, e casos com aprovação pendente não podem ser resolvidos antes da decisão humana.

## API direta (`/api/v1/bot-query`)

- `GET /api/v1/bot-query/companies`: lista empresas ativas autorizadas para o usuário autenticado (não exige `x-company-slug`).
- Demais rotas exigem `Authorization: Bearer …` e `x-company-slug` explícito (preenchido automaticamente pelo adaptador MCP quando há 1 empresa ou via argumento `company_slug`):
  - `GET /api/v1/bot-query?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`: leitura de Ads (`ad_spend`), vendas válidas e estoque atual (período inclusivo máximo de 366 dias).
  - `GET /api/v1/bot-query/tasks`: lista tarefas da empresa (`status`, `priority`, `due_date`, `scope`, `team_id`, `limit`, `include_checklist`).
  - `POST /api/v1/bot-query/tasks`: cria tarefa, opcionalmente enviando para aprovação humana (`submit_for_approval=true`).
  - `PATCH /api/v1/bot-query/tasks/{task_id}`: atualiza campos, responsáveis, status ou anexa comentário com timestamp (`[Nota MCP ...]`) e `TaskActivity`.
  - `POST /api/v1/bot-query/tasks/{task_id}/evidence-review`: registra evidência factual e opcionalmente submete à revisão humana (`submit_for_review=true`).
  - `GET /api/v1/bot-query/cases`: lista `OperationalCase` da empresa.
  - `POST /api/v1/bot-query/cases`: abre ou atualiza `OperationalCase` deduplicado por `(company_id, category, cause_identifier)` com `Task` vinculada.
  - `POST /api/v1/bot-query/cases/{case_id}/resolve`: encerra `OperationalCase` e tarefa vinculada com evidência obrigatória, bloqueando se houver aprovação humana pendente.
  - `GET /api/v1/bot-query/luneta/cycles`: lista os ciclos mensais de metas (`/vendas/luneta`) da empresa.
  - `GET /api/v1/bot-query/luneta/{year}/{month}`: retorna metas, períodos semanais, performance por SKU, progresso e insights da Luneta (com filtros/opções `sku`, `include_context`, `include_ai_insights`, `include_sop_preview`, `sheet_id`).
  - `POST /api/v1/bot-query/luneta/{year}/{month}`: salva ou atualiza metas mensais e volumes/preços semanais na Luneta, gravando `GoalActivityLog` e `AuditEvent`.
  - `GET /api/v1/bot-query/luneta/{year}/{month}/logs`: lista o histórico de alterações/notas da Luneta.
  - `POST /api/v1/bot-query/luneta/{year}/{month}/logs`: cria nota ou registro manual no histórico da Luneta, gravando `AuditEvent`.
  - `GET /api/v1/bot-query/marketing/dashboard`: retorna KPIs consolidados de `/marketing` (Receita Ads ancorada no ERP, ACOS, TACOS, ROAS, CPA, margens, orçamento vs realizado), quebra por canal e comparação com período anterior.
  - `GET /api/v1/bot-query/marketing/grid`: retorna a grade diária/semanal por produto (com grupos `127V/220V`, canais e métricas diárias/semanais).
  - `GET /api/v1/bot-query/marketing/export-excel`: gera a planilha `.xlsx` de Ads (`Dados`, `Geral`, `Shopee`, `Mercado Livre`, `TikTok`, `Mês - Por Canal`, `Mês - Por Produto`) e retorna metadados + `download_url` assinado temporário (15 min), ou `file_base64` (`include_base64=true`) / download direto (`response_format=binary`). `GET /api/v1/bot-query/marketing/export-excel/download?token=...` serve o arquivo `.xlsx` via token assinado.
  - `GET /api/v1/bot-query/marketing/groups`: lista grupos de produtos `127V/220V` e campanhas de Ads com seus SKUs vinculados.
  - `GET /api/v1/bot-query/marketing/guidance`: retorna orientações operacionais de Ads (`AdsGuidanceService`), perfis de cancelamento (`AdsSafetyService`) e snapshots diários opcionais.
  - `POST /api/v1/bot-query/marketing/spend` e `DELETE /api/v1/bot-query/marketing/spend`: cria/atualiza planejamento semanal ou execução diária e remove planejamentos (com proteção `import_managed` e `AuditEvent`).
  - `POST /api/v1/bot-query/marketing/groups`: cria/atualiza/remove grupos de Ads e vínculos de SKUs (`127V/220V`).
  - `POST /api/v1/bot-query/marketing/reprocess`: reprocessa snapshots diários e/ou perfis de segurança de cancelamento.
  - `GET /api/v1/bot-query/sales/dashboard` consulta o dashboard de Vendas por período, produto e canais, com comparação e meta opcionais.
  - `GET /api/v1/bot-query/sales/margin/simulation` calcula a margem de um preço informado ou estima um preço para a margem-alvo.
  - `GET /api/v1/bot-query/inventory/catalog` busca produtos no catálogo. `GET /api/v1/bot-query/inventory/product` consulta o detalhe pelo parâmetro `sku`.
  - `GET /api/v1/bot-query/correios/prepostagens`, `/correios/tracking` e `/correios/embalagens` consultam pré-postagens, rastreio e embalagens. Essas rotas preservam a exigência de `operations.view` do módulo Correios.
  - `PATCH /api/v1/bot-query/inventory/product` atualiza os campos informados de um produto existente. `POST /api/v1/bot-query/inventory/movements` registra uma entrada manual de estoque.
  - `POST /api/v1/bot-query/correios/prepostagens` emite uma pré-postagem. `POST /api/v1/bot-query/correios/prepostagens/cancel` solicita o cancelamento pelo ID da pré-postagem.

## Ferramentas MCP expostas

### Descoberta e leitura (`read_only_hint=True`)
- `pareto_companies_list`: lista empresas autorizadas para o usuário autenticado.
- `pareto_query`: consulta métricas de Ads, vendas e inventário (`company_slug` opcional).
- `pareto_marketing_dashboard_get`: lê KPIs de `/marketing`, quebra por canal e comparação de período (`company_slug` opcional).
- `pareto_marketing_grid_get`: lê a grade semanal/diária consolidada por grupo `127V/220V` e marketplace (`company_slug` opcional).
- `pareto_marketing_groups_list`: lista grupos `127V/220V` e campanhas de Ads com seus SKUs (`company_slug` opcional).
- `pareto_marketing_guidance_get`: lê orientações operacionais, perfis de cancelamento e snapshots diários de Ads (`company_slug` opcional).
- `pareto_marketing_excel_export`: gera a planilha `.xlsx` de Ads completa (incluindo `Geral`, canais e `Mês - Por Canal` / `Mês - Por Produto`) e retorna `filename`, `sheets` e `download_url` temporário assinado (`include_base64=true` opcional; `company_slug` opcional).
- `pareto_tasks_list`: lista tarefas da empresa (`company_slug` opcional).
- `pareto_cases_list`: lista casos operacionais da empresa (`company_slug` opcional).
- `pareto_luneta_cycles_list`: lista ciclos mensais de metas `/vendas/luneta` (`company_slug` opcional).
- `pareto_luneta_period_get`: consulta metas, semanas, performance por SKU, progresso e recomendações táticas da `/vendas/luneta` (`company_slug` opcional).
- `pareto_luneta_logs_list`: lista logs de alterações e notas de um ciclo `/vendas/luneta` (`company_slug` opcional).
- `pareto_sales_dashboard_get` consulta KPIs, séries, produtos, canais e desempenho por região de `/vendas`. Use `comparison="custom"` com `previous_start` e `previous_end` para comparar com datas específicas.
- `pareto_sales_margin_simulate` simula a viabilidade de `/vendas/viabilidade-margem` com as configurações financeiras da empresa. No objeto `scenario`, informe `volume`, um dos campos `unit_price` e `target_margin_percent`, e pelo menos um dos campos `sku` e `unit_cost`. `ads_cost` e `other_costs` são totais do cenário em BRL. `freight_per_unit` e `tax_credit_per_unit` substituem a premissa padrão quando informados.
- `pareto_inventory_catalog_list` busca por SKU, ID do material, nome ou grupo. Informe `include_hidden=true` para incluir itens ocultos. `has_more=true` indica que o limite cortou a lista.
- `pareto_inventory_product_get` consulta saldos, reservas, custo, dimensões e perfil por SKU exato ou ID numérico do material.
- `pareto_correios_prepostagens_list` consulta status e prazos de postagem por código de objeto, e-ticket ou filtros de status e logística reversa. A paginação começa em zero e o retorno limita os campos a informações operacionais.
- `pareto_correios_tracking_get` consulta eventos e previsão de entrega pelo código do objeto.
- `pareto_correios_embalagens_list` consulta as embalagens disponíveis, com dimensões e pesos.

### Escrita (`read_only_hint=False`, `pareto:write` em tokens OAuth)
- `pareto_marketing_spend_upsert`: salva planejamento semanal ou execução diária de Ads (`company_slug` opcional).
- `pareto_marketing_spend_delete`: remove planejamento semanal ou lançamento pontual com trava de proteção para dados importados (`company_slug` opcional).
- `pareto_marketing_group_manage`: gerencia grupos `127V/220V` e seus SKUs membros (`company_slug` opcional).
- `pareto_marketing_reprocess`: reprocessa snapshots diários e perfis de segurança (`company_slug` opcional).
- `pareto_task_create`: cria tarefa e opcionalmente submete para aprovação humana (`company_slug` opcional).
- `pareto_task_update`: atualiza tarefa e/ou registra comentário de progresso MCP (`company_slug` opcional).
- `pareto_task_register_evidence_and_review`: registra evidência e/ou envia para revisão humana (`company_slug` opcional).
- `pareto_case_open_or_update`: abre ou atualiza caso operacional deduplicado com tarefa vinculada (`company_slug` opcional).
- `pareto_case_resolve`: resolve caso operacional com evidência factual (respeitando trava HITL; `company_slug` opcional).
- `pareto_luneta_goal_save`: cria ou atualiza meta mensal e `weekly_config` por SKU em `/vendas/luneta` (`company_slug` opcional).
- `pareto_luneta_log_create`: registra nota/evento manual no log de atividades de `/vendas/luneta` (`company_slug` opcional).
- `pareto_inventory_product_update` edita os campos informados no perfil de um produto existente. Requer `inventory.update`.
- `pareto_inventory_stock_entry_create` registra uma entrada no estoque do Pareto, atualiza o custo médio e mantém o histórico. Requer `inventory.update`.
- `pareto_correios_prepostagem_create` emite uma pré-postagem normal ou reversa. Informe os dados do envio e a confirmação do remetente sobre o conteúdo. Requer `operations.manage`.
- `pareto_correios_prepostagem_cancel` solicita o cancelamento pelo ID retornado na emissão ou na listagem. Requer `operations.manage`.

Para entrada de estoque, emissão e cancelamento, use uma `idempotency_key` única por operação e reutilize a mesma chave ao repetir a chamada. A mesma chave com outros dados retorna conflito. Se uma chamada de Correios retornar `locked` após uma falha de comunicação, confirme o estado no serviço antes de reenviar.

## Deploy em produção no Azure (integrado em `app.main:app`)

O endpoint `/mcp` e o metadata `/.well-known/oauth-protected-resource/mcp` são montados diretamente no FastAPI principal (`stateless_http=True`, sem precisar de segunda porta nem processo bridge no PC local).

### Variáveis de ambiente no Azure (Container App / App Service)
- `PARETO_MCP_HTTP_ENABLED=true`
- `PARETO_MCP_HTTP_RESOURCE_URL=https://<seu-dominio-backend>/mcp`
- `PARETO_MCP_OAUTH_CLIENT_ID=*` *(ou defina `PARETO_MCP_OAUTH_ALLOW_DYNAMIC_CLIENTS=true` para aceitar clientes DCR/CIMD emitidos pelo Clerk; mantenha um Client ID específico apenas se quiser restringir a um único app pré-registrado)*

### Configuração no Clerk + OpenBot
1. **Clerk (`instance/oauth_application_settings`)**:
   - Ative **Dynamic Client Registration (DCR)** e **Client ID Metadata Documents (CIMD)**, com **`pkce_required = true`** e **`oauth_jwt_access_tokens = true`**, e `default_scopes` / `dynamic_client_allowed_scopes` incluindo `pareto:read` e `pareto:write`.
2. **OpenBot / cliente Streamable HTTP**:
   - URL do servidor: `https://<seu-dominio-backend>/mcp` (1 único servidor para todas as empresas; sem necessidade de header `x-company-slug` ou App de login manual).
   - Cada um dos ~10 usuários faz login com sua própria conta Clerk/Pareto.

## Execução local opcional (`http_server` standalone ou `stdio`)

Para rodar somente o servidor standalone local em `http://127.0.0.1:8001/mcp`, utilize `.\backend\scripts\Start-ParetoMcpForeground.ps1` ou `python -m app.modules.bot_query.http_server` com `PARETO_MCP_HTTP_ENABLED=true`, `PARETO_API_BASE_URL=http://127.0.0.1:8000`, `PARETO_MCP_HTTP_RESOURCE_URL=http://127.0.0.1:8001/mcp` e `PARETO_MCP_OAUTH_CLIENT_ID`.

Para `stdio` local, execute `python -m app.modules.bot_query.mcp_server` no diretório `backend` com:
- `PARETO_MCP_BEARER_TOKEN`: token Bearer autenticado.
- `PARETO_API_BASE_URL`: origem da API Pareto (`http://127.0.0.1:8000` em desenvolvimento local).
- `PARETO_MCP_COMPANY_SLUG` (opcional): slug padrão; se omitido, o servidor resolve automaticamente (1 empresa) ou solicita `company_slug` via `pareto_companies_list`.

## Testes locais

No PowerShell dentro de `D:\Pareto\backend`:

```powershell
$env:DATABASE_URL = 'sqlite+aiosqlite:///:memory:'
.\.venv\Scripts\python.exe -m pytest tests/test_bot_query.py -q --tb=short -p no:cacheprovider
```
