# Pareto 2.0 — Estudo técnico ponta a ponta

**Data da revisão:** 30/08/2026
**Escopo:** monorepo completo, backend, frontend, banco, integrações, testes, CI/CD, documentação e opções de hospedagem.
**Objetivo:** registrar o funcionamento atual, os principais riscos e as mudanças recomendadas antes de novas expansões.

> Nota de atualização — 30/08/2026: este documento preserva o diagnóstico
> técnico original. Os resultados de CI e contrato citados na seção 12 foram
> complementados pelo adendo ao final daquela seção; recomendações de segurança,
> tenancy, armazenamento e arquitetura continuam sendo roadmap, não tarefas
> concluídas nesta rodada.

> Este documento descreve o estado encontrado no worktree durante a revisão. O repositório já continha alterações modificadas e arquivos não rastreados; nenhuma dessas alterações foi incorporada, revertida ou reorganizada durante a análise.

## 1. Resumo executivo

O Pareto é um sistema interno de gestão comercial e operacional com quatro características centrais:

1. um painel web em Next.js/React/TypeScript;
2. uma API FastAPI em Python;
3. dados operacionais e financeiros em PostgreSQL;
4. sincronização com ERP SQL Server, marketplaces, Microsoft, WhatsApp e serviços de IA.

A escolha das linguagens é adequada. Não há justificativa atual para uma reescrita em Rust, Go ou Node.js. Os maiores riscos estão na consistência arquitetural e de segurança:

- isolamento entre empresas ainda depende de disciplina de consulta e mistura dois modelos de tenancy;
- autenticação, autorização antiga e nova matriz de capacidades coexistem;
- vários endpoints de escrita exigem apenas autenticação/pertencimento à empresa;
- o startup ainda tenta criar e alterar banco automaticamente;
- arquivos são gravados no filesystem efêmero do serviço;
- o OpenAPI versionado está atrasado em relação às rotas do código;
- jobs longos, sincronizações e IA ainda são acionados por requisições HTTP;
- há duplicação de infraestrutura de banco e módulos legados.

### Decisão recomendada em uma frase

Manter Python, FastAPI, TypeScript, React, PostgreSQL e Clerk; consolidar banco, tenancy, autorização, transações e contratos; mover o backend para uma hospedagem persistente coberta pelo GitHub Student Pack; e criar um agente local para o ERP.

## 2. Mapa da solução

```text
Usuário
  ↓
Clerk / JWT
  ↓
Next.js + React + TanStack Query + Axios
  ↓  Authorization, X-Company-Slug, X-User-Email
FastAPI /api/v1
  ↓
CompanyMiddleware + RequestContextMiddleware
  ↓
Autorização antiga + organização/capabilities
  ↓
Serviços de domínio
  ├── PostgreSQL público e schemas por empresa
  ├── ERP SQL Server via pymssql/Polars
  ├── marketplaces e arquivos
  ├── Microsoft Graph
  ├── WhatsApp/Evolution API
  └── Guilhermina/Nala/IA
```

O frontend não acessa o banco diretamente. O contrato previsto em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) é backend → OpenAPI → tipos gerados → frontend.

## 3. Estrutura do repositório

### Raiz

- `backend/`: API FastAPI, modelos SQLModel, serviços, migrations e testes.
- `frontend/`: aplicação Next.js/React.
- `ads_agent/`: agente/documentação antiga de anúncios; não é o fluxo principal atual.
- `scripts/`: comandos de setup, lint, testes, migrações, OpenAPI, typecheck e build.
- `docs/`: arquitetura, segurança, foco, organização, permissões e auditoria.
- `.github/workflows/`: pipeline de CI.
- `docker-compose.yml`: PostgreSQL e Evolution API para desenvolvimento/infra local.
- `openapi.json`: contrato versionado usado para gerar tipos do frontend.

### Backend

O ponto de entrada é `backend/app/main.py`. O lifespan inicializa o banco, registra middlewares e inclui os routers `/api/v1`.

Módulos principais:

| Módulo | Responsabilidade |
|---|---|
| `core` | configuração, banco, autenticação, contexto, permissões, empresa e infraestrutura |
| `auth` | usuários internos, empresas, membros, equipes e papéis legados |
| `organization` | funções, capabilities, responsabilidades, cobertura e acesso efetivo |
| `audit` | trilha de auditoria técnica e de negócio |
| `sales` | vendas ERP, analytics, anúncios, metas, margem e SOP |
| `finance` | lançamentos, DRE, marketplaces, LisaLog e boletos |
| `purchase` | importações, pedidos, custos, fábricas, documentos e etiquetas |
| `inventory` | estoque, custos, perfis de produto e análises |
| `tasks` | tarefas, Kanban, calendário, foco e planejamento diário |
| `integrations/microsoft` | OAuth Microsoft, calendário e reuniões Teams |
| `mercado_livre` | OAuth e integração com Mercado Livre |
| `guilhermina` / `nala` | insights, análises, planejamento e automações de IA |
| `rma` / `refunds` | assistência, devoluções e reembolsos |
| `reports` | exportações de operações e documentos Excel |
| `notifications` / `home` / `search` | notificações, dashboard inicial e busca global |
| `cron` | sincronizações e rotinas agendadas |

## 4. Fluxos ponta a ponta

### 4.1 Autenticação e seleção de empresa

1. O Clerk autentica o usuário no navegador.
2. `frontend/src/middleware.ts` protege as páginas, mas não executa RBAC completo.
3. `UserContext` consulta `/members/me` e `/auth/me/companies`.
4. A empresa ativa é enviada pelo cookie `pareto_company_slug` como `X-Company-Slug`.
5. O backend valida o JWT, localiza o usuário interno e escolhe a empresa autorizada.
6. O request recebe `request.state.user`, `request.state.company` e o contexto de empresa.
7. Os routers consultam serviços com sessão pública ou tenant.

Pontos importantes:

- o Clerk deve ser a fonte da identidade, principalmente o claim `sub`;
- o backend é a fonte da autorização;
- a empresa não pode ser considerada autorizada apenas porque veio do cookie/header;
- caches de usuário/empresa duram aproximadamente 60 segundos, portanto revogações podem demorar a surtir efeito.

### 4.2 Sincronização de vendas e estoque

1. Um endpoint ou cron dispara a sincronização.
2. O serviço calcula uma janela incremental, normalmente os últimos dias e o dia seguinte.
3. O backend consulta o SQL Server do ERP.
4. A consulta traz pedidos, itens, cliente, origem, nota, custos e dados de marketplace.
5. O resultado é normalizado e gravado em `sales` e `sale_items`.
6. Custos de `ProductProfile` e overrides são aplicados.
7. Resumos diários e snapshots de estoque são atualizados.
8. Analytics e DRE usam os dados locais, evitando consultar o ERP em cada tela.

O fluxo é funcional, mas hoje a nuvem guarda credenciais ERP e acessa o SQL Server diretamente. A recomendação é mover a leitura para um agente local.

### 4.3 Financeiro e DRE

O financeiro combina:

- lançamentos manuais e recorrentes;
- categorias e subcategorias de DRE;
- vendas e custo de mercadoria;
- comissões, fretes, impostos e anúncios;
- arquivos de marketplace;
- linhas classificadas do LisaLog;
- boletos extraídos de PDF/OCR.

O DRE possui regras de fallback para valores consolidados e estimados. A maior atenção necessária é garantir que todos os cálculos monetários utilizem `Decimal`, regras de arredondamento explícitas e testes de regressão de negócio.

### 4.4 Compras e importação

O fluxo de compras contempla:

1. pedido/container;
2. operação de importação;
3. itens e variantes;
4. NCM, impostos e custos de nacionalização;
5. cálculo de custo definitivo e unitário;
6. documentos e notas;
7. sincronização com a matriz SOP;
8. etiquetas e identificação de pedidos.

Há um bom encapsulamento da matemática em `purchase/math_logic.py`, mas existem cálculos com `float`, commits distribuídos por serviços/routers e uploads ainda dependentes do disco local.

### 4.5 Tarefas, foco e calendário

O domínio de trabalho inclui:

- tarefas gerais, de equipe e pessoais;
- assignees normalizados e JSON legado;
- atividades e histórico;
- Kanban, calendário e planos diários;
- sessão ativa de foco;
- critérios, evidências e bloqueios;
- sugestões da Guilhermina.

A regra atual documentada é que tarefas compartilhadas gerais/de equipe podem ser visualizadas por membros autenticados da empresa; tarefas pessoais/privadas ficam restritas ao proprietário. Há um teste antigo que espera visibilidade restrita à equipe e conflita com a especificação e com o teste de controle de acesso atual.

### 4.6 IA, WhatsApp e integrações

As rotas de IA executam análises de vendas, compras, SOP e operação. Parte do resultado é armazenada em cache e parte é calculada sob demanda.

Riscos operacionais:

- `force_refresh` pode disparar trabalho caro repetidamente;
- alguns jobs fazem processamento longo dentro da requisição;
- há endpoint de relatório diário para todas as empresas sem a mesma proteção do cron principal;
- o fluxo de anúncios pode enviar WhatsApp e aceitar conteúdo fornecido pelo chamador;
- OAuth Microsoft/Mercado Livre precisa amarrar estado, usuário e empresa de forma criptográfica.

## 5. Banco e multiempresa

### Estado atual

O projeto mistura:

1. tabelas públicas com `company_id`;
2. schemas separados por empresa;
3. modelos que só fazem sentido dentro do schema tenant;
4. serviços que alternam entre `get_async_session`, `get_tenant_session` e sessões síncronas.

Essa arquitetura é possível, mas aumenta a superfície de erro. Cada novo endpoint precisa saber simultaneamente:

- qual sessão usar;
- se deve filtrar `company_id`;
- se a tabela está no schema público ou tenant;
- se o relacionamento atravessa schemas;
- qual migration precisa ser aplicada em cada empresa.

### Recomendação

Migrar gradualmente para:

- schema compartilhado;
- `company_id` obrigatório nas entidades de negócio;
- foreign keys e índices compostos por empresa;
- PostgreSQL Row-Level Security para defesa adicional;
- uma única fábrica de sessão;
- uma única política de transação.

Não faria essa migração em um único pull request. Primeiro criaria testes de isolamento, depois migraria módulos um a um.

## 6. Segurança e autorização

### Prioridade alta

#### Identidade via header

Em `backend/app/core/auth_middleware.py`, existe fallback para `X-User-Email` quando o token não possui e-mail. Como o frontend envia esse header, a identidade deve ser obtida exclusivamente de claims confiáveis do JWT, preferencialmente `sub`, e o e-mail deve ser apenas atributo sincronizado.

Também é recomendável validar `issuer` e `audience`, não somente assinatura e algoritmo.

#### Exportação de relatórios

`backend/app/modules/reports/router.py` carrega operação por ID sem aplicar explicitamente o filtro de empresa. Esse tipo de endpoint pode gerar um IDOR entre empresas e deve usar a dependência de contexto da empresa, além de verificar ownership/tenant na operação e fábrica.

#### Administração de empresas

As rotas administrativas de empresas precisam de autorização explícita. Estar autenticado e possuir uma empresa ativa não deve permitir criar empresas ou vincular usuários.

#### RBAC incompleto

A matriz nova de capabilities está implementada de forma efetiva principalmente para `tasks.create` e `tasks.edit`. Muitos endpoints financeiros, de estoque, compras, integrações e IA ainda dependem apenas de autenticação e pertencimento à empresa.

A política deve ser centralizada e aplicada também no backend, não apenas na sidebar do frontend.

#### OAuth

Os callbacks Microsoft e Mercado Livre precisam:

- `state` assinado e não reutilizável;
- nonce/PKCE quando aplicável;
- vínculo com usuário e empresa que iniciaram o fluxo;
- rejeição de `company_id` arbitrário vindo da URL;
- mensagens de erro sem vazar detalhes internos.

#### Arquivos e segredos

- tokens Microsoft/Mercado Livre e credenciais ERP não devem ficar em texto puro;
- downloads precisam validar `resolve()`, basename e pertencimento ao tenant;
- uploads devem usar object storage privado, URLs assinadas e MIME/tamanho permitidos;
- nenhuma credencial deve aparecer em logs, snapshots ou mensagens de IA.

### Auditoria

O serviço de auditoria está bem direcionado: sanitiza segredos, limita profundidade/tamanho e não faz commit próprio. O próximo passo é garantir que toda mutação relevante escreva negócio e auditoria na mesma transação.

## 7. Padronização recomendada

### Backend

1. Manter Python 3.12 ou 3.13 fixado no deploy; evitar `>=3.11` sem limite superior.
2. Usar SQLAlchemy 2 como padrão de persistência em código novo.
3. Manter SQLModel temporariamente nos módulos existentes, com migração gradual.
4. Eliminar a duplicação entre `core/database.py` e `core/dependencies.py`.
5. Usar Alembic como única fonte de alteração de schema.
6. Proibir `commit()` dentro de serviços de domínio.
7. Usar `Decimal` em valores financeiros.
8. Usar UTC com timezone em todos os timestamps.
9. Padronizar erros HTTP e códigos de domínio.
10. Criar uma dependência única para autorização por capability.
11. Usar Polars em grandes transformações; reduzir Pandas progressivamente.
12. Remover dependências pesadas não utilizadas depois de validar imports dinâmicos, especialmente `scipy`, `statsmodels` e `patsy`.

### Frontend

1. Manter TypeScript, React e TanStack Query.
2. Gerar e verificar os tipos a partir do OpenAPI em todo CI.
3. Padronizar Recharts para gráficos.
4. Padronizar Lucide para ícones.
5. Remover dependências duplicadas ou não usadas.
6. Centralizar tratamento de erro, loading, retry e invalidação de cache.
7. Remover papel `admin` fixo do `UserContext`.
8. Usar o frontend apenas como filtro de UX; toda segurança deve permanecer no backend.

## 8. Linguagens: decisão explícita

### Python

**Manter.** O sistema é dominado por integração, I/O, SQL, PDFs, Excel, Polars, analytics e IA. Python oferece o ecossistema mais produtivo para esse conjunto.

### Rust

**Não reescrever o sistema.** Só seria justificável em um worker isolado depois de profiling demonstrar gargalo de CPU ou memória que não possa ser resolvido com SQL, Polars, cache ou processamento assíncrono.

### Go

Pode ser interessante para um agente local Windows distribuído como único binário, mas eu começaria com Python para reaproveitar a lógica do ERP. A troca só vale depois de estabilizar o protocolo do agente.

### TypeScript/React

**Manter.** A equipe e o código já estão concentrados nessa stack.

### Next.js

Manteria no curto prazo. O frontend usa o Next principalmente como shell de aplicação autenticada e chama uma API externa. No médio prazo, avaliaria Vite + React Router para gerar uma SPA estática e reduzir dependência de uma plataforma específica.

## 9. Hospedagem e custos

### Render

Eu não usaria o free tier do Render como produção principal. Serviços gratuitos hibernam após inatividade, podem levar cerca de um minuto para voltar, perdem filesystem local e o PostgreSQL gratuito expira após 30 dias. A documentação do Render recomenda o free tier para testes e projetos hobby, não produção: [Render Free](https://render.com/docs/free).

### Vercel

O Hobby é tecnicamente confortável para Next.js, mas os termos atuais restringem o plano a uso pessoal/não comercial: [Vercel Hobby](https://vercel.com/docs/plans/hobby). Para um sistema usado pela empresa, eu não basearia produção nesse plano.

### GitHub Student Developer Pack

Os benefícios mais úteis para este projeto são:

- Heroku: crédito de US$ 13/mês por 24 meses;
- Clerk Pro enquanto estudante;
- GitHub Pro e Codespaces;
- GitHub Actions com 3.000 minutos/mês no plano Pro;
- Datadog Pro por dois anos;
- Azure for Students com US$ 100 por 12 meses, sem cartão.

Fontes: [GitHub Student Developer Pack](https://education.github.com/pack?from_blog=true), [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) e [Azure for Students](https://learn.microsoft.com/pt-br/azure/education-hub/about-azure-for-students).

### Arquitetura econômica recomendada

Para produção interna, sujeita à confirmação dos termos específicos do benefício Heroku:

```text
Frontend       → SPA estática em Cloudflare Pages ou equivalente
API            → Heroku Basic, US$ 7/mês
PostgreSQL     → Heroku Essential-0, US$ 5/mês e 1 GB
Arquivos       → Cloudflare R2, faixa gratuita de 10 GB
Autenticação   → Clerk Pro Student
CI/CD          → GitHub Actions
Observabilidade→ Sentry; Datadog somente se necessário
ERP            → Agente local dentro da rede da empresa
WhatsApp       → Evolution API em máquina persistente/local
```

O backend e o banco somariam aproximadamente US$ 12/mês, dentro do crédito Heroku de US$ 13. O PostgreSQL Essential-0 é limitado a 1 GB, então o tamanho real dos dados deve ser monitorado desde o início. [Preços Heroku](https://www.heroku.com/pricing/).

### Arquivos

O filesystem de qualquer serviço gratuito/efêmero não deve ser usado como armazenamento definitivo. O R2 oferece faixa gratuita mensal de 10 GB de armazenamento, 1 milhão de operações de escrita, 10 milhões de leituras e egress sem cobrança: [Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/).

Buckets devem ser privados, com chaves por empresa e URLs temporárias.

### Appwrite e Azure

Appwrite Education é tecnicamente atraente para hospedar Next.js, mas a página oficial proíbe uso comercial. Azure for Students também deve ser tratado como ambiente acadêmico/staging e crédito temporário, não como dependência permanente de produção. [Appwrite Education](https://appwrite.io/education).

## 10. Mudança arquitetural mais importante: agente local do ERP

O fluxo recomendado é:

```text
SQL Server interno
        ↓ conexão local
Agente Pareto local
        ↓ HTTPS, token de máquina, lotes idempotentes
API Pareto na nuvem
        ↓
PostgreSQL
```

O agente deve:

- rodar como serviço no Windows;
- ler o ERP sem expor SQL Server à internet;
- enviar somente os dados necessários;
- suportar retry e fila local;
- registrar cursor/última sincronização;
- ser idempotente;
- ter logs sem credenciais;
- permitir sincronização manual e agendada.

Além de segurança, isso reduz o impacto de cold start, timeout e limite de memória do host gratuito.

## 11. Jobs, IA e sincronizações

Não manteria sincronizações, relatórios e IA pesados presos a uma requisição HTTP.

O padrão recomendado é:

1. endpoint cria um `job` com parâmetros validados;
2. worker executa o job;
3. job grava `pending`, `running`, `succeeded` ou `failed`;
4. frontend acompanha status;
5. retry usa backoff e idempotency key;
6. limites por empresa evitam abuso e custos inesperados.

Enquanto o volume for pequeno, o worker pode ser o agente local ou um processo agendado. Não adicionaria Redis/Celery imediatamente; isso criaria mais um serviço e custo antes de existir necessidade comprovada.

## 12. Qualidade e CI

### Verificações executadas

- Ruff focado em erros bloqueantes: passou.
- `compileall`: passou.
- Testes focados de auditoria, acesso e organização: 15 passaram.
- Typecheck do frontend: passou.
- Suite completa: 34 passaram, 2 falharam e 3 tiveram erro ambiental de permissão no diretório temporário.
- Lint do frontend: não concluiu; ficou sem saída e foi interrompido.
- Verificação do OpenAPI: falhou porque `openapi.json` está desatualizado.

### Atualização posterior da validação

Após esta revisão inicial, foram concluídas as correções e validações específicas
das tarefas de auditoria e observabilidade:

- `npm run lint` do frontend passou com 0 erros e 504 warnings dentro do limite
  configurado; `npm run typecheck` também passou.
- `openapi.json` e `frontend/src/generated/api-schema.d.ts` foram regenerados e
  verificados com saída estável.
- A validação focada de auditoria, autorização, migrations, inventário,
  anúncios e compras passou com 22 testes.
- O CI #19 e o `Pareto SRE Observer #9` terminaram com sucesso e estado
  `healthy`.
- A falha de `tests/test_sop_finance.py` em `total_import_cash` permanece
  separada desta rodada e precisa de revisão própria antes de considerar a
  suíte completa verde.

### Falhas de negócio identificadas

1. `test_sop_finance`: esperado `1214,50`, calculado `1377,84` em `total_import_cash`.
2. `test_work_management_persistence`: espera visibilidade restrita à equipe, em conflito com a especificação atual que permite tarefas compartilhadas a membros da empresa.

### Melhorias de CI

- fazer o CI falhar se o OpenAPI gerado diferir do versionado;
- executar migrations em um banco limpo real antes dos testes;
- incluir testes de isolamento entre duas empresas;
- incluir testes de cada endpoint administrativo sem permissão;
- incluir teste de path traversal em arquivos;
- incluir testes de OAuth com `state` inválido/reutilizado;
- fixar limites de memória nos testes para detectar jobs pesados;
- usar `knip`/auditoria de dependências;
- manter warnings sob controle, especialmente de Pydantic e datetime.

## 13. Módulos e código legado

Há sinais de evolução paralela que devem ser limpos com cuidado:

- `core/database.py` e `core/dependencies.py` duplicam responsabilidades;
- `ai_agent` antigo parece referenciar caminhos que não existem mais;
- `refunds/router.py` existe mas não está incluído no `main.py`;
- `sales/margin_router.py` existe mas não está incluído no `main.py`;
- `openapi.json` não contém todas as rotas atualmente registradas;
- documentação de `ads_agent` não representa exatamente o fluxo ativo em `sales/ads_agent` e `guilhermina`.

Antes de remover algo, confirmar uso externo, jobs, scripts e links do frontend. Depois, marcar claramente módulos ativos, experimentais e descontinuados.

## 14. Roadmap recomendado

### Fase 0 — Segurança imediata

- retirar identidade por `X-User-Email`;
- validar issuer/audience do JWT;
- proteger relatórios por empresa;
- proteger administração de empresas;
- fechar callbacks OAuth;
- validar downloads/uploads;
- bloquear cron/IA/WhatsApp por capability;
- remover segredos de caches e logs.

### Fase 1 — Consistência interna

- escolher uma fábrica de sessão;
- definir unidade de trabalho e commits;
- tornar Alembic obrigatório;
- atualizar OpenAPI e tipos;
- resolver divergências de testes de SOP/tarefas;
- remover imports e dependências sem uso.

### Fase 2 — Tenancy e arquivos

- criar testes de isolamento;
- padronizar `company_id`;
- migrar arquivos para object storage;
- criptografar credenciais de integração;
- adicionar índices e constraints por empresa.

### Fase 3 — Operação

- criar agente local ERP;
- transformar sincronizações em jobs idempotentes;
- adicionar status/retry/observabilidade;
- mover Evolution API para ambiente persistente;
- configurar backup lógico diário do PostgreSQL.

### Fase 4 — Hospedagem

- subir ambiente de staging;
- validar API e migrations em Heroku;
- medir RAM, tempo de sincronização e tamanho do banco;
- migrar produção somente após teste de restauração;
- decidir entre Next hospedado ou SPA estática.

### Fase 5 — Performance

- medir endpoints lentos e queries;
- reduzir imports pesados e memória;
- adicionar cache de leitura com invalidação clara;
- somente então considerar worker em Go/Rust.

## 15. Conclusão

Eu não faria uma reescrita geral. O Pareto já tem uma combinação de tecnologias coerente e bastante funcional.

Eu mudaria:

- Render free para uma hospedagem persistente aproveitando o crédito estudantil;
- armazenamento local para object storage;
- conexão direta nuvem → ERP para agente local;
- tenancy misto para um modelo mais uniforme;
- commits espalhados para unidade de trabalho;
- autorização espalhada para capability centralizada;
- Next.js para Vite apenas se isso resolver a restrição comercial da hospedagem;
- dependências duplicadas e pesadas após auditoria.

Eu não mudaria:

- Python para Rust;
- PostgreSQL para MongoDB;
- Clerk neste momento;
- React/TypeScript;
- a lógica de negócio antes de resolver segurança, contratos e testes.
