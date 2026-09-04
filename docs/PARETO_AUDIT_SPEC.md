# Pareto — Especificação de auditoria

Status: fundação implementada; tarefas, calendário, financeiro, compras,
inventário, anúncios, integrações Microsoft, RMA, configuração e as mutações
legadas de pessoas, papéis e equipes estão instrumentados. O código de
reembolsos também está instrumentado, mas seu router ainda não está montado na
API. A migration e o seed foram aplicados no banco principal.
Sentry, Render e GitHub Actions estão configurados. Permanecem a validação
visual da página em ambiente autenticado, a confirmação do rollout atual, a
definição de retenção/alertas técnicos, a migração das rotas legadas para o
modelo company-scoped e testes de integração adicionais.

## Objetivo

Registrar de forma durável quem executou uma ação, o que mudou, quando ocorreu,
qual foi o resultado e qual requisição originou o evento. A trilha de auditoria
é diferente do histórico operacional exibido para usuários e diferente dos
logs técnicos de execução.

## Separação de responsabilidades

| Dado | Responsabilidade |
| --- | --- |
| `audit_events` | responsabilidade e mudanças de negócio |
| `organization_audit_events` | mudanças de acesso e organização já existentes |
| `structlog`/Render | execução técnica, duração e diagnóstico |
| Sentry | exceções, traces e alertas |
| `TaskActivity` | histórico específico do módulo de tarefas |

## Contrato de evento

Todo evento deve informar:

- `company_id` da empresa ativa;
- `actor_type`: `user`, `agent`, `system`, `cron` ou `integration`;
- `actor_id` e, quando disponível, um snapshot do nome;
- `action` em formato `modulo.acao`, por exemplo `member.role_changed`;
- `entity_type` e o identificador do registro afetado;
- `outcome`: `success`, `denied` ou `failed`;
- origem, `request_id` e versão do deploy quando disponíveis.

O serviço `record_audit_event` não faz `commit`: quando o módulo compartilha a
transação, um rollback da operação remove também o evento pendente. Tarefas,
organização, financeiro, compras, inventário e anúncios instrumentados seguem
esse comportamento nas rotas que compartilham a sessão com a auditoria.

## Segurança

- `entity_id` não possui FK para a entidade auditada, para sobreviver à exclusão dela.
- A aplicação não oferece edição ou exclusão de eventos.
- A tabela não deve receber payload completo de requisições.
- Chaves com senha, token, cookie, autorização, DSN ou segredo são mascaradas.
- Strings e estruturas aninhadas têm limite de tamanho e profundidade.
- Eventos de uma empresa nunca podem ser retornados para outra empresa.
- A interface de consulta deve usar permissão própria: `Sistema / Auditoria`.
- Alterações de acesso, exclusões, operações financeiras, exportações e ações de agentes têm prioridade.

## Ações previstas

```text
task.created
task.updated
task.deleted
member.created
member.deleted
member.role_changed
organization.access_granted
organization.access_revoked
organization.company_created
finance.posting_updated
finance.posting_created
finance.posting_deleted
finance.category_created
finance.category_updated
finance.category_deleted
purchase.operation_created
purchase.operation_updated
purchase.operation_deleted
purchase.order_created
purchase.order_updated
purchase.order_deleted
purchase.item_created
purchase.item_updated
purchase.item_deleted
purchase.item_detached_from_order
purchase.item_detached_from_operation
purchase.catalog_item_created
purchase.catalog_item_updated
purchase.catalog_item_deleted
purchase.ncm_created
purchase.ncm_updated
purchase.ncm_deleted
purchase.import_cost_updated
purchase.container_linked
purchase.definitive_costs_updated
purchase.operation_document_uploaded
purchase.operation_document_deleted
purchase.operation_note_created
purchase.operation_note_updated
purchase.operation_note_deleted
finance.dre_subcategory_created
finance.dre_subcategory_updated
finance.dre_subcategory_deleted
task.board_created
task.tag_created
task.calendar_event_created
task.calendar_event_updated
task.calendar_event_deleted
task.board_column_created
task.board_column_updated
task.board_column_deleted
inventory.stock_movement_created
inventory.product_profile_updated
inventory.product_visibility_bulk_updated
inventory.product_group_created
inventory.product_group_item_created
inventory.product_group_item_updated
inventory.product_group_item_deleted
inventory.product_group_deleted
inventory.sync_queued
sales.ads_group_created
sales.ads_group_updated
sales.ads_group_deleted
sales.ads_group_item_created
sales.ads_group_item_updated
sales.ads_group_item_deleted
sales.ad_spend_batch_upserted
sales.ad_spend_week_updated
sales.ad_spend_week_deleted
sales.ad_spend_deleted
sales.ads_csv_uploaded
sales.goal_upserted
sales.goal_deleted
sales.goal_activity_log_created
sales.sop_sheet_created
sales.sop_sheet_updated
sales.sop_sheet_deleted
sales.sop_sheet_product_added
sales.sop_sheet_product_removed
sales.sop_sheet_products_reordered
sales.sop_sheet_product_moved
sales.sop_targets_updated
sales.sop_purchase_exported
sales.sync_queued
sales.reconciliation_queued
integration.microsoft_connected
integration.microsoft_calendar_synced
integration.microsoft_teams_meeting_created
agent.daily_analysis_run
agent.daily_analysis_dispatched
security.access_denied
member.created
member.updated
member.deleted
member.role_changed
role.created
role.updated
role.deleted
role.permissions_updated
team.created
team.deleted
team.company_mapping_repaired
rma.ticket_created
rma.ticket_updated
rma.ticket_deleted
refund.created
refund.updated
refund.deleted
configuration.updated
configuration.batch_updated
configuration.taxes_recalculated
```

`sales.reconciliation_queued` registra somente que uma reconciliação foi
solicitada e colocada em background. A conclusão, a duração, a quantidade de
registros atualizados e eventuais falhas continuam nos logs técnicos; só devem
entrar na auditoria como evento próprio quando houver uma execução persistida
com identidade e resultado confiáveis.

Essa lista é inicial. Um módulo só deve ser instrumentado quando conseguir
definir claramente a entidade, o diff permitido e o motivo da ação.

## O que não entra aqui

- logs de cada leitura comum;
- stack traces completos;
- senhas, tokens, cookies e headers de autenticação;
- payloads financeiros integrais;
- decisões baseadas apenas em texto de log;
- tentativa de substituir o Sentry ou o explorador de logs.

## Próximas etapas

1. Revisar as mutações restantes de segurança/acesso e integrações que ainda
   exigirem responsabilidade individual; configurações administrativas e
   recálculos financeiros já possuem eventos próprios.
2. Migrar ou descontinuar as rotas legadas de `/members`, `/roles` e `/teams`,
   preservando os eventos já gravados e impondo escopo por empresa nos modelos
   que ainda são globais.
3. Validar a página administrativa no ambiente principal, incluindo filtros e
   consulta por `request_id`.
4. Configurar retenção externa dos logs técnicos e alertas de erro.
5. Adicionar testes de integração com autenticação, isolamento por empresa e
   rollback de cada módulo instrumentado.
6. Decidir se o módulo de reembolsos será ativado; se for, montar e autorizar o
   router antes de considerar `refund.*` como cobertura ativa.

## Fundação disponível

A migration 20260829210000_create_audit_events cria a tabela e seus índices.
O serviço record_audit_event adiciona o evento à transação atual sem fazer
commit. A API administrativa está disponível para consulta somente leitura:

~~~text
GET /api/v1/audit/events
GET /api/v1/audit/events/{id}
GET /api/v1/audit/requests/{request_id}
~~~

As rotas exigem a permissão Sistema / Auditoria, filtram sempre pela empresa
ativa e usam before_id como cursor para paginação. A interface inicial está em
Configurações → Auditoria do Sistema.

O middleware de correlação também expõe `X-Request-ID`, inclui o identificador
nos logs estruturados e marca eventos do Sentry quando o SDK está disponível.
Respostas HTTP 403 com contexto de empresa e usuário também geram
`security.access_denied` em uma sessão de auditoria independente, com a rota
normalizada e sem payload da requisição; falhas nessa gravação não alteram a
resposta de autorização.
As rotas de tarefas registram criação, alteração e exclusão de tarefas,
calendário, quadros, colunas e etiquetas na transação da operação. As
alterações de organização também são espelhadas na trilha geral, enquanto a
tabela específica preserva os detalhes legados de acesso. Financeiro e
compras já cobrem os principais lançamentos, categorias, classificações DRE,
pedidos, operações de importação, catálogo, NCM e custos de importação em
transação compartilhada. Inventário e anúncios cobrem as mutações manuais,
perfis, grupos, gastos e uploads; os endpoints de sincronização registram quem
colocou cada execução em fila. Microsoft registra conexão, sincronização e
criação de reuniões sem persistir tokens ou segredos. Metas e S&OP registram
alterações de metas, abas, produtos, targets e exportações para compras; a
operação de importação também registra vínculo de container, custos definitivos,
documentos e notas.

As rotas legadas de `/members`, `/roles` e `/teams` também registram criação,
alteração, exclusão, mudança de papel e reparo de vínculo na transação da
operação. Nesses endpoints, o `company_id` representa a empresa ativa no
momento da ação. Os modelos legados de papéis e equipes ainda são globais, por
isso a migração para as rotas company-scoped de `/organization` continua sendo
necessária antes de remover essa compatibilidade.

Reembolsos e tickets de assistência técnica registram criação, alteração e
exclusão com a mesma transação do negócio. A trilha mantém apenas campos
operacionais necessários para investigação; não persiste nome do cliente,
informações livres, notas ou detalhes completos.

O código de reembolsos já está instrumentado, mas o router correspondente ainda
não é incluído por `backend/app/main.py`; por isso os eventos `refund.*` estão
preparados para quando o módulo for montado e autorizado, e não devem ser
considerados cobertura ativa da API até essa integração.

As mutações de configuração registram criação/alteração de chaves e recálculo
ponderado de comissão/frete sem persistir o valor da configuração ou o texto da
descrição na trilha. A lista de chaves alteradas e os campos afetados continuam
disponíveis para responsabilização.

Os endpoints administrativos de empresa registram criação e concessão de
acesso em `organization.*`. Eles exigem a permissão de configuração e não
copiam credenciais ERP para o evento.

## Rollout

O gate consolidado de encerramento do Auditor, Guardian e reconciliação está em
`docs/PARETO_RELEASE_CHECKLIST.md`.

1. Confirmar no mesmo branch a migration de organização
   `20260829120000_add_organization_access_foundation.py` e a migration
   `20260829210000_create_audit_events.py`.
2. Regenerar o contrato `openapi.json` e os tipos do frontend.
3. Executar Ruff, testes backend e build do frontend.
4. Aplicar `alembic upgrade head` no banco antes de liberar as rotas que
   gravam auditoria. Concluído no banco principal em 30/08/2026; revisão
   confirmada em `20260829210000 (head)`.
5. Executar o seed seguro/backfill de permissões para que administradores existentes
   recebam `Sistema / Auditoria`, mantendo a leitura restrita a administradores.
   Concluído no banco principal; papéis customizados foram preservados.

## Validação local

Em 30/08/2026, a validação focada executada no ambiente virtual do backend
passou: Ruff para erros críticos, compilação do projeto, 22 testes de
auditoria, autorização, migrations, anúncios, inventário e recálculo de
compras, além da verificação de que `openapi.json` está atualizado. `npm run
api:types` foi executado duas vezes com saída estável e `npm run typecheck` do
frontend também passou.

O teste `tests/test_sop_finance.py` ainda possui uma falha no cálculo de
`total_import_cash` (`1377.84` versus `1214.5`). O calculador financeiro não
foi alterado nesta etapa de auditoria; essa divergência deve ser revisada
separadamente antes de tratar a suíte completa como verde.

Também foram regenerados e verificados `openapi.json` e
`frontend/src/generated/api-schema.d.ts`; o CI agora valida o contrato da API,
a geração dos tipos e a cadeia de migrations em SQLite. Permanecem pendentes a
configuração/validação de retenção e alertas no provedor de logs técnicos e a
validação visual da página no ambiente principal.

### Atualização de 02/09/2026

- As rotas legadas de pessoas, papéis e equipes passaram a gravar eventos
  `member.*`, `role.*` e `team.*` junto da transação de negócio.
- Reembolsos e tickets de RMA passaram a gravar eventos `refund.*` e `rma.*`,
  sem copiar campos livres ou dados de cliente para a trilha.
- Configuração passou a gravar eventos `configuration.*`; valores e descrições
  continuam fora do payload de auditoria.
- Os endpoints administrativos de criação de empresa e vínculo de usuário
  passaram a exigir a permissão de configuração e gravar `organization.*`; as
  credenciais ERP permanecem fora da trilha.
- O workflow de CI passou a executar essa matriz de Auditor, autorização e
  observabilidade, incluindo as rotas administrativas e a transição de
  superusuário.
- Ruff e compilação Python dos sete routers e do serviço de impostos alterados
  passaram.
- A validação direcionada executada nesta máquina teve 35 testes funcionais
  aprovados, incluindo Auditor, autorização, observabilidade, configuração,
  RMA, reembolso, administração de empresas e as rotas legadas. O teste da
  transição de superusuário e o teste de negação de acesso também passaram, e
  os nove testes dos scripts do Guardian/Jules passaram. Dois testes de
  migration não conseguiram iniciar o
  subprocesso porque o `.venv` local aponta para um interpretador UV removido;
  isso é uma limitação do ambiente, não uma falha observada no Auditor.
- A validação autenticada da página, o isolamento entre empresas, a montagem e
  autorização do router de reembolsos e a remoção do alias `Sistema / Auditoria`
  continuam pendentes.
