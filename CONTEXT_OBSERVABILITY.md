# Contexto de Observabilidade e Monitoramento (BIOS)

Este documento detalha a arquitetura, o propósito e o funcionamento da suíte de observabilidade ("BIOS") desenvolvida para o sistema Pareto 2.0. Esta suíte foi projetada para fornecer telemetria em tempo real, diagnósticos profundos e alertas proativos sem onerar a aplicação principal (ERP/BI).

## 1. Visão Geral da Arquitetura "Out-of-Band"

A suíte BIOS opera de forma **desacoplada (out-of-band)** do backend principal (FastAPI) e do frontend (Next.js). Essa escolha arquitetural foi deliberada por motivos cruciais:

*   **Isolamento de Falhas:** Se o backend principal travar devido a um vazamento de memória, deadlock no banco de dados ou erro de sintaxe fatal, o monitoramento *precisa* continuar funcionando para relatar o problema. Se o monitor fosse apenas uma rota `/health` dentro do FastAPI, ele morreria junto com o sistema.
*   **Zero Impacto na Performance:** O monitoramento contínuo (polling de CPU, memória, I/O de disco) consome recursos. Ao rodar em processos separados, garantimos que a API do ERP não sofra latência por causa da coleta de métricas.
*   **Independência de Dependências:** O design busca minimizar dependências pesadas. Ferramentas como o `bios_web.py` utilizam apenas a biblioteca padrão do Python (`http.server`), evitando a necessidade de instalar frameworks pesados (React, Vue, Electron) no servidor de produção (que frequentemente é um ambiente "headless" remoto).

## 2. Componentes da Suíte BIOS

A suíte é composta por quatro módulos principais, cada um focado em uma interface ou necessidade específica de diagnóstico:

### 2.1. `bios.py` (Terminal User Interface - TUI)
O coração da monitoração local. É um script Python que utiliza a biblioteca `rich` para renderizar um painel de controle interativo diretamente no terminal.

*   **Estética:** Possui um design inspirado em terminais retro (CRT/Cyberpunk), com tabelas formatadas, painéis coloridos e barras de progresso ASCII.
*   **Funcionalidades:**
    *   Monitoramento de recursos do sistema (CPU, RAM, Disco) utilizando chamadas de sistema cruzadas (cross-platform), *evitando* a dependência pesada e problemática do `psutil`.
    *   Verificação do status de serviços essenciais via verificação de portas TCP (Backend na 8000, Frontend na 3000, Banco de Dados na 5432).
    *   Auditoria de variáveis de ambiente (`.env`), mascarando chaves sensíveis para evitar vazamentos acidentais no terminal.
    *   Exibição das últimas linhas do arquivo de log do backend (`backend.log`) com formatação de cores por nível de severidade (INFO, WARNING, ERROR).

### 2.2. `bios_web.py` (Dashboard Web Retro)
Uma interface web ultraleve que espelha os dados críticos de saúde do sistema, permitindo o acompanhamento remoto sem a necessidade de acesso SSH ao servidor.

*   **Arquitetura:** É um servidor HTTP rudimentar construído *exclusivamente* com a biblioteca nativa `http.server` do Python. Ele não requer Next.js, Node.js, ou FastApi.
*   **Segurança (Binding):** Por padrão e por motivos de segurança crítica, este servidor se liga (bind) apenas à interface de loopback local (`127.0.0.1` ou `localhost`). Isso garante que informações sensíveis (como portas abertas e variáveis de ambiente) não sejam expostas para a internet pública (o que ocorreria se usasse `0.0.0.0`). O acesso remoto deve ser feito via túneis seguros (SSH Port Forwarding) ou proxies reversos autenticados.
*   **Interface:** Retorna um HTML/CSS minimalista, contendo estilos que simulam uma tela de fósforo verde (CRT scanlines, flickering leve), oferecendo a mesma estética do `bios.py` porém acessível via navegador de qualquer dispositivo (celular, tablet).
*   **Polling:** O JavaScript embutido na página faz polling (requisições periódicas) para a rota `/api/data` do próprio servidor Python para atualizar a tela sem recarregar a página.

### 2.3. `bios_bot.py` (Watchdog & Alertas via Telegram)
O agente passivo de notificação de incidentes.

*   **Propósito:** Substitui a necessidade de olhar ativamente para o painel. Ele roda em background (como um daemon ou agendado no cron) e envia mensagens para um chat/grupo do Telegram caso métricas críticas ultrapassem limites pré-definidos.
*   **Integração:** Utiliza a API oficial do Telegram Bot via requisições HTTP diretas (`urllib.request`), sem bibliotecas complexas como `python-telegram-bot`, garantindo resiliência e facilidade de deploy.
*   **Formatação Segura:** Implementa um parser rigoroso para escapar caracteres especiais exigidos pelo formato MarkdownV2 do Telegram, evitando que mensagens sejam rejeitadas pela API devido a símbolos não escapados (como `_`, `*`, `[`, `]`, `~`).

### 2.4. `bios_breakglass.py` (Diagnóstico de Banco de Dados de Emergência)
Um script tático de recuperação ("quebre o vidro em caso de emergência").

*   **Contexto:** Às vezes, o sistema trava completamente devido a deadlocks no banco de dados PostgreSQL ou a queries mal otimizadas (ex: N+1) que exaurem o pool de conexões (Connection Pool Exhaustion). Nestes casos, a API FastAPI não responde, impossibilitando diagnósticos via rotas HTTP convencionais.
*   **Funcionamento:** O script lê as credenciais do banco diretamente do `.env` e abre uma conexão autônoma via SQLAlchemy/SQLModel (sem passar pelo framework web).
*   **Capacidades:**
    *   Lista ativamente as conexões atuais e sessões abertas.
    *   Identifica "Long-running queries" (consultas travadas ou muito lentas).
    *   Permite a finalização forçada (kill) de PIDs de processos bloqueadores no banco, destravando o ERP sem a necessidade de reiniciar o container do banco de dados inteiro.

## 3. Filosofia de Design: Web vs. Native App

Embora interfaces de aplicativos nativos de desktop (como construídas em Tauri, Electron ou C++/Qt) ofereçam alto polimento visual e integração com o sistema operacional, optamos por um painel Web (`bios_web.py`) pela sua superioridade em contextos de infraestrutura de servidores:

1.  **Leveza Extrema e Ausência de GUIs em Servidores:** Servidores de produção modernos são ambientes headless (sem ambiente gráfico de desktop como GNOME ou Windows Explorer). Exigir bibliotecas gráficas pesadas apenas para monitorar o sistema seria um antipadrão arquitetural severo.
2.  **Ubiquidade do Navegador:** A interface Web permite que os administradores do sistema analisem métricas vitais a partir do navegador de seus smartphones no meio da noite, ou de um laptop pessoal sem VPN, desde que a porta adequada seja roteada de forma segura. Um executável nativo exigiria instalação e compilação cruzada para Mac, Windows e Linux.
3.  **Deploy Transparente:** Sendo apenas um único arquivo Python e uma string HTML, o painel viaja junto com o repositório no git, sem etapas de build (compilação) extras que adicionariam atrito ao pipeline de CI/CD.

## 4. Práticas Recomendadas

*   **Nunca exponha a porta do `bios_web.py` publicamente.** Mantenha o bind em `127.0.0.1`.
*   **Variáveis de Ambiente:** Certifique-se de que o `.env` esteja configurado corretamente com o `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` para que o watchdog (`bios_bot.py`) funcione adequadamente.
*   **Log Rotate:** Embora o `bios.py` leia o final do `backend.log`, certifique-se de que o sistema operacional esteja configurado com `logrotate` para evitar que esse arquivo de texto consuma todo o disco.