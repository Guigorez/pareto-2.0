# Pareto — Central Técnica

**Criado em:** 1º de setembro de 2026  
**Estado:** monitor local isolado implementado; a rota autenticada do frontend
permanece temporariamente como superfície administrativa compatível. Telemetria
sintética e agregados HTTP recentes estão ativos. RUM/Sentry continuam fora do
frontend.

## Objetivo

A Central Técnica é uma superfície administrativa isolada do fluxo operacional
do Pareto. Ela usa a linguagem visual de um monitor de atividades: indicadores
compactos, histórico em sparklines, uma lista densa de páginas e um painel de
detalhes para a linha selecionada.

A entrega canônica para o computador principal agora é
`technical_monitor/`, iniciada por `monitor.bat`. Ela não compartilha runtime,
bundle, autenticação ou estado com o frontend operacional. A rota `/technical`
continua disponível durante a transição, mas não é mais a única entrega do
monitor.

Auditoria e observabilidade continuam sendo conceitos separados:

- **Auditoria:** quem realizou uma ação de negócio, o que mudou e em qual
  contexto;
- **Central Técnica:** disponibilidade, desempenho, erros, traces e saúde da
  aplicação;
- **SRE Guardian:** observação determinística em produção e abertura de uma
  caixa de incidente deduplicada no GitHub.

## Implementado

- aplicativo local independente em `technical_monitor/`, servido somente em
  `127.0.0.1:9000`;
- launcher dedicado `monitor.bat`, sem recolocar ferramentas no `dev.bat`;
- visual denso inspirado em monitor de processos, com targets, páginas,
  automações, sparklines e painel de detalhes;
- métricas reais de CPU, memória e disco do computador principal;
- probes reais do backend, frontend e páginas de produção, sem valores
  demonstrativos;
- leitura opcional das últimas execuções do Guardian e ERP Sync pelo GitHub;
- decisão do sync exibida no painel: backend executa, GitHub agenda e o monitor
  apenas observa;
- rota protegida `/technical`;
- shell escuro próprio, sem sidebar, header ou barra de foco do ERP;
- entrada `Central Técnica` em Administração e na árvore canônica de navegação;
- acesso visível apenas para superusuários ou usuários com
  `Sistema / Observabilidade`;
- compatibilidade temporária com `Sistema / Auditoria`, para não interromper o
  acesso de administradores existentes durante a migração;
- health check real do backend em `/api/v1/health`;
- verificação HTTP sintética das páginas cadastradas na navegação canônica;
- no máximo quatro verificações simultâneas;
- interrupção do corpo da resposta depois dos cabeçalhos para reduzir carga;
- timeout de oito segundos por rota;
- atualização manual, a cada minuto ou a cada cinco minutos;
- classificação explícita em saudável, atenção, crítico e sem amostra;
- histórico de até 24 amostras por página na sessão atual;
- mediana, p95, taxa de falha, status HTTP e horário da última leitura;
- pesquisa, filtros e painel de detalhe por página;
- coletor HTTP do backend limitado a uma janela de 15 minutos, 60 amostras por
  endpoint e 200 chaves em memória;
- endpoint protegido `/api/v1/observability/overview`, filtrado pela empresa
  ativa e sem persistir payloads;
- tabela de endpoints do servidor com amostras retidas, p50, p95, 4xx, 5xx e
  último status;
- nenhuma credencial ou token do Sentry enviado ao navegador.

## Semântica atual das métricas

O valor exibido como `TTFB sintético` é o tempo, medido no navegador da Central
Técnica, entre o início da requisição e o recebimento dos cabeçalhos da página.
Ele detecta indisponibilidade, erro HTTP e regressões grosseiras do servidor,
mas não mede a experiência completa do usuário.

Limites iniciais:

- saudável: resposta bem-sucedida abaixo de 1,2 segundo;
- atenção: resposta bem-sucedida entre 1,2 e 2,5 segundos;
- crítico: falha HTTP/rede ou resposta a partir de 2,5 segundos.

Esses limites são parâmetros do frontend nesta primeira versão e deverão ser
substituídos por SLOs versionados quando houver histórico real suficiente.

O bloco **Servidor — rotas agregadas** usa uma segunda fonte: o middleware HTTP
do backend registra somente método, rota normalizada, status e duração. A
resposta é filtrada pela empresa ativa, expira em aproximadamente 15 minutos e
fica apenas na memória do processo. Como cada rota retém no máximo 60 itens, os
campos `samples`, `sampled_requests` e `sampled_errors` significam amostras
retidas, não volume exato de tráfego. `errors` significa respostas 5xx;
respostas 4xx aparecem separadas como `client_errors`. Portanto, esses dados
são úteis para investigação imediata, mas não são um histórico de produção.

## O que ainda não está sendo medido

- LCP, INP e CLS de usuários reais;
- erros JavaScript agregados por página;
- volume exato e completo de acessos por rota;
- impacto por usuário ou organização;
- traces frontend → API → banco;
- queries lentas e locks associados a uma página;
- histórico persistente compartilhado entre administradores;
- deploy que introduziu uma regressão.

Quando o endpoint protegido do servidor responde, a interface identifica a
cobertura como `2/3 fontes`: HTTP sintético e API agregada ativos, Sentry
operado pelo Guardian e RUM ainda pendente. Se o endpoint ainda não estiver
publicado ou autorizado, o painel volta honestamente para `1/3 fontes`. Nenhum
número demonstrativo é apresentado como dado de produção.

## Segurança e isolamento

`technical_monitor/server.py` escuta exclusivamente em `127.0.0.1`. As
consultas ao GitHub são feitas no processo Python e o token opcional nunca é
enviado ao navegador. O painel é somente leitura: não recebe `CRON_SECRET`, não
chama endpoints de mutação e não inicia reconciliações. A ação manual abre o
workflow oficial do GitHub.

`MainLayoutWrapper` não monta o shell operacional na rota `/technical`. A tela
continua dentro dos provedores de autenticação e empresa, mas possui sua própria
estrutura visual. O frontend também bloqueia usuários sem a permissão de
observabilidade, mantendo o alias de auditoria apenas durante a migração.

Esse bloqueio melhora a experiência e o endpoint agregado repete a autorização
no backend, exigindo `Sistema / Observabilidade` e a empresa ativa. Durante a
migração, `Sistema / Auditoria` funciona apenas como alias de compatibilidade;
ele não é o contrato permanente. A agregação não guarda payloads, query
strings, headers, identidades ou IDs brutos; rotas dinâmicas são normalizadas
quando o template da rota está disponível. Não é permitido expor
`SENTRY_AUTH_TOKEN`, DSN privada, secrets do Render ou dados brutos sensíveis no
bundle do Next.js.

## Próximas etapas recomendadas

1. Atribuir `Sistema / Observabilidade` aos perfis que devem acessar a Central
   Técnica e remover o alias legado depois de confirmar a migração.
2. Adicionar RUM frontend com amostragem, sanitização de URLs e remoção de PII.
3. Substituir a janela process-local por agregados persistentes por rota e
   janela de tempo; nunca armazenar payloads, parâmetros sensíveis ou corpos de
   resposta como métrica.
4. Consultar o Sentry exclusivamente pelo backend ou por um pipeline de
   ingestão, usando token somente leitura.
5. Correlacionar página, endpoint, query, `request_id` e `deployment_sha`.
6. Definir SLOs e alertas somente após formar uma linha de base real.
7. Integrar a reconciliação de vendas ao console somente depois de existir uma
   execução persistida (`sync_runs`), exibindo status, duração, registros
   corrigidos e falhas sem transformar a auditoria em log técnico.

## Arquivos principais

- `technical_monitor/server.py`;
- `technical_monitor/static/index.html`;
- `monitor.bat`;
- `bios_web.py` (atalho de compatibilidade);
- `frontend/src/app/technical/page.tsx`;
- `frontend/src/components/modules/technical/TechnicalConsole.tsx`;
- `frontend/src/components/layout/MainLayoutWrapper.tsx`;
- `frontend/src/config/navigation.ts`;
- `backend/app/main.py`;
- `backend/app/modules/observability/metrics.py`;
- `backend/app/modules/observability/router.py`;
- `backend/app/modules/observability/schemas.py`;
- `backend/tests/test_observability_metrics.py`;
- `docs/PARETO_TECHNICAL_CONSOLE.md`.

## Validações da entrega

O checklist consolidado de release e validação cloud está em
`docs/PARETO_RELEASE_CHECKLIST.md`.

- `npm run typecheck`: aprovado;
- ESLint direcionado aos arquivos alterados: aprovado;
- `git diff --check` dos arquivos da Central Técnica: aprovado;
- `backend/app/modules/observability` e `backend/app/main.py`: compilação
  Python aprovada;
- smoke test do coletor (isolamento por empresa, p50/p95, erros e expiração):
  aprovado;
- rota `/technical` presente nos tipos e manifestos gerados pelo Next;
- build chegou à geração do bundle da rota e parou apenas porque o ambiente sem
  rede não conseguiu baixar Geist/Geist Mono do Google Fonts;
- na primeira rodada, o pytest direcionado não pôde ser executado porque o
  `.venv` aponta para um interpretador UV removido; a suíte permanece registrada
  em `backend/tests` para execução no PC principal/CI e foi posteriormente
  executada com o runtime Python alternativo;
- inspeção autenticada local ficou bloqueada por chaves locais incompatíveis do
  Clerk; a rota não foi tornada pública como atalho de teste.

### Atualização de 02/09/2026

- Os nove testes automatizados dos scripts do Guardian/Jules passaram.
- A validação direcionada conjunta do Auditor, autorização e observabilidade
  passou com 35 testes, sem alterar a Central Técnica.
- O workflow de CI passou a executar essa matriz automaticamente, junto dos
  testes dos scripts do Guardian/Jules.
- A indisponibilidade do `.venv` continua registrada como limitação do ambiente,
  mas os testes direcionados foram executados com o runtime Python alternativo
  que possui as dependências do backend.
- Permanecem pendentes RUM, métricas persistentes, correlação com deploy/query,
  retenção/alertas no provedor e validação visual autenticada no ambiente
  principal.
- O monitor local independente foi criado sem dependências JavaScript ou
  servidor externo. Ele mantém histórico curto somente na sessão do navegador
  e pode ser validado com `monitor.bat` no computador principal.

## Execução do monitor isolado

```text
monitor.bat
```

Opções:

```text
monitor.bat --no-browser
monitor.bat --port 9100
monitor.bat --check
```

Configurações opcionais do processo:

- `PARETO_BACKEND_URL`;
- `PARETO_FRONTEND_URL`;
- `GITHUB_REPOSITORY`;
- `GITHUB_TOKEN`, necessário apenas se o repositório não puder ser consultado
  anonimamente.

Nenhum desses valores é persistido ou devolvido ao browser. O snapshot informa
somente se o token do GitHub está configurado.
