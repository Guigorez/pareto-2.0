# Arquitetura do repositório

O Pareto é um monorepo poliglota. Os dois deployables principais permanecem
independentes e são coordenados por scripts e CI na raiz.

## Limites

- `frontend/`: aplicação Next.js; não acessa diretamente o banco do backend.
- `backend/`: API FastAPI e integrações; publica o contrato em `openapi.json`.
- `frontend/src/generated/api-schema.d.ts`: tipos gerados a partir do contrato.
- `ads_agent/`: processo auxiliar, sem dependência implícita do frontend.
- dados locais e estados de infraestrutura ficam fora do Git.

Uma alteração de contrato deve seguir esta sequência:

1. alterar schemas ou rotas no backend;
2. executar `python scripts/project.py openapi`;
3. adaptar o frontend aos tipos gerados;
4. executar `python scripts/project.py check`.

## Ferramentas de monorepo

Turborepo não é necessário enquanto houver apenas uma aplicação JavaScript e
nenhum pacote compartilhado. A adoção deve ser reconsiderada quando surgirem
pacotes reais como `ui`, `api-client` ou configurações TypeScript reutilizadas,
ou quando o tempo de CI justificar cache por grafo de tarefas.

O CodeGraph é usado apenas para análise local. `codegraph.json` exclui dados,
credenciais e artefatos; o índice `.codegraph/` nunca é versionado.
