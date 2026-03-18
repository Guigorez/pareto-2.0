# Contexto de Deploy e Ambiente de Desenvolvimento (Dev/Deploy)

Este documento detalha as responsabilidades e a separação de escopos entre as ferramentas de inicialização local e implantação do Pareto 2.0. Para garantir que ambientes de desenvolvimento sejam ágeis e os de produção sejam robustos, utilizamos scripts separados e com comportamentos previsíveis.

## 1. O Padrão de Separação de Preocupações (Separation of Concerns)

Um erro comum em projetos full-stack modernos é misturar os comandos e pipelines que sobem o sistema na máquina do desenvolvedor (ambiente interativo, logs em tela, auto-reload ativado) com os que constroem a imagem final que vai rodar na nuvem (minificação, containers, variáveis sensíveis). No Pareto 2.0, impomos uma barreira estrita entre esses dois mundos através de scripts Python dedicados: `dev.py` e `deploy.py`.

### A Regra Fundamental

*   **`dev.py`**: Ferramenta iterativa. Feita para ser lida e manipulada por humanos no terminal. Foco em velocidade de recarga (Hot Reload) e debug.
*   **`deploy.py`**: Ferramenta declarativa e reprodutível. Feita para construir artefatos (imagens Docker, bundles estáticos). Foco em estabilidade, otimização e integração com CI/CD.

## 2. O Ambiente Local Interativo (`dev.py` / `.bat` / `.ps1`)

O `dev.py` atua como o **Orquestrador Central** do desenvolvedor na sua máquina de trabalho (Linux, Mac ou Windows via WSL). Ele não deve ser rodado em servidores de produção.

### Funcionalidades e Escopo

1.  **Menu Interativo (TUI):**
    Apresenta um menu interativo rico (baseado na biblioteca `rich`) via terminal. Permite ao desenvolvedor selecionar quais partes do ecossistema deseja iniciar:
    *   Iniciar apenas o Backend (FastAPI).
    *   Iniciar apenas o Frontend (Next.js via Bun/NPM).
    *   Iniciar toda a stack (Full Stack) simultaneamente em abas ou instâncias em background.
    *   Acessar os painéis de Observabilidade (o `bios.py` ou `bios_web.py`).

2.  **Gerenciamento de Processos (Zombie Killer):**
    O script gerencia ativamente os subprocessos gerados. Ele possui heurísticas para identificar portas presas (como a clássica mensagem "Port already in use" na porta 3000 do React ou 8000 do Uvicorn). O script varre a tabela de processos do sistema operacional (usando `lsof`, `netstat` ou chamadas equivalentes em PowerShell) e encerra preventivamente conexões antigas (kill PIDs) antes de subir a nova versão do código. Isso elimina horas de frustração.

3.  **Execução em Background e Redirecionamento de Logs:**
    *   Ao rodar a stack completa, os serviços não travam o terminal do usuário. O script inicia o FastAPI e o Next.js em segundo plano (background tasks).
    *   Crucial: Todo o output gerado (STDOUT e STDERR) por esses serviços em background é redirecionado silenciosamente para arquivos de texto, como `backend.log` e `frontend.log`.
    *   Essa abordagem garante que a tela principal fique livre para o menu, permitindo que o usuário visualize logs de forma assíncrona usando o `bios.py` (Tail logs) ou seu editor favorito, em vez de ver o terminal explodindo com milhares de linhas de debug do SQLModel ou do Webpack simultaneamente.

4.  **Wrappers de Sistema Operacional:**
    O repositório inclui `dev.bat` e `dev.ps1` (para ambientes Windows puro sem WSL) que agem como simples trampolins (wrappers). A única função deles é chamar o interpretador Python apontando para o script central `dev.py`, centralizando a lógica e evitando código duplicado entre Shell Script e Batch.

## 3. O Pipeline de Implantação e Empacotamento (`deploy.py` / `.ps1`)

O `deploy.py` (e sua variante `deploy.ps1`) é estritamente reservado para as rotinas de **empacotamento e entrega**. Este script é o único que "conversa" com o docker-compose ou com os servidores remotos.

### Funcionalidades e Escopo

1.  **Builds Reprodutíveis:**
    Ao invés de simplesmente executar o código fonte em modo interativo (como faz o `dev.py`), o script de deploy orquestra as ferramentas de build nativas.
    *   Para o frontend, ele invoca comandos como `bun run build` para gerar a pasta `.next` ou o `out` estático otimizado (minificando JS/CSS, eliminando código morto).
    *   Para o backend, ele roda os linters finais (`ruff check`), testa as dependências vitais (ex: validando o `requirements.txt` / `uv.lock`) para evitar que bibliotecas quebradas quebram a produção no momento em que o contêiner sobe.

2.  **Orquestração de Containers (Docker):**
    O pipeline de deploy entende a arquitetura de containers. Ele centraliza a execução de comandos complexos do Docker, como a limpeza de imagens antigas (`docker system prune` seletivo), reconstrução de containers sem uso de cache (`docker-compose build --no-cache` quando as dependências mudam agressivamente), e inicialização em modo detatched (`docker-compose up -d`).

3.  **Migrações de Banco de Dados:**
    A aplicação utiliza Alembic via SQLModel para versionamento de banco de dados (esquemas). O `deploy.py` é responsável por rodar os comandos de migração (aplicar `.sql` pendentes) após subir os contêineres, mas antes de rotear o tráfego do Nginx ou do Ingress Controller. Isso garante que o banco esteja no esquema esperado quando o backend ligar pela primeira vez no novo código.

4.  **Automação via Scripts Nativos (`.ps1` e `.sh`):**
    Em cenários de integração contínua (GitLab CI, GitHub Actions, AWS CodeDeploy), o ambiente de execução frequentemente é muito enxuto e pode não ter certas abstrações disponíveis. As versões em script direto (como o `deploy.ps1` no PowerShell) atuam como "fallback" nativo e idempotente: eles garantem que a etapa de deploy termine com sucesso ou aborte a operação (Fail Fast), emitindo códigos de saída (`exit 1`) corretos que avisam o robô de CI/CD que o deploy falhou e deve acionar alarmes de infraestrutura.

## Resumo e Boas Práticas

| Característica | `dev.py` (Desenvolvimento) | `deploy.py` (Produção/Empacotamento) |
| :--- | :--- | :--- |
| **Público-Alvo** | Desenvolvedores | Máquinas de CI/CD, DevOps |
| **Performance** | Otimizado para Hot-Reload ágil | Otimizado para latência e throughput na VM final |
| **Visual** | Rico em UI via Terminal, Interativo | Logs Estruturados de sistema, não-interativo |
| **Containers** | Geralmente roda *fora* do Docker (Metal) | Roda exclusivamente *via* Docker Compose / Kubernetes |
| **Banco de Dados** | Pode usar in-memory SQLite (`aiosqlite`) | Usa obrigatoriamente PostgreSQL persistente |
| **Rede (Bind)** | Liga em `127.0.0.1` | Liga via proxy reverso, usando IP do host da nuvem |

*   **Nota para Arquitetos:** Se você adicionar uma nova tecnologia à stack (ex: Redis para fila assíncrona de Webhooks do ERP), adicione o processo de "rodar Redis na máquina local" ao `dev.py` e adicione a imagem do Redis no `docker-compose.yml`, que automaticamente será orquestrada pelo `deploy.py` em produção. Nunca force a equipe a iniciar serviços manualmente. O `dev.py` deve manter o princípio "One-Click Boot" a todo custo.