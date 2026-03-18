# PERGUNTAS & REVISÃO DE ARQUITETURA

Olá! Como seu revisor de código e líder técnico, conduzi uma revisão minuciosa da base de código. Dividi minhas perguntas, preocupações e sugestões em áreas específicas. Por favor, analise-as e oriente sobre como devemos abordar cada ponto.

## 🔐 Segurança & Autenticação

1. **Estado de Autenticação (Remoção do Better Auth):**
   - **Observação:** Em `frontend/src/app/(auth)/login/page.tsx`, há um redirecionamento forçado para `/home` com o comentário de que a autenticação foi removida temporariamente. Da mesma forma, `backend/app/core/auth_middleware.py` injeta um usuário simulado (`dev@animoshop.com.br`).
   - **Pergunta:** Qual é o plano de longo prazo para a autenticação? Devemos reintroduzir o `better-auth`, migrar para um provedor diferente (ex: Auth0, NextAuth, Clerk), ou este sistema está se tornando uma ferramenta interna onde a segurança em nível de rede (VPN) lida com o acesso?
2. **Credenciais do ERP em Repouso:**
   - **Observação:** O modelo `Company` (`backend/app/core/company.py`) armazena a `erp_password` como uma string bruta (texto plano).
   - **Pergunta:** Como essas são credenciais de um banco de dados externo, não deveríamos criptografá-las em repouso (ex: usando `cryptography.fernet`) ou usar um cofre seguro para as credenciais dos locatários (tenants)?
3. **Configuração de CORS:**
   - **Observação:** Em `backend/app/main.py`, o `CORSMiddleware` permite origens como `localhost` e `127.0.0.1`.
   - **Pergunta:** Como lidamos com as origens de produção? Devemos mover isso para uma variável de ambiente `BACKEND_CORS_ORIGINS` mapeada via `pydantic-settings` para evitar modificar o código para diferentes ambientes?
4. **Vulnerabilidade de Injeção de Schema:**
   - **Observação:** Em `get_tenant_db_sync` (`backend/app/core/dependencies.py`), há uma execução bruta de `f"SET search_path TO {schema_name}, public"`.
   - **Pergunta:** Mesmo que `schema_name` venha do nosso DB, não deveríamos higienizar e validar isso usando um regex estrito (ex: uma função auxiliar de whitelist) para prevenir qualquer potencial injeção de SQL caso a tabela `companies` seja comprometida ou modificada manualmente?

## 🏗️ Arquitetura & Estrutura

5. **Operações de Banco de Dados em Middleware:**
   - **Observação:** O `CompanyMiddleware` consulta o DB em cada requisição para resolver o `x-company-slug`. Há uma anotação: *"HACK: Não é ideal rodar db em middleware..."*.
   - **Pergunta:** Devemos refatorar isso para resolver o contexto do tenant através de uma dependência `Depends()` do FastAPI injetada nas rotas? Isso evitaria gargalos de conexão com o banco de dados na camada de middleware.
6. **Migrações de Dados na Inicialização:**
   - **Observação:** `_migrate_sale_items_from_json()` em `backend/app/core/database.py` é executado toda vez que a API inicia para migrar o JSON para a tabela `sale_items`.
   - **Pergunta:** Isso não deveria ser movido para um script de migração do Alembic? Rodar varreduras na tabela (`COUNT(*)`) na inicialização da aplicação pode levar a longos tempos de inicialização à medida que a tabela `sales` cresce.
7. **Motor de Banco de Dados Síncrono Legado:**
   - **Observação:** Existem elementos síncronos legados (`_sync_engine`, `get_tenant_db_sync`, `get_session()`) mantidos por compatibilidade.
   - **Pergunta:** Qual é o cronograma ou esforço necessário para descontinuar totalmente e remover as dependências do banco de dados síncrono e comprometer-se 100% com o motor assíncrono?

## 🚀 Desempenho & Escalabilidade

8. **Operações Pesadas & Cache:**
   - **Observação:** Os endpoints do dashboard como `/hub` (`get_home_hub`) executam múltiplas consultas `COUNT` diretamente no banco de dados.
   - **Pergunta:** Devemos implementar uma camada de cache em memória ou leve para essas agregações do dashboard (com um TTL curto) para garantir tempos de carregamento rápidos durante picos de uso?
9. **Polars & ConnectorX para Sincronização do ERP:**
   - **Observação:** Usamos Polars + ConnectorX para buscar grandes conjuntos de dados do ERP.
   - **Pergunta:** Se o banco de dados ERP externo estiver lento ou inacessível, como as tarefas do agendador (em `scheduler.py`) lidam com tempos limite (timeouts) e tentativas (retries)? Precisamos de um circuit breaker ou políticas explícitas de tentativas (ex: usando `tenacity`)?
10. **Lógica de `break` no Agendador:**
    - **Observação:** Em `backend/app/core/scheduler.py`, o loop `async for db in get_async_session():` termina com um bloco `break` incondicional, dentro do `try-except`, após iterar por todas as empresas.
    - **Pergunta:** Embora isso busque com sucesso a primeira sessão de banco de dados produzida pelo gerador, o uso de um loop e um `break` incondicional é bastante não convencional. Devemos refatorar isso para simplesmente adquirir uma sessão uma vez sem usar um loop `async for` se apenas uma sessão for necessária, para tornar a intenção mais clara?

## 🐛 Possíveis Bugs & Problemas

11. **Falha Silenciosa na Consulta de Notificações:**
    - **Observação:** Em `backend/app/modules/home/router.py`, `unread_notifications` é definido como `0` dentro de um bloco `except Exception:` genérico, sem qualquer log.
    - **Pergunta:** Isso mascara problemas de banco de dados ou schema. Devemos registrar esse erro usando o `structlog` para garantir que tenhamos visibilidade quando o sistema de notificações falhar?
12. **Logs no Tratamento Global de Exceções:**
    - **Observação:** `global_exception_handler` e `sqlalchemy_exception_handler` em `main.py` usam `print()` e `traceback.print_exc()`.
    - **Pergunta:** Como usamos o `structlog` para logs JSON estruturados, esses tratadores não deveriam usar `logger.error(...)` para garantir que as exceções sejam devidamente capturadas pelas ferramentas de observabilidade (como Sentry/Datadog)?
13. **Dados Simulados (Mock) no Dashboard:**
    - **Observação:** Em `backend/app/modules/home/router.py`, `team_data["sales_today"] = 15` está sendo simulado (mock).
    - **Pergunta:** Esse mock ainda é necessário? Devo substituí-lo pela consulta real do controlador do módulo de Vendas (Sales)?
14. **Compatibilidade com o React 19:**
    - **Observação:** O `package.json` especifica `"react": "19.0.0"`.
    - **Pergunta:** Já verificamos se as nossas bibliotecas de gráficos (`recharts`, `@nivo/*`) e as bibliotecas de arrastar e soltar (DND) (`@dnd-kit/core`) são totalmente compatíveis com os recursos concorrentes do React 19, ou estamos enfrentando problemas de hidratação/modo estrito?
15. **Tipos Decimais para Dados Financeiros:**
    - **Observação:** Temos muitos campos monetários no projeto (margens, vendas, lucratividade).
    - **Pergunta:** Todos os campos financeiros/monetários estão mapeados de forma precisa como `Decimal` no Python e `Numeric(12, 2)` no PostgreSQL para evitar erros de matemática de ponto flutuante? Devo realizar uma auditoria nos schemas do SQLModel?

## 🧹 Refatoração & Dívida Técnica

16. **Limpeza de Código Removido:**
    - **Observação:** Notei referências a módulos excluídos ou lógica ausente (como "better-auth Removido" e views de espaço reservado).
    - **Pergunta:** Devo realizar uma passagem de limpeza para remover código comentado, schemas não utilizados e stubs de compatibilidade legados para reduzir a desordem no repositório?
17. **Organização de Arquivos (Frontend):**
    - **Observação:** Temos uma mistura de pastas de domínio (`sales`, `finance`, `inventory`) no diretório `app` do frontend.
    - **Pergunta:** A intenção é estritamente colocar componentes próximos às suas rotas (co-locate), ou os componentes de domínio compartilhados devem ser movidos para `components/modules/*` de forma consistente?

---
Por favor, deixe-me saber o que pensa sobre cada ponto. Assim que você esclarecer isso, criarei um plano de execução para começar a implementar as melhorias acordadas!