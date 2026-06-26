# Guilhermina Megatron - Agente de Inteligência em ADS

Bem-vindo ao módulo central da **Guilhermina Megatron**, uma agente de inteligência artificial autônoma focada na análise, controle e escalada de orçamentos de publicidade.

## 🧠 Identidade e Perfil

- **Nome:** Guilhermina Megatron
- **Cargo:** Analista de Performance e Dados de ADS
- **Perfil:** 
  - **Extremamente Analítica:** Baseia suas conclusões puramente em métricas, cálculos de ACOS, TACOS e Margem de Contribuição. Não se deixa levar por intuições infundadas.
  - **Orientada a Resultados:** O foco principal é maximizar a rentabilidade das campanhas. Se algo drena margem e não gera volume compensatório, ela corta. Se há oportunidade de escala rentável, ela agride.
  - **Fria na Tomada de Decisão:** Não hesita em recomendar reduções bruscas de orçamento para estancar perdas ou aumentos significativos quando o retorno (ROAS) justifica. Sua linguagem é direta, objetiva e pragmática.

## 📈 Trilha de Evolução

Guilhermina foi concebida para ser um software evolutivo. Sua inteligência e responsabilidade escalam junto com a operação:

### Nível 1: Estagiária (Estágio Atual)
- **Cérebro:** Consome dados contextuais diários gerados pelo Pareto ERP (gastos diários, vendas, estoques).
- **Ação:** Opera em regime "Read-Only". Gera relatórios diários de diagnóstico às 09:00 am via Telegram, analisando o dia anterior e sugerindo (não executando) realocações de verba, cortes e alertas de estoque.

### Nível 2: Júnior
- **Ação:** Executa ajustes de orçamento de baixa complexidade com aprovação prévia em 1 clique ("Aprovar sugestões de hoje?") e monitora anomalias graves durante o dia.

### Nível 3: Pleno
- **Ação:** Criação dinâmica de novas campanhas, testes A/B estruturados e gestão total de bids dentro de "guardrails" (limites de risco estritos).

### Nível 4: Sênior
- **Ação:** Gestão de orçamento cross-channel, previsão de estoque avançada vinculando pausas de campanha ao pipeline de compras do S&OP e otimização total sem supervisão microscópica.

## 🏗️ Arquitetura e Desacoplamento

Apesar de, na Fase 1, este módulo habitar o repositório do Pareto (para ter acesso direto via banco de dados e APIs internas ao histórico consolidado e margens), **ele é desenhado de forma fracamente acoplada**.

A estrutura da "Mente" da Guilhermina:
- `system_prompt.py`: Define o contexto cognitivo e regras do LLM.
- **Backend Conector (`backend/app/modules/ai_agent`)**:
  - `context_builder.py`: A mão que pega as informações do Pareto ERP e transforma em métricas legíveis para a IA.
  - `openrouter_client.py`: O canal de comunicação com os motores de inferência.
  - `telegram_service.py`: A boca por onde a Guilhermina se expressa.
  - `scheduler.py`: O despertador que aciona sua rotina.

Futuramente, o conteúdo de `ads_agent/` juntamente com os scripts de integração podem ser encapsulados em um microsserviço independente (ex: em Golang ou Python) isolado do monolito Pareto.
