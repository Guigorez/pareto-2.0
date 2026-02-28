# Relatório de Auditoria de Segurança - Projeto Pareto ERP

## 1. SQL Injection: Avaliação de f-strings em Queries SQL

### 1.1 `backend/app/core/sync_engine.py`
- **Achado**: O método `_fetch_sales_polars` usa `f-string` para injetar variáveis em uma query SQL raw:
  `WHERE CAST(p.DATA as DATE) BETWEEN '{start_str}' AND '{end_str}'`
- **Análise de Sanitização**: Os parâmetros `start_str` e `end_str` são gerados através do método `isoformat()` em objetos `date` do Python, garantindo um formato restrito (`YYYY-MM-DD`). Por se originarem de instâncias de `date` controladas, são seguros contra *SQL Injection*.
- **Severidade**: **Baixa / Nenhuma** (Apenas reportado).

### 1.2 `backend/app/modules/assistant/service.py`
- **Achado**: Em `backend/app/modules/assistant/service.py`, existe o uso de f-string na execução de query:
  `sales_result = await db.execute(text(f"SELECT * FROM daily_summary WHERE summary_date = '{yesterday}'"))`
- **Análise de Sanitização**: Similar ao caso do `sync_engine`, a variável `yesterday` provém de cálculo de datas e é considerada segura, apesar de a parametrização recomendada (uso de `:yesterday`) não ser adotada.
- **Severidade**: **Baixa**.

### 1.3 `backend/app/modules/sales/analytics_service.py` e `backend/app/modules/inventory/router.py`
- **Achado**: Não foram encontradas f-strings com risco de SQL Injection mapeadas nesses módulos prioritários durante a auditoria (queries predominantemente usam a estrutura ORM ou parametrização base).


---

## 2. Endpoints sem Autenticação / Falhas de Middleware

- **Análise do Middleware**: O arquivo `backend/app/core/auth_middleware.py` intercepta as requisições para a `/api/v1` (com exclusão em rotas declaradas em `public_paths` como `/auth`, `/health`, etc.). Assim, o acesso aos endpoints REST base do sistema exige um `session_token` válido.

### 2.1 Endpoint `POST /finance/upload` (em `backend/app/modules/finance/router.py`)
- **Achado**: Este endpoint é provido sobre a rota `/api/v1/finance/upload`.
- **Análise**: Por ser uma rota interna (ausente na lista `public_paths`), o middleware de autenticação (`BetterAuthMiddleware`) **exige a presença de um cookie de sessão válido** e adiciona as informações de autenticação do usuário a `request.state.user`.
- **Risco de Autorização (RBAC)**: Embora exija *Autenticação*, o endpoint não aplica regras de *Autorização* por "Role/Permission" (ex: dependências validando se o usuário possui cargo ou escopo aplicável). Consequentemente, **qualquer usuário validado no sistema** consegue fazer uploads através do envio de arquivos, abrindo portas potenciais a usuários desprivilegiados.
- **Severidade**: **Média** (A autenticação está ativa através do middleware, mas as permissões granulares e autorização em nível de rota estão faltando).


---

## 3. Secrets Expostos Hardcoded

### 3.1 `backend/app/core/config.py`
- **Achado 1**: Existe uma `SECRET_KEY` configurada no próprio código fonte como fallback.
  `SECRET_KEY: str = "supersecretkeyneedschange"  # Em produção, usar .env`
- **Achado 2**: Referências baseadas a credenciais de Database para a conexão ERP:
  `DB_PASSWORD: str = ""` e `GEMINI_API_KEY: str = ""` (Atualmente sem valores reais atribuídos em código).
- **Análise**: A prática de manter a `SECRET_KEY` fraca e presente no versionamento é perigosa se o container subir em produção ou homologação sem o arquivo `.env` para sobrepor as configurações do Pydantic. Ela serve como vetor de quebra dos tokens assinados pelo sistema (JWTs ou integrações se compartilhados).
- **Severidade**: **Alto**.


---

## 4. Dependências Vulneráveis

A análise focou nos manifestos do projeto para possíveis dependências de risco elevado baseando-se nas versões atuais e vulnerabilidades de mercado:

### 4.1 Backend (`backend/requirements.txt` e `backend/pyproject.toml`)
- **Achado**: As dependências estão descritas **sem pins de versão** restritos (ex: `fastapi`, `uvicorn`, `sqlmodel`, `passlib[bcrypt]`, `python-multipart`).
- **Análise**: A biblioteca `passlib` é considerada obsoleta / em modo "unmaintained" e suas APIs antigas geram avisos constantes nas versões de Python mais atuais. O ecossistema atual recomenda migrar para `bcrypt` diretamente. A falta de versões controladas no `requirements.txt` pode gerar CVEs em bibliotecas downstream que quebrem os build de contêineres e injetem falhas de segurança sem ciência do desenvolvedor.
- **Severidade**: **Médio**.

### 4.2 Frontend (`frontend/package.json`)
- **Achado**: Há uso de `next: "16.1.6"`.
- **Análise**: Como não existe o diretório `node_modules` e o NPM Audit não foi rodado dinamicamente para não alterar o ambiente conforme a regra, ressaltamos apenas as restrições que as versões travadas de react/next acarretam em relação aos relatórios de CVE atuais atrelados às builds SSG/SSR dessas stacks de Next 14 e 15 (embora o pacote mencione a ramificação 16.1.6 ainda de forma experimental/nova).
- **Severidade**: **Baixo**.
