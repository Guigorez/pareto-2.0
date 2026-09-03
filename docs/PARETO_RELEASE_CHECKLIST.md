# Pareto — Checklist de finalização

**Atualizado em:** 02/09/2026  
**Escopo:** Pareto Auditor, Log/Guardian, Central Técnica e reconciliação de
vendas.

Este documento é o gate de encerramento das duas tarefas principais. Uma caixa
só deve ser marcada com evidência verificável: commit, execução do CI, revisão
de migration, URL, número de execução ou captura autenticada. O código de
forecasting que está no working tree possui ciclo próprio e não é considerado
concluído por este checklist.

## Estado atual

- [x] Fundação de auditoria persistente e consulta administrativa implementada.
- [x] Instrumentação das principais mutações de tarefas, calendário, financeiro,
      compras, inventário, anúncios, Microsoft, RMA, configuração e administração.
- [x] Correlação por `request_id` e auditoria independente de respostas `403`.
- [x] Observador determinístico do Guardian implementado, sem IA e sem merge,
      deploy ou migration automáticos.
- [x] Workflow periódico do Guardian e workflow de sincronização configurados.
- [x] Central Técnica protegida com health check, probes sintéticos e métricas
      HTTP recentes.
- [x] Monitor visual local separado do frontend, somente leitura e restrito a
      `127.0.0.1`.
- [x] Responsabilidade do sync definida: backend executa, GitHub agenda e o
      monitor apenas observa.
- [x] Testes direcionados do Auditor/Guardian e validação de higiene do diff
      registrados como aprovados nas documentações específicas.
- [ ] Alterações locais revisadas, separadas e commitadas.
- [ ] Branch publicada e CI verde no commit final.
- [ ] Deploy atual confirmado no backend e frontend.
- [ ] Validação autenticada concluída em produção.

## 1. Fechamento do repositório

- [ ] Revisar `git status` e separar alterações de Auditor, Guardian, segurança,
      forecasting e documentação em commits lógicos.
- [ ] Confirmar que nenhum secret, token, DSN privada ou payload sensível foi
      incluído no diff.
- [x] `git diff --check` sem erro de whitespace.
- [ ] Executar no ambiente com dependências:

  ```text
  uv sync --frozen --all-groups
  uv run pytest -q
  npm run api:types
  npm run typecheck
  npm run build
  ```

- [ ] Publicar a branch/PR e aguardar o workflow `CI` verde.
- [ ] Registrar o SHA do commit que foi efetivamente publicado.

## 2. Banco e backend

- [ ] Confirmar no CI a cadeia completa de migrations em SQLite.
- [ ] Confirmar no ambiente alvo a revisão das migrations de organização e
      auditoria:
      `20260829120000_add_organization_access_foundation` e
      `20260829210000_create_audit_events`.
- [ ] Executar ou confirmar `alembic upgrade head` no banco do deploy antes de
      liberar as rotas de auditoria.
- [ ] Confirmar que o seed/backfill de permissões foi aplicado sem remover
      papéis customizados.
- [ ] Testar isolamento entre duas empresas com usuário autenticado.
- [ ] Testar rollback de pelo menos uma mutação por módulo instrumentado.

> O `.venv` local atualmente aponta para um interpretador UV removido. Isso
> impede a validação local completa; o CI deve ser usado até o ambiente ser
> reparado.

## 3. Pareto Auditor

- [ ] Abrir a página administrativa com um usuário autorizado.
- [ ] Confirmar filtros, paginação por `before_id` e consulta por `request_id`.
- [ ] Confirmar que o evento mostra empresa, ator, ação, entidade, horário e
      resultado sem expor payload sensível.
- [ ] Confirmar que um usuário de outra empresa não consegue consultar eventos.
- [ ] Confirmar que alterações de configuração e acessos administrativos geram
      eventos na mesma transação do negócio.
- [ ] Decidir se reembolsos serão ativados. O router está instrumentado, mas
      ainda não está montado em `backend/app/main.py`; não tratar `refund.*`
      como cobertura ativa antes dessa decisão.
- [ ] Migrar ou descontinuar `/members`, `/roles` e `/teams`, pois os modelos
      legados ainda são globais, ou documentar formalmente a compatibilidade.
- [ ] Atribuir `Sistema / Observabilidade` aos perfis necessários e remover o
      alias temporário `Sistema / Auditoria` após validar a migração.

## 4. Log, Guardian e Central Técnica

- [ ] Executar manualmente `.github/workflows/sre_observer.yml` uma vez.
- [ ] Confirmar no artifact o resultado de health, CI e Sentry sem secrets.
- [ ] Confirmar uma execução agendada do Guardian a cada quatro horas.
- [ ] Confirmar abertura/deduplicação da issue `[SRE] Pareto incident inbox`.
- [ ] Confirmar que o Guardian não faz merge, deploy, migration ou encerramento
      automático de erro no Sentry.
- [ ] Abrir `/technical` com usuário autorizado e validar a cobertura exibida.
- [ ] Executar `monitor.bat` no computador principal e validar targets, páginas,
      automações, sparklines e painel de detalhes.
- [ ] Validar usuário sem permissão, empresa diferente e resposta `403`.
- [ ] Configurar retenção e alertas no provedor de logs.

Evoluções posteriores, não necessárias para o primeiro rollout:

- [ ] RUM com LCP, INP, CLS e erros JavaScript.
- [ ] Métricas persistentes por rota/janela.
- [ ] Traces página → API → banco, queries lentas e locks.
- [ ] Correlação entre página, endpoint, `request_id` e `deployment_sha`.
- [ ] SLOs versionados após formar uma linha de base real.

## 5. Reconciliação de vendas

- [ ] Depois do deploy, executar o workflow `ERP Sync (Render)` em modo manual.
- [ ] Confirmar a rotina diária de reconciliação dos últimos dois meses.
- [ ] Verificar uma venda cancelada, reembolsada, devolvida ou estornada no ERP e
      confirmar que o Pareto não a mantém como venda ativa.
- [ ] Confirmar que o header `X-Cron-Secret` não aparece em logs públicos.
- [ ] Registrar duração, resultado e quantidade de registros corrigidos da
      execução.
- [ ] Planejar `sync_runs` e lock distribuído antes de exibir histórico detalhado
      de reconciliação na Central Técnica.

## Critério de encerramento

As duas tarefas podem ser declaradas concluídas quando as caixas de fechamento
do repositório, banco/backend, validação autenticada e execução cloud estiverem
marcadas. RUM, métricas persistentes, traces avançados e `sync_runs` são
evoluções de observabilidade, não bloqueadores do primeiro rollout, salvo se o
objetivo mudar para uma plataforma SRE completa.

## Referências

- `docs/PARETO_AUDIT_SPEC.md`
- `docs/PARETO_TECHNICAL_CONSOLE.md`
- `docs/PARETO_SALES_RECONCILIATION.md`
- `docs/concluidos/SRE_GUARDIAN_HANDOFF.md`
- `.github/workflows/sre_observer.yml`
- `.github/workflows/erp_sync.yml`
