# Pareto Forecast Engine — Plano de Ataque para Hardening e Maturidade

> **Objetivo:** transformar o motor atual, hoje um piloto técnico avançado, em um sistema confiável para previsão, planejamento, compras, metas e cenários comerciais.
>
> **Estratégia:** preservar tudo que já funciona, corrigir primeiro os riscos de segurança e integridade, validar cientificamente os resultados e liberar automações em estágios controlados.
>
> **Regra de lançamento:** enquanto os Gates 0 a 3 não estiverem concluídos, o motor opera somente em modo consultivo e não cria pedidos, altera preços ou executa decisões comerciais automaticamente.

## 1. Estado atual

### O que já está sólido

- Arquitetura extensível de providers de previsão.
- Motor adaptativo, modelos estatísticos e integração experimental com TimesFM.
- Previsões pontuais e probabilísticas por quantis.
- Backtesting, comparação entre providers e persistência de execuções.
- Recomendação inicial de reposição, ROP, estoque de segurança e EOQ.
- Simulador promocional, análise preliminar de elasticidade e auditoria proativa de estoque.
- Integração inicial entre previsão e módulo oficial de compras.
- 61 testes focados de forecasting aprovados.
- 149 testes da suíte completa do backend aprovados.
- Módulos de forecasting aprovados no Ruff e na compilação.

### Classificação correta de maturidade

O projeto deve ser tratado como **piloto avançado em modo consultivo**. Ainda não deve ser classificado como production-ready porque existem lacunas de autorização, idempotência, proveniência dos dados, validade do benchmark e segurança das decisões.

## 2. Princípios obrigatórios

1. **Previsão não é decisão:** o forecast estima demanda; políticas comerciais e de estoque transformam a estimativa em decisão.
2. **Nenhuma ação financeira sem alçada:** criação de pedido, alteração de quantidade e aprovação exigem identidade autenticada, permissão e trilha de auditoria.
3. **Fallback nunca pode se passar pelo modelo principal:** o resultado sempre deve informar exatamente qual algoritmo foi executado.
4. **Backtest deve reproduzir o conhecimento disponível na data do corte:** nenhuma transformação pode usar informação futura.
5. **Dado estimado deve ser distinguido de dado observado:** demanda desreprimida não pode ser apresentada como venda realizada.
6. **Agentes recebem contexto e limites:** além da previsão, recebem qualidade dos dados, incerteza, versão do modelo, pressupostos e ações permitidas.
7. **Automação é conquistada por evidência:** primeiro observar, depois recomendar, depois aprovar e somente então automatizar casos de baixo risco.

## 3. Ordem de execução

## Gate 0 — Congelamento seguro e higiene do repositório

**Objetivo:** impedir efeitos financeiros acidentais e preparar um commit limpo.

### Implementação

- Adicionar feature flag para manter desabilitada a criação de operações a partir do forecast por padrão.
- Bloquear o endpoint de criação quando a flag estiver desabilitada.
- Manter simulações e recomendações em modo somente leitura.
- Adicionar ao `.gitignore`:
  - `forecast-lab/.hf_cache/`;
  - `forecast-lab/.venv/`;
  - datasets brutos ou comerciais;
  - resultados locais de benchmark e arquivos temporários.
- Definir uma política para datasets sanitizados e pequenos fixtures de teste.
- Separar alterações de forecasting das demais mudanças existentes no worktree antes do commit.
- Atualizar a documentação para remover temporariamente as expressões `Production-Ready`, `100% concluído` e conclusões absolutas do benchmark.

### Critérios de aceite

- Nenhuma rota de forecast consegue criar compra com a flag desligada.
- Pesos do TimesFM, ambientes virtuais e datasets comerciais não aparecem em `git status`.
- O repositório possui apenas fixtures anonimizados e reproduzíveis.
- A documentação descreve o estado real como piloto avançado.

## Gate 1 — Segurança, aprovação e integridade das compras

**Objetivo:** transformar a ponte de procurement em uma operação segura, rastreável e idempotente.

### Implementação

- Aplicar `require_procurement_capability` nas rotas de:
  - criação de operação;
  - revisão de decisão;
  - consolidação de pedido;
  - reconhecimento e encerramento de alertas.
- Obter `reviewed_by` e `acknowledged_by` exclusivamente da identidade autenticada.
- Proibir criação de compra diretamente de um payload arbitrário.
- Exigir `decision_id` persistido, pertencente à empresa, revisado e aprovado.
- Reconstruir itens, quantidades, custos e fornecedor a partir da decisão armazenada no servidor.
- Criar chave de idempotência por decisão/operação.
- Impedir que uma decisão gere duas operações oficiais.
- Validar fornecedor, SKU, moeda, câmbio, NCM, porto e capacidade do contêiner.
- Remover fornecedor, NCM e câmbio específicos usados como defaults gerais.
- Alterar schemas financeiros para `extra="forbid"`.
- Registrar eventos de auditoria para aprovação, modificação, rejeição e criação de operação.
- Executar decisão e criação da operação em uma transação atômica.

### Testes obrigatórios

- Usuário sem alçada recebe 403.
- Identidade não pode ser enviada ou falsificada pelo cliente.
- Decisão de outra empresa não pode ser acessada.
- Decisão pendente ou rejeitada não gera compra.
- Duas chamadas com a mesma chave geram uma única operação.
- Falha no meio da transação não deixa registros parciais.
- SKU, fornecedor ou NCM inválido bloqueia a operação.

### Critério de aceite

Nenhuma operação oficial pode existir sem encadeamento verificável:

`forecast_run -> forecast_decision -> human_review -> purchase_operation -> audit_event`

## Gate 2 — Verdade operacional de estoque e compras em trânsito

**Objetivo:** calcular risco e reposição usando a posição real de estoque.

### Implementação

- Criar um serviço único de `InventoryPosition` com:
  - estoque físico;
  - quantidade reservada;
  - estoque disponível;
  - transferências;
  - pedidos confirmados;
  - pedidos em trânsito;
  - previsão de chegada por período;
  - estoque bloqueado ou sem qualidade disponível.
- Substituir o uso isolado de `Inventory.quantity` no health monitor.
- Buscar preço de venda realizado por SKU e canal.
- Separar claramente:
  - receita bruta em risco;
  - margem de contribuição em risco;
  - capital imobilizado a custo;
  - custo esperado de ruptura.
- Remover a estimativa genérica `custo × 1,8` e o fallback de R$ 150.
- Detectar snapshots incompletos antes de inferir ruptura por ausência.
- Criar indicador de cobertura e confiabilidade dos snapshots.
- Evitar N+1 queries na varredura de catálogo.

### Testes obrigatórios

- Estoque reservado reduz disponibilidade.
- Pedido em trânsito reduz ou elimina sugestão de nova compra.
- Snapshot incompleto não é interpretado como ruptura em massa.
- Receita e capital usam bases de preço diferentes e identificadas.
- Catálogo completo é analisado com número limitado de queries.

### Critério de aceite

Cada alerta deve explicar os dados usados, suas datas, a posição de estoque calculada e o nível de confiança.

## Gate 3 — Backtesting causal e benchmark reproduzível

**Objetivo:** garantir que os resultados medem capacidade preditiva real.

### Implementação

- Refazer desrepressão de demanda dentro de cada fold usando somente dados anteriores ao cutoff.
- Separar três séries:
  - vendas observadas;
  - indicador de censura/ruptura;
  - demanda latente estimada.
- Avaliar previsões contra vendas futuras observadas quando houver disponibilidade.
- Quando o alvo for demanda latente, declarar explicitamente que o benchmark mede concordância com uma estimativa, não com uma verdade observada.
- Validar a origem do padrão de 12 semanas finais marcadas como ruptura.
- Criar múltiplas janelas temporais e folds espaçados.
- Manter um conjunto final intocado, não usado no desenvolvimento do motor adaptativo.
- Ampliar a amostra para diferentes:
  - empresas;
  - categorias;
  - curvas ABC/XYZ;
  - níveis de intermitência;
  - ciclos de vida;
  - canais.
- Reportar:
  - WAPE global ponderado;
  - WAPE médio por SKU;
  - MAE, bias, pinball loss e cobertura dos intervalos;
  - intervalos de confiança;
  - resultado por segmento e horizonte;
  - comparação com seasonal naive, média móvel, Croston, ETS e TimesFM.
- Tratar qualquer baseline como vencedor quando ele tiver o melhor resultado.
- Persistir artefato machine-readable com versão do código, dataset, checkpoint, ambiente, parâmetros e timestamp.

### Critérios de aceite

- Nenhum fold acessa dados posteriores ao cutoff.
- O benchmark pode ser reproduzido por um único comando.
- O relatório é gerado do artefato, sem números copiados manualmente.
- Existe conjunto de validação intocado.
- As conclusões ficam limitadas ao universo efetivamente testado.

## Gate 4 — Contrato confiável de providers e TimesFM

**Objetivo:** garantir que cada previsão identifique corretamente o modelo executado.

### Implementação

- Criar estados explícitos para providers: `ready`, `unavailable`, `degraded` e `experimental`.
- Não registrar TimesFM como pronto quando runtime e checkpoint não estiverem carregados.
- Substituir fallback silencioso por:
  - erro controlado de provider indisponível; ou
  - fallback com nome próprio, como `moving_average_fallback`.
- Incluir no resultado:
  - provider solicitado;
  - provider executado;
  - versão;
  - checkpoint/revisão;
  - modo de execução;
  - motivo de fallback;
  - licença/política de uso configurada.
- Implementar o adaptador usando a API real de `TimesFM3Forecaster`.
- Fixar versão do pacote e revisão do checkpoint.
- Criar teste de integração opcional com o checkpoint real.
- Impedir que agentes escolham providers indisponíveis.

### Critérios de aceite

- Uma média móvel nunca aparece como resultado TimesFM.
- O endpoint de providers informa disponibilidade real.
- O mesmo artefato de entrada produz proveniência completa e reproduzível.

## Gate 5 — Matemática de reposição e consolidação logística

**Objetivo:** tornar as recomendações coerentes em todas as frequências e utilizáveis na importação.

### Implementação

- Corrigir anualização do EOQ conforme frequência diária, semanal ou mensal.
- Revisar cálculo acumulado de demanda e quantis durante lead time.
- Tratar lead time como distribuição quando houver histórico suficiente.
- Expor no payload principal:
  - ABC/XYZ;
  - desvio do lead time;
  - CBM e peso unitários;
  - validade/perecibilidade quando aplicável;
  - MOQ, múltiplos e restrições do fornecedor.
- Preservar CBM e peso durante a consolidação.
- Calcular número inteiro de contêineres, ocupação por contêiner e excedentes.
- Substituir o top-up guloso por otimização com restrições:
  - caixa;
  - CBM;
  - peso;
  - MOQ;
  - risco de excesso;
  - prioridade do SKU;
  - cobertura máxima.
- Não completar MOV ou contêiner com itens que criem estoque morto.

### Critérios de aceite

- EOQ possui testes equivalentes para D, W e M.
- Consolidação preserva todos os campos físicos e financeiros.
- Top-up nunca ultrapassa caixa, peso, volume ou cobertura máxima.
- A resposta explica por que cada item entrou ou não entrou no pedido.

## Gate 6 — Promoções, Ads, elasticidade e metas

**Objetivo:** separar previsão de demanda de inferência causal e planejamento comercial.

### Implementação

- Reclassificar a elasticidade atual como correlação exploratória.
- Remover recomendações automáticas de desconto derivadas diretamente do beta simples.
- Incorporar controles de:
  - sazonalidade;
  - tendência;
  - estoque disponível;
  - campanhas e investimento em Ads;
  - canal;
  - feriados;
  - promoções simultâneas;
  - mudanças de sortimento.
- Priorizar experimentos controlados e variações exógenas de preço.
- Separar cenários:
  - previsão base;
  - cenário promocional informado pelo usuário;
  - uplift estimado;
  - intervalo de incerteza;
  - impacto de margem;
  - risco de ruptura.
- Usar posição real de estoque no simulador, nunca `current_stock=0` implícito.
- Para metas, produzir três níveis:
  - compromisso/conservador;
  - provável;
  - agressivo condicionado a orçamento, estoque e execução.

### Critérios de aceite

- Nenhum texto causal é emitido a partir de regressão associativa simples.
- Cenários distinguem premissas informadas de efeitos aprendidos.
- A recomendação mostra receita, margem, investimento e risco de estoque.

## Gate 7 — Persistência, migrações e observabilidade

**Objetivo:** tornar cada resultado auditável e seguro para operação contínua.

### Implementação

- Criar migration Alembic para todas as tabelas de forecasting.
- Garantir registro explícito dos models no metadata bootstrap.
- Persistir forecast e decisão na mesma transação.
- Adicionar constraints para status, quantidades e relacionamentos.
- Persistir snapshot/proveniência da entrada ou hash verificável.
- Registrar versão do provider, parâmetros, qualidade dos dados e calendário usado.
- Criar métricas de produção:
  - latência;
  - falhas por provider;
  - fallback rate;
  - WAPE/MAE/bias após realização;
  - cobertura de quantis;
  - drift;
  - override humano;
  - valor sugerido versus aprovado;
  - impacto realizado.
- Criar alertas para degradação e ausência de dados.

### Critérios de aceite

- Banco vazio sobe integralmente por migration.
- Upgrade do head anterior funciona.
- Falha transacional não deixa forecast ou decisão órfãos.
- Todo resultado pode ser reproduzido a partir da proveniência registrada.

## Gate 8 — CI e release controlado

**Objetivo:** impedir regressões e liberar o motor progressivamente.

### Implementação

- Executar toda a suíte do backend na CI, não apenas slices selecionados.
- Adicionar explicitamente os testes de forecasting aos jobs obrigatórios.
- Adicionar testes de autorização, idempotência e isolamento de tenant.
- Validar migration, OpenAPI e tipos gerados.
- Adicionar benchmark rápido com dataset sintético como regression test.
- Manter benchmark pesado com TimesFM fora da CI comum, mas reproduzível em job dedicado.
- Criar release checklist com gates objetivos.

### Fases de rollout

1. **Shadow mode:** calcula previsões sem exibi-las como recomendação oficial.
2. **Consultivo:** compradores visualizam previsão e justificativa.
3. **Human-in-the-loop:** sistema propõe; comprador autorizado aprova ou altera.
4. **Automação limitada:** apenas SKUs estáveis, limites financeiros baixos e regras determinísticas.
5. **Expansão controlada:** novos segmentos entram somente após métricas mínimas.

### Critérios mínimos para sair do shadow mode

- Qualidade de dados acima do limite definido.
- Bias dentro da tolerância por horizonte.
- Intervalos probabilísticos calibrados.
- Baselines e modelo desafiador comparados continuamente.
- Nenhuma violação de autorização ou isolamento de tenant.
- Overrides humanos explicados e monitorados.

## 4. Sequência prática de implementação

### Bloco A — Segurança imediata

1. Feature flag e bloqueio das ações financeiras.
2. Higiene de Git e documentação honesta.
3. Permissões, ator autenticado e auditoria.
4. Decisão persistida, aprovação e idempotência.
5. Testes de segurança e transação.

### Bloco B — Dados confiáveis

1. Serviço de posição de estoque.
2. Inbound e pedidos em trânsito.
3. Preços e margens reais.
4. Validação de snapshots e rupturas inferidas.
5. Reprocessamento da auditoria Novoon.

### Bloco C — Ciência de previsão

1. Desrepressão causal por fold.
2. Novo benchmark reproduzível.
3. Contrato de providers.
4. Adaptador TimesFM real.
5. Challenger contínuo entre Pareto, TimesFM e baselines.

### Bloco D — Decisão e planejamento

1. EOQ e lead time por frequência.
2. CBM, peso, caixa e top-up restrito.
3. Promoções e elasticidade corretamente rotuladas.
4. Metas condicionais por cenário.
5. Contexto estruturado para agentes.

### Bloco E — Produção controlada

1. Migrações e proveniência.
2. CI completa.
3. Métricas e monitoramento.
4. Shadow mode.
5. Human-in-the-loop e expansão gradual.

## 5. Contexto que deve ser entregue aos agentes

Cada resposta do motor destinada a um agente deve conter:

- série/SKU, empresa, canal e frequência;
- data de corte e horizonte;
- demanda observada versus imputada;
- qualidade e completude dos dados;
- provider solicitado e efetivamente executado;
- versão, checkpoint e parâmetros;
- previsão P10/P50/P90;
- bias e erro histórico por horizonte;
- posição real de estoque e inbound;
- lead time e sua incerteza;
- custo, receita e margem em bases identificadas;
- restrições de MOQ, lote, fornecedor, caixa, peso e CBM;
- recomendação e justificativa;
- nível de confiança;
- necessidade de aprovação;
- ações permitidas para aquele agente e usuário.

O agente deve conseguir responder não apenas **“quanto comprar?”**, mas também **“por que, baseado em quais dados, com qual incerteza, quais restrições e quem pode aprovar?”**.

## 6. Definition of Done do motor

O Pareto Forecast Engine poderá ser chamado de production-ready quando:

- todas as ações financeiras tiverem autorização, aprovação, idempotência e auditoria;
- posição de estoque incluir disponível, reservado e inbound;
- benchmark for causal, reproduzível, diversificado e sem vazamento temporal;
- providers nunca esconderem fallback ou indisponibilidade;
- decisões logísticas respeitarem frequência, caixa, MOQ, peso e CBM;
- elasticidade e promoções separarem associação de causalidade;
- tabelas forem criadas e atualizadas por migrations;
- suíte completa e testes de forecasting rodarem obrigatoriamente na CI;
- houver monitoramento contínuo de erro, bias, drift e overrides;
- o shadow mode comprovar desempenho antes de qualquer automação;
- a documentação refletir limitações e evidências sem afirmações absolutas.

## 7. Primeiro marco recomendado

O primeiro marco deve encerrar os Gates 0 e 1. Ao final dele, o motor continuará consultivo, mas a fundação estará segura para evoluir sem risco de gerar compras indevidas. Depois disso, o foco passa para a verdade dos dados e a reconstrução metodológica do benchmark.

## 8. Progresso implementado nesta rodada

### Concluído ou protegido

- Gate 0: flag `FORECAST_WRITE_ACTIONS_ENABLED=false` por padrão, higiene do laboratório e documentação sem alegações de produção.
- Gate 1: capability de procurement, identidade autenticada para revisão/acknowledge, decisão tenant-scoped, revisão imutável, idempotência e auditoria transacional.
- Gate 2 (primeira camada): estoque disponível (`físico - reservado`), inbound de operações abertas, preço de venda observado, bases financeiras separadas e carga de séries sem N+1.
- Gate 3 (primeira camada): desrepressão causal por histórico precedente, alvos observado/latente separados no exportador e artefato machine-readable com hash do dataset.
- Gate 4: adapter TimesFM 3 usando `predict(...)`, status explícito (`ready`, `experimental`, `unavailable`) e erro 503 controlado quando o checkpoint não está carregado.
- Gate 5/6 (primeira camada): EOQ anualizado por frequência, capacidade de CBM/peso considerada no top-up, estoque explícito em cenários promocionais e elasticidade rotulada como associação não causal.
- Gate 8 (primeira camada): a CI passou a executar a suíte completa do backend, além das verificações de migration, rotas e OpenAPI.

### Evidência executada

- Suíte completa local: **157 testes aprovados** (oito avisos de depreciação existentes; nenhum erro de forecasting).
- Lint e compilação do backend: aprovados.
- OpenAPI e tipos frontend: regenerados e conferidos como atuais.

### Ainda não concluído

- validação de completude de snapshots com telemetria do processo de sincronização;
- benchmark novo em múltiplos períodos/empresas/segmentos, conjunto final intocado e intervalos de confiança;
- teste de integração opcional com pesos reais do TimesFM em ambiente isolado;
- consolidação logística com restrições completas de caixa, cobertura máxima e peso por rota;
- metas comerciais, Ads e elasticidade causal via experimentos;
- métricas de produção, drift, calibração de quantis e rollout shadow/human-in-the-loop.
