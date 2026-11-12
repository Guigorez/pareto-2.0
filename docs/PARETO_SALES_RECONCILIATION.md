# Pareto — Reconciliação automática de vendas

**Atualizado em:** 2 de setembro de 2026  
**Estado:** implementação concluída no código; publicação da rotina diária
depende de merge/deploy da branch atual.

## Fechamento da task

### Feito

- reconciliação de vendas habilitada no sync recente;
- normalização e exclusão de cancelamentos, reembolsos, devoluções e estornos,
  inclusive quando o ERP envia uma descrição composta;
- reconstrução autoritativa do `daily_summary`;
- correção dos consumidores da Home e do estoque;
- endpoint manual, workflow diário/manual, auditoria da solicitação e testes;
- contrato OpenAPI e tipos TypeScript atualizados.

### Falta para produção

- fazer merge da branch atual;
- aguardar o deploy do backend e do workflow;
- executar uma reconciliação manual com `mode: reconcile` no GitHub Actions;
- conferir nos logs a quantidade de registros atualizados e os dias corrigidos.

Não há migration Alembic pendente nesta entrega: o banco não teve alteração de
schema. Até o deploy, a rotina diária ainda não está ativa no ambiente remoto.

## Problema tratado

Uma venda pode entrar no cache local como válida e depois ser cancelada,
reembolsada, devolvida ou estornada no ERP. O sync incremental anterior excluía
esses pedidos da consulta comum. Como consequência, a cópia local podia manter
o status antigo e continuar somando uma venda que já não existia financeiramente.

Também havia um segundo caso: mesmo quando o status local era corrigido, o
registro pré-calculado de `daily_summary` só era atualizado para dias que ainda
tinham vendas válidas. Se todas as vendas daquele dia fossem canceladas, o total
antigo permanecia salvo.

## Comportamento implementado

- Toda sincronização de vendas recente inclui pedidos em estados terminais.
- Status em português e inglês são normalizados para `CANCELLED`, `REFUNDED`,
  `RETURNED`, `NOTFOUND` ou `TO_CONFIRM`.
- Cancelados, reembolsados, devolvidos e estornados são excluídos das análises.
- O contador de vendas da Home e as métricas de velocidade do estoque usam a
  mesma exclusão, inclusive quando leem o caminho otimizado de dados brutos.
- O intervalo de `daily_summary` é removido e reconstruído de forma autoritativa.
- O upsert continua usando `(company_id, erp_order_id)`, sem criar duplicatas.
- Valores reais de comissão e metadados de consolidação dos itens continuam
  preservados.
- Nenhuma venda é apagada: o histórico permanece disponível com seu status
  terminal.

## Rotinas automáticas

Os agendamentos automáticos são executados nativamente na Azure via **Azure
Container App Jobs** (`rg-pareto`, configurados por
`.github/workflows/configure_azure_cron.yml`):

- `pareto-erp-sync-delta`: de 2 em 2 horas, das 08:00 às 00:00 BRT (08, 10, 12,
  14, 16, 18, 20, 22 e 00): sync delta de vendas e estoque;
- `pareto-erp-sync-reconcile`: 02:00 BRT: reconciliação diária dos dois meses
  recentes, incluindo estados terminais.

As execuções usam os endpoints protegidos por `CRON_SECRET` no `pareto-backend`.
O workflow `.github/workflows/erp_sync.yml` permanece para disparo manual
(`workflow_dispatch`) com concorrência serializada.

## Decisão arquitetural do sync

A decisão está fechada:

1. `dev.bat` inicia apenas o ambiente de desenvolvimento e não executa sync;
2. o backend contém a regra de negócio, normalização e reconciliação;
3. os **Azure Container App Jobs** formam o agendador cloud principal, e o
   GitHub Actions (`workflow_dispatch`) oferece o disparo manual oficial;
4. o monitor isolado é somente leitura e mostra a última execução disponível;
5. uma futura tabela `sync_runs` deverá persistir início, fim, contadores e
   falhas, sem transformar auditoria em log técnico.

O monitor não recebe `CRON_SECRET` e não chama o endpoint de reconciliação.
Essa separação evita disparos acidentais, duplicidade de agenda e exposição de
credenciais no computador do usuário.

## Execução manual sem `dev.py`

Há duas opções oficiais:

1. No GitHub Actions, abrir **ERP Sync (Render) > Run workflow** e selecionar
   `reconcile`, `delta` ou `full`.
2. Para a empresa ativa, chamar
   `POST /api/v1/sync/reconcile-recent?lookback_days=60`.

O endpoint por empresa exige a capacidade `sales.sync`, aceita de 7 a 365 dias
e registra `sales.reconciliation_queued` na auditoria. Ele foi criado para ser
consumido futuramente pelo console técnico isolado; não deve voltar ao BAT.

Também permanece disponível o endpoint avançado
`POST /api/v1/sync/resync-range`, que recebe datas explícitas.

## Limites conhecidos

- A rotina detecta mudanças de status em pedidos que continuam existentes no
  ERP. Um pedido fisicamente removido da origem não é marcado automaticamente;
  isso exige uma política de ausência com confirmação em duas varreduras para
  evitar falso positivo.
- Os endpoints respondem `accepted/queued` e executam em background no processo
  atual. Uma evolução futura deve persistir cada execução em `sync_runs`, com
  início, fim, resultado, contadores e erro.
- A trava do GitHub reduz sobreposição de disparos, mas ainda não existe lock
  distribuído no banco para múltiplas instâncias do backend.
- O painel técnico isolado deverá mostrar última reconciliação bem-sucedida,
  duração, vendas corrigidas e falhas; esses dados ainda não são persistidos.

## Arquivos principais

- `.github/workflows/erp_sync.yml`;
- `backend/app/core/sync_engine.py`;
- `backend/app/core/scheduler.py`;
- `backend/app/modules/cron/router.py`;
- `backend/app/modules/sales/sync_router.py`;
- `backend/app/modules/sales/analytics_service.py`;
- `backend/tests/test_sales_sync_reconciliation.py`.

## Validação

- regressão de resumo diário após cancelamento: aprovada;
- normalização de cancelamento, reembolso, devolução e estorno: aprovada;
- reconciliação habilitada por padrão: aprovada;
- cálculo do próximo horário externo: aprovado;
- testes direcionados de vendas e auditoria: aprovados;
- compilação Python, OpenAPI e tipos TypeScript: aprovados.
