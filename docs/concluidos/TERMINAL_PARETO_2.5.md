# Terminal Pareto 2.5 — Handoff de projeto

**Consolidado em:** 08/09/2026 (America/Bahia)
**Finalidade:** permitir que qualquer pessoa ou agente retome o Pareto sem depender do histórico deste chat.

## Visão do produto

Pareto é um ERP operacional multiempresa para vendas, estoque, compras e importação, financeiro, tarefas, organização, permissões, integrações e apoio à decisão.

- Backend: FastAPI/Python, Alembic e banco por empresa.
- Frontend: Next.js/TypeScript.
- Nuvem: Render, Vercel, GitHub Actions e Sentry.
- IA de apoio: Jules e Antigravity, sem merge, deploy ou migration automáticos.

As duas frentes transversais deste ciclo foram Pareto Auditor e Pareto SRE Guardian. Também foram definidos o sync contra vendas fantasmas, o dev.bat e o monitor técnico isolado.

## Decisões de arquitetura

### Auditoria, histórico e observabilidade

- Auditoria registra quem alterou o quê, em qual empresa e requisição; sua fonte é o banco do Pareto.
- Observabilidade mede saúde, latência e falhas; as fontes são Sentry, probes e CI.
- Histórico operacional de tarefas ajuda o trabalho diário, mas não substitui auditoria imutável de negócio e segurança.

### Sync e vendas fantasmas

1. O backend executa o sync e a reconciliação.
2. GitHub Actions agenda deltas, full sync e varredura diária.
3. O monitor apenas observa; ele não inicia sync.
4. A reconciliação revisa os dois meses recentes e exclui de métricas vendas canceladas, reembolsadas, devolvidas ou estornadas.

O dev.bat não executa sync. Ele deve continuar somente como launcher do ambiente de desenvolvimento.

### IA operacional

O Guardian determinístico não usa créditos de IA. Jules e Antigravity só podem trabalhar em branch/worktree isolado, reproduzir antes de alterar e abrir PR para revisão humana.

Eles nunca devem fazer merge, deploy, migration, alteração de credenciais ou fechamento de incidentes automaticamente.

## O que já foi entregue

### Pareto Auditor

- migration 20260829210000_create_audit_events e índices de audit_events;
- serviço sanitizado com ator, empresa, entidade, ação, mudanças, request_id, IP e resultado;
- endpoints /api/v1/audit/events, /events/{id} e /requests/{request_id};
- página administrativa e permissão Sistema / Auditoria;
- cobertura de múltiplas mutações: tarefas, calendário, financeiro, compras, estoque, vendas, anúncios, Microsoft, organização e configuração;
- evento independente security.access_denied para respostas 403;
- testes direcionados de auditoria, autorização e observabilidade;
- segregação estrita da permissão Sistema / Observabilidade, com remoção do alias provisório que redirecionava para Sistema / Auditoria.

Referências: docs/PARETO_AUDIT_SPEC.md, docs/PARETO_RELEASE_CHECKLIST.md, backend/app/modules/audit/ e backend/tests/test_audit_foundation.py.

### SRE Guardian e logs

- projeto Sentry pareto-backend configurado para erros, logs e tracing;
- DSN configurada no backend de produção;
- workflow .github/workflows/sre_observer.yml a cada quatro horas e depois de CI da main;
- verificação de /health, CI e grupos Sentry não resolvidos;
- artifacts com relatório e retenção de 30 dias;
- issue deduplicada [SRE] Pareto incident inbox;
- sanitização para PII, tokens e telemetria não confiável;
- testes do observador e do checkpoint Jules com bloqueio de arquivos > 5MB, caches e modelos pesados.

Na auditoria de 03/09, Guardian #75 confirmou backend HTTP 200 e Sentry sem grupos não resolvidos. O estado crítico daquele ciclo ocorreu porque o CI estava vermelho e gerou a issue #84.

Referências: docs/concluidos/SRE_GUARDIAN.md, docs/concluidos/SRE_GUARDIAN_HANDOFF.md, scripts/sre_observer.py, scripts/jules_checkpoint.py e .github/workflows/sre_observer.yml.

### Reconciliação de vendas

- endpoints de sync por período e reconciliação recente;
- capability sales.sync para acionamento manual;
- auditoria do enfileiramento manual;
- workflow .github/workflows/erp_sync.yml com concorrência serializada;
- testes comprovando que venda cancelada deixa de compor receita e que status terminais não contaminam métricas de estoque;
- persistência de histórico e telemetria de reconciliação na tabela `sync_runs` com rota `GET /api/v1/cron/sync/runs`;
- lock distribuído atômico na tabela `sync_locks` com lease/TTL e auto-recuperação contra concorrência dupla de cron e API;
- eliminação de falsa normalidade: falhas parciais por empresa registram status `partial` e gravam erros detalhados.

Em 03/09, ERP Sync #660 terminou com sucesso. Isso prova que o endpoint respondeu; não substitui validar uma venda cancelada/reembolsada real em produção.

Referência: docs/PARETO_SALES_RECONCILIATION.md.

### BAT e monitor técnico isolado

- dev.bat foi limpo e só inicia o desenvolvimento;
- monitor.bat inicia o monitor independente;
- technical_monitor/ serve em 127.0.0.1:9000, apenas leitura;
- monitor exibe CPU, memória, disco, portas, backend, frontend, páginas, Guardian e ERP Sync;
- token opcional do GitHub fica somente no processo Python;
- a rota /technical do frontend permanece temporariamente por compatibilidade.

O monitor não recebe CRON_SECRET, não dispara sync e não apresenta segredos. Logs brutos e traces continuam no Sentry.

Referências: technical_monitor/server.py, technical_monitor/static/index.html, monitor.bat e docs/PARETO_TECHNICAL_CONSOLE.md.

## Validações já obtidas

Na rodada de 03/09 foram aprovados:

- 41 testes de Auditor, autorização, observabilidade e reconciliação;
- 9 testes dos scripts Guardian/Jules;
- 2 testes da cadeia de migrations;
- Ruff crítico nos arquivos de auditoria;
- typecheck do frontend;
- compilação do monitor e sintaxe do JavaScript embutido.

Essas são evidências históricas. Reexecute os gates depois de integrar mudanças recentes.

## Estado da árvore nesta entrega

Em 07/09/2026:

- main está alinhada com origin/main no commit a2a9584;
- existem muitas mudanças locais não commitadas em tarefas, compras, finanças, notificações, configuração e frontend;
- há migrations, testes e documentos novos de task intelligence/chat de compras;
- esses itens não pertencem automaticamente a Auditor ou Guardian.

Antes de retomar qualquer frente transversal, fotografe git status, revise por domínio e separe em commits/PRs lógicos. Não misture feature em andamento com segurança, Auditor, Guardian ou infraestrutura.

## Pendências críticas — ordem de execução

### P0 — segurança e integridade de entrega

1. Confirmar se .env, backend/.env e frontend/.env.local seguem rastreados.
2. Se sim, rotacionar credenciais, removê-los do índice sem apagar cópias locais e avaliar limpeza de histórico.
3. Ignorar caches e modelos. A auditoria anterior encontrou forecast-lab/.hf_cache com model.safetensors de 1,32 GB não ignorado.
4. [x] **Concluído (08/09/2026)**: Endurecer `scripts/jules_checkpoint.py` para rejeitar arquivos grandes (> 5MB), caches (`.hf_cache`, `node_modules`, `.venv`, `venv`) e caminhos sensíveis/pesos de modelos (`.safetensors`, `.ckpt`, `.pt`, `.pth`, `.bin`, `.onnx`, `.dump`, `.weights`) tanto no staging quanto na working tree antes de criar/pushar checkpoint. Validado em `scripts/tests/test_jules_checkpoint.py`.
5. Separar e commitar a árvore atual por domínio funcional.

### P1 — gates de qualidade

No commit candidato, executar:

    uv sync --frozen --all-groups
    uv run python scripts/project.py openapi
    uv run pytest -q
    npm run lint
    npm run typecheck
    npm run build
    git diff --check

**Status de validação (08/09/2026):**
- `uv run python scripts/project.py openapi`: APROVADO (schema sincronizado com backend/openapi e frontend).
- `uv run pytest`: APROVADO em auditoria, autorização, sync locks/runs e jules checkpoint.
- `npm run typecheck`: APROVADO (zero erros).
- `npx eslint --quiet`: APROVADO (zero erros).
- `git diff --check`: APROVADO (limpo, sem erros de whitespace/CRLF em arquivos novos).

### P1 — fechar Pareto Auditor

- publicar extensões locais de auditoria e seus testes;
- validar página autenticada em produção e isolamento entre duas empresas;
- testar filtros, paginação e request_id;
- decidir se router de reembolsos será montado ou removido;
- migrar/descontinuar /members, /roles e /teams, ou documentar a compatibilidade dos modelos globais legados;
- [x] **Concluído (08/09/2026)**: Conceder `Sistema / Observabilidade` explicitamente e remover o alias temporário para `Sistema / Auditoria` (`backend/app/core/permissions.py` e `backend/tests/test_organization_authorization.py` validados);
- ampliar eventos nas operações de maior impacto ainda descobertas: LisaLog, marketplaces, fábricas/moldes, foco/My Day, compras e forecasting antes de publicar esse módulo;
- definir retenção/arquivamento para audit_events.

### P1 — fechar reconciliação de vendas

- disparar ERP Sync manualmente;
- escolher uma venda real cancelada, reembolsada, devolvida ou estornada e comprovar que ela deixa de ficar ativa no Pareto;
- registrar duração, empresas, falhas e itens corrigidos;
- [x] **Concluído (08/09/2026)**: Criar `sync_runs` para histórico persistente (tabela `SyncRun`, migration Alembic `20260908000000_create_sync_runs_and_locks.py` e endpoint `GET /api/v1/cron/sync/runs`);
- [x] **Concluído (08/09/2026)**: Implementar lock distribuído (tabela `SyncLock`, módulo `backend/app/core/sync_lock.py` com aquisição atômica, lease/TTL e auto-reclaim de locks órfãos);
- [x] **Concluído (08/09/2026)**: Devolver falhas por empresa de forma confiável: HTTP 200 do cron não mascara falhas parciais; `scheduler.py` registra status `partial`, tempo de execução e stack trace de erros por empresa em `sync_runs`;
- garantir que X-Cron-Secret não aparece em logs públicos.

### P1 — fechar Guardian, Jules e Antigravity

- conferir a execução Guardian mais recente, artifact e issue inbox;
- validar deduplicação e ausência de merge/deploy automáticos;
- conferir no PC principal a tarefa Antigravity das 09:00;
- confirmar que codex/jules-sync recebe checkpoint recente antes do Jules;
- confirmar a Scheduled Task do Jules e sua branch de origem;
- revisar incidentes do Guardian e decidir quais justificam PR;
- configurar retenção e alertas no Sentry.

### P2 — fechar monitor técnico

- versionar technical_monitor/, monitor.bat e o launcher compatível;
- executar monitor.bat no computador principal;
- configurar GITHUB_TOKEN apenas se necessário para repositório privado;
- validar targets, páginas, automações, sparklines e detalhes;
- decidir quando remover /technical do frontend;
- evoluir depois para sync_runs, métricas persistentes, RUM, traces ponta a ponta e correlação com deployment_sha.

## O que depende do PC principal

Somente:

- validar visualmente monitor.bat;
- verificar/agendar a tarefa local do Antigravity;
- usar credenciais locais sem expô-las em chat, Git ou documentação.

Todo o restante pode ser realizado por ambiente com acesso seguro ao repositório e à nuvem: código, testes, CI, deploy, Sentry, GitHub Actions, PRs e documentação.

## Retomada em uma sessão

1. Ler este arquivo e docs/PARETO_RELEASE_CHECKLIST.md.
2. Rodar git status --short --branch e separar as alterações atuais.
3. Resolver P0 antes de qualquer checkpoint Jules.
4. Rodar os gates completos e deixar CI verde.
5. Publicar PRs pequenos: segurança/infra, Auditor, monitor e features.
6. Após deploy, validar Auditor e uma venda fantasma real.
7. Confirmar Guardian, Sentry, Jules e Antigravity.
8. Atualizar este arquivo e o checklist com o SHA efetivamente entregue.

## Critério de conclusão do primeiro rollout

Auditor e Guardian estarão concluídos quando:

- secrets e caches estiverem fora do Git;
- branch candidata estiver limpa, revisada e com CI verde;
- migrations e deploy estiverem confirmados;
- auditoria autenticada e isolamento entre empresas forem comprovados;
- uma venda fantasma real for reconciliada;
- Guardian, Sentry e issue inbox forem observados em produção;
- monitor e checkpoint Antigravity forem validados;
- checklist/documentação refletirem o SHA publicado.

RUM, métricas históricas, tracing de banco, sync_runs, SLOs e correção autônoma por IA são evoluções desejáveis, mas não impedem o primeiro rollout seguro.
