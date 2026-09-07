# Pareto 2.0

Monorepo poliglota do Pareto, com frontend Next.js e backend FastAPI.

## Reforma Pareto 3.0

O [Centro de operações](PARETO_3_0_CENTRO_DE_OPERACOES.md) reúne o escopo,
as decisões, os achados e o histórico da reforma. Antes de iniciar trabalho,
leia também o [plano da primeira leva](docs/PARETO_3_0_LEVA_01.md) e as
[instruções para agentes](AGENTS.md). A versão 3.0 está em planejamento;
documentação de uma proposta não significa funcionalidade implementada.

## Estrutura

- `frontend/`: aplicação web Next.js e TypeScript.
- `backend/`: API FastAPI, integrações e persistência.
- `ads_agent/`: agente auxiliar de anúncios.
- `scripts/`: comandos compartilhados de desenvolvimento e validação.
- `docker-compose.yml`: PostgreSQL e Evolution API para desenvolvimento local.

Dados locais, bancos, uploads, credenciais e estados de containers não fazem parte do código-fonte.

## Primeiro uso

1. Copie `.env.example` para `.env` e preencha os valores locais do Docker.
2. Copie `backend/.env.example` para `backend/.env`.
3. Copie `frontend/.env.example` para `frontend/.env.local`.
4. Execute `python scripts/project.py setup`.

## Comandos

- `dev.ps1 --full`: inicia frontend, backend e infraestrutura necessária.
- `python scripts/project.py lint`: valida Python e TypeScript/React.
- `python scripts/project.py lint-full`: exibe também o débito histórico de estilo.
- `python scripts/project.py test`: executa testes ou o smoke test da API.
- `python scripts/project.py migrate`: aplica as migrações Alembic pendentes.
- `python scripts/project.py openapi`: atualiza `openapi.json` e os tipos TypeScript.
- `python scripts/project.py typecheck`: valida os tipos do frontend.
- `python scripts/project.py build`: gera o build do frontend.
- `python scripts/project.py hygiene`: impede que dados locais voltem ao Git.
- `python scripts/project.py check`: executa todas as verificações acima.

O CI também bloqueia vulnerabilidades npm de severidade crítica. Alertas moderados
ou altos permanecem visíveis para correção controlada, sem atualizações forçadas.

As dependências Python são declaradas em `backend/pyproject.toml` e travadas em
`backend/uv.lock`. Use UV para instalar ou atualizar o ambiente.

Consulte `docs/ARCHITECTURE.md` para os limites do monorepo e
`docs/SECURITY_CLEANUP.md` para as ações externas de rotação e limpeza histórica.

## CodeGraph

O arquivo `codegraph.json` exclui dados locais e artefatos. Para criar o índice
local de análise do código:

```powershell
npx -y @colbymchenry/codegraph init .
```

O índice fica em `.codegraph/` e não é versionado.
