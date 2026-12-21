# Incidente de Indisponibilidade — Cota de Egress (5 GB) no Neon PostgreSQL

- **Data do incidente:** 28/11/2026 (~11:36 BRT / 13:04 BRT)
- **Status do código / deploy no momento:** Verde (CI `07e6274` aprovado, Vercel concluído, Azure `pareto-backend` `/health` respondendo `HTTP 200 OK`)
- **Reset previsto sem custo:** 01/12/2026 às 00:00 UTC (**30/11/2026 às 21:00 BRT**)

---

## 1. Sintoma e Diagnóstico Comprovado

- **Sintoma no frontend (`pareto-2-0.vercel.app`):** telas exibindo *"Erro ao carregar dados — Falha ao conectar com o servidor. Tente atualizar a página."*
- **Telemetria / Sentry ([Issue #84](https://github.com/Guigorez/pareto-2.0/issues/84), grupo `PARETO-BACKEND-A`):**
  ```text
  asyncpg.exceptions.InsufficientResourcesError:
  Your account or project has exceeded the quota. Upgrade your plan to increase limits.
  ```
- **Painel Neon (`console.neon.tech`, projeto `pareto sp`):**
  > `Limit reached — Monthly network transfer allowance used (5 GB). Resets in 2 days.`

### Conclusão
Não houve regressão de código nem queda de servidor Web/API (`/health` continuou respondendo `HTTP 200 OK`). O bloqueio ocorreu porque o plano gratuito do **Neon** tem limite mensal de **5 GB de tráfego de saída (egress)** e suspende conexões até a virada do mês (ou upgrade de plano).

---

## 2. Principais Vetores de Consumo de Tráfego (Egress)

1. **Coluna JSON `Sale.items` carregada integralmente (`SELECT *` via ORM):**
   - Em `backend/app/modules/sales/models.py`, a tabela `sales` mantém a coluna legada `items: str` (`Text`, JSON completo de itens por pedido) junto da tabela normalizada `sale_items`.
   - Consultas com `select(Sale)` em serviços analíticos (`analytics_service.py`, `ads_service.py`, `goals_service.py`, `dre_service.py`) puxam a linha inteira de `Sale` — incluindo `Sale.items` — mesmo quando todos os itens já existem em `sale_items`.
2. **Volume acumulado de sincronizações e reconciliações:**
   - Rotinas automáticas no Azure (`configure_azure_cron.yml`): `pareto-erp-sync-delta` a cada 2h (`08:00–00:00 BRT`) e `pareto-erp-sync-reconcile` diário (`02:00 BRT`, janela `months=2`).
   - Soma extraordinária em 27–28/11/2026 de múltiplos re-syncs históricos e consultas de auditoria de Out/2026.
3. **Topologia inter-nuvem:**
   - O backend roda no **Azure Container Apps (`brazilsouth`)** consultando o **Neon PostgreSQL** pela internet pública; todo payload retornado por `SELECT` consome a cota de 5 GB/mês do Neon.

---

## 3. Plano de Retomada (Quando a Cota Resetar — 30/11 às 21:00 BRT)

### Fase 1 — Validação e Backup Imediato
1. Testar conexão no Neon (`SELECT 1`) e confirmar recuperação das telas autenticadas no frontend + fechamento do alerta no Sentry (`Issue #84`).
2. Gerar um `pg_dump` completo de segurança assim que o endpoint reabrir.

### Fase 2 — Redução de Egress sem Custo (Código e Rotinas)
1. **Evitar transferência inútil de `Sale.items`:**
   - Aplicar `sqlalchemy.orm.defer(Sale.items)` (ou `load_only(...)`) nas queries de `AnalyticsService`, `AdsService`, `GoalsService` e `DREService`, buscando `Sale.items` em query separada **apenas** para os `sale_id`s que não possuírem linhas em `sale_items`.
2. **Revisar rotinas de sync e cache:**
   - Avaliar janela/frequência do job `pareto-erp-sync-reconcile` (`months=2` diário) em `.github/workflows/configure_azure_cron.yml`.
   - Verificar leitura redundante de tabelas auxiliares em endpoints mais acessados do dashboard/Luneta.

### Fase 3 — Opção Estrutural (Caso o Tráfego Continue Próximo de 5 GB/mês)
- Migrar o dump PostgreSQL para provedor/instância sem teto rígido de 5 GB de egress mensal (ou para Postgres co-localizado na mesma região/infra do backend, reduzindo também a latência das queries).
