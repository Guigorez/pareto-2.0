# Pareto Forecast Engine — Pareto 2.5

## Documento de handoff

**Data do snapshot:** 7 de setembro de 2026  
**Repositório:** Pareto  
**HEAD observado:** `a2a9584`  
**Status:** piloto avançado, consultivo e em endurecimento; ainda não é uma autorização para produção financeira autônoma.  
**Feature flag de escrita:** `FORECAST_WRITE_ACTIONS_ENABLED=false`.

Este é o documento de encerramento deste ciclo de trabalho. Ele consolida o motivo de existir do motor, o que foi construído, como as peças se relacionam, o que ainda é risco, o plano de ataque e os critérios para considerar o Pareto Forecast Engine pronto para uso operacional.

Os documentos anteriores continuam úteis como histórico e visão, mas podem conter afirmações de fases antigas. Para o estado atual, use este arquivo como o snapshot de handoff mais recente e confirme qualquer decisão importante no código e nos testes.

---

## 1. Contexto do projeto

O Pareto atende operações comerciais em que vendas, compras, estoque, importações, marketplaces, canais, metas e mídia são interdependentes. O cenário é especialmente difícil porque:

- a demanda é volátil e pode mudar por preço, promoção, canal, ruptura, calendário ou concorrência;
- estoque observado não é necessariamente demanda real: uma ruptura pode esconder vendas que teriam acontecido;
- pedidos podem ser cancelados, devolvidos, faturados parcialmente ou registrados com atraso;
- decisões de compra dependem de lead time, MOQ, múltiplos, custo, fornecedor, caixa, peso e volume;
- metas e orçamento de anúncios são decisões de negócio, não simples extrapolações de uma série temporal;
- os agentes de IA precisam receber contexto completo, evidência, incerteza e limites — não apenas um número.

O objetivo do motor é transformar dados operacionais abundantes em uma camada temporal confiável para os agentes e para as pessoas responsáveis pela decisão.

### Objetivo de negócio

Construir um motor que ajude a responder, por SKU, canal, fornecedor e horizonte:

1. quanto provavelmente será vendido;
2. qual a faixa de incerteza dessa previsão;
3. quando o estoque pode acabar;
4. quanto comprar e em que momento;
5. como consolidar uma compra sem violar restrições logísticas;
6. quanto uma ruptura pode custar em receita, margem e capital;
7. quais metas e cenários são suportados pelos dados e quais são apenas ambição;
8. quais ações podem ser sugeridas ao agente, mas precisam de aprovação humana.

### Por que Prophet e modelos isolados não bastaram

O problema não era apenas escolher outro algoritmo. Um modelo pode produzir uma curva plausível e ainda assim induzir uma decisão ruim se:

- o calendário tiver buracos ou granularidade inconsistente;
- zeros, valores ausentes e períodos sem estoque forem misturados;
- o treino enxergar informação futura durante o backtest;
- o sinal de venda for censurado pela ruptura;
- devoluções e cancelamentos contaminarem a demanda;
- o horizonte não respeitar o lead time real;
- a incerteza não for calibrada;
- a previsão não for convertida em política de estoque, custo e aprovação;
- não houver rastreabilidade para explicar ao usuário por que uma recomendação apareceu.

Por isso, Pareto 2.5 não é “um modelo”. É uma cadeia de evidência: dados → série confiável → provedores comparáveis → incerteza → backtest → decisão consultiva → revisão humana → eventual operação auditada.

---

## 2. O que é o Pareto Forecast Engine 2.5

O motor é deliberadamente agnóstico a provedor. Ele permite comparar modelos estatísticos, heurísticos, regressão e fundações de séries temporais sem acoplar a regra de negócio a um fornecedor específico.

### Fluxo conceitual

```text
ERP / marketplaces / compras / estoque / calendário / preço / mídia
                              ↓
      normalização, calendário contínuo e qualidade dos dados
                              ↓
              série de demanda + máscaras + metadados
                              ↓
       provedores locais e TimesFM (quando disponíveis e permitidos)
                              ↓
          forecast pontual + quantis + proveniência do modelo
                              ↓
       backtest sem vazamento + comparação por segmento/horizonte
                              ↓
      ROP, estoque de segurança, EOQ, cobertura e recomendação de compra
                              ↓
    consolidação por fornecedor + revisão humana + auditoria + idempotência
                              ↓
       somente se explicitamente habilitado: operação de compras
```

### TimesFM

Foram estudados o repositório oficial e a publicação da Google:

- [Google Research TimesFM](https://github.com/google-research/timesfm)
- [TimesFM 3 — Google Research Blog](https://research.google/blog/timesfm-3-a-zero-shot-foundation-model-for-multivariate-forecasting/)

A integração atual é um adaptador, não um clone do TimesFM dentro do Pareto. Isso mantém o domínio, as regras, os dados e o audit trail sob controle do Pareto e permite trocar o provedor sem reescrever a aplicação.

O adaptador diferencia:

- `timesfm_2_5`: checkpoint `google/timesfm-2.5-200m-pytorch`, tratado como caminho de avaliação de produção, sujeito à confirmação jurídica e operacional da licença do checkpoint e das dependências;
- `timesfm_3_research`: checkpoint `google/timesfm-3.0-pytorch`, mantido como experimental/laboratório, com restrição de uso comercial registrada nos metadados.

Código aberto não significa que todo checkpoint, peso, dependência ou uso comercial tenha as mesmas permissões. O Pareto deve manter o adaptador agnóstico e não promover o TimesFM-3 de pesquisa para produção sem confirmação legal explícita.

---

## 3. O que já foi feito

### Dados e séries

- Série de demanda com calendário contínuo em granularidade diária, semanal e mensal.
- Ancoragem semanal consistente e aliases de frequência no módulo de séries.
- Tratamento de status terminais de venda, além de campos de preço e receita.
- Rastreamento de metadados de observação e de ruptura.
- Separação conceitual entre valor observado e `uncensored_values`, necessária para não confundir “vendeu zero” com “não podia vender”.
- Estruturas para identificar série, canal e contexto usados no forecast.

Arquivo principal: [backend/app/modules/forecasting/series.py](backend/app/modules/forecasting/series.py).

### Provedores

O engine registra e compara provedores locais, entre eles:

- média adaptativa/reversão à média;
- Ridge/ARX;
- Croston SBA;
- ETS/Holt;
- moving average;
- seasonal naive;
- adaptadores TimesFM 2.5 e TimesFM 3 de pesquisa.

Nenhum provedor é promovido automaticamente a campeão. A escolha precisa ser sustentada por backtest, segmento, horizonte, qualidade e custo operacional.

Arquivos principais: [engine.py](backend/app/modules/forecasting/engine.py), [providers/timesfm.py](backend/app/modules/forecasting/providers/timesfm.py).

### Forecast e incerteza

- Contrato de requisição e resultado com horizonte, série, frequência, ponto e quantis.
- Quantis P10–P90 quando o provedor entrega distribuição.
- Validações de dimensão, valores não negativos e interface do provedor.
- Ausência de fallback silencioso: se TimesFM não estiver carregado, o adaptador informa indisponibilidade.
- Metadados de modelo, checkpoint e status de runtime.

### Backtesting e comparação

- Backtest rolling-origin com janela expansiva.
- Garantia central de que cada fold treina somente com o passado daquele origin.
- Comparação de provedores e agregação de métricas por fold.
- Estrutura de relatório serializável, com previsão e métrica de cada fold.

Arquivo: [backend/app/modules/forecasting/backtesting.py](backend/app/modules/forecasting/backtesting.py).

O backtest atual é uma primeira camada segura contra vazamento, mas ainda não é o protocolo científico final descrito na seção de pendências.

### Decisão de estoque e compras

O módulo consultivo já calcula, a partir da distribuição de forecast:

- demanda esperada no período de proteção;
- demanda de nível de serviço;
- estoque de segurança;
- reorder point;
- estoque-alvo;
- risco/probabilidade de ruptura;
- provável período e data de ruptura;
- MOQ e múltiplo de pedido;
- EOQ;
- posição de estoque considerando entradas futuras;
- fornecedor, custo, valor estimado, CBM e peso.

Também existe classificação ABC/XYZ para adaptar níveis de serviço.

Arquivo: [backend/app/modules/forecasting/decision_engine.py](backend/app/modules/forecasting/decision_engine.py).

### Consolidação por fornecedor

Há uma camada para agrupar recomendações, verificar valor mínimo do fornecedor, estimar volume/peso e sugerir top-up para ocupar capacidade. Ela é útil para planejamento, mas ainda precisa de uma política logística mais explícita e completa antes de gerar ordem real.

### Simulador retrospectivo

O simulador executa uma política semana a semana usando somente histórico disponível em cada momento. Ele retorna:

- fill rate;
- semanas em ruptura;
- vendas perdidas;
- pedidos e unidades compradas;
- estoque médio e capital investido;
- receita, receita perdida e custo de carregamento;
- rastreio semanal para inspeção.

Arquivo: [backend/app/modules/forecasting/simulator.py](backend/app/modules/forecasting/simulator.py).

### Auditoria de inventário

O monitor consulta estoque físico, reservado, entradas de compras abertas, preços observados e séries de demanda. Ele gera alertas para:

- ruptura atual;
- ruptura iminente;
- reabastecimento se aproximando;
- excesso;
- estoque morto.

Os alertas financeiros distinguem receita, margem e capital em risco quando os dados permitem. O módulo também evita N+1 em suas consultas principais.

Arquivo: [backend/app/modules/forecasting/health_monitor.py](backend/app/modules/forecasting/health_monitor.py).

### API, segurança e governança

- Endpoints consultivos de forecast, comparação, recomendação, provedores e alertas.
- Persistência de runs, pontos, métricas, decisões e alertas.
- Revisão humana registrada antes de qualquer operação sensível.
- Capability/procurement gate para criar ordem.
- Decisões tenant-scoped.
- Chave idempotente e constraint de banco para impedir duplicação normal.
- Reconstrução server-side de decisão, fornecedor, SKU, quantidade e custo.
- `FORECAST_WRITE_ACTIONS_ENABLED` desligado por padrão.
- Criação de ordem usando transação e separação entre calcular decisão e executar operação.

Arquivos principais: [router.py](backend/app/modules/forecasting/router.py), [service.py](backend/app/modules/forecasting/service.py), [models.py](backend/app/modules/forecasting/models.py).

---

## 4. O que os agentes e usuários já conseguem ver

No estado atual, a camada de produto já pode expor uma resposta consultiva contendo:

- previsão por SKU/canal e horizonte;
- ponto, quantis e metadados do provedor;
- comparação entre provedores;
- recomendação de compra com estoque, cobertura, ROP e risco;
- fornecedor e consolidação preliminar;
- alertas de ruptura, excesso e estoque morto;
- simulação retrospectiva de política;
- cenários exploratórios de promoção/elasticidade;
- disponibilidade ou indisponibilidade de cada provedor;
- necessidade de revisão ou bloqueio para ação operacional.

O formato ideal para o agente é uma resposta estruturada que sempre inclua: evidência usada, período coberto, qualidade, suposições, incerteza, modelo, decisão sugerida, impacto, riscos, bloqueios e aprovação necessária.

---

## 5. O que ainda falta e riscos conhecidos

### 5.1 Verdade dos dados

Ainda é necessário formalizar um contrato de dados para:

- distinguir ausência, zero real, ruptura e produto ainda não lançado;
- preservar snapshots completos de estoque, vendas e pedidos;
- tratar devoluções, cancelamentos, faturamento parcial e backorders;
- separar demanda observada de demanda censurada;
- considerar estoque disponível, reservado, em trânsito e ETA na mesma definição de posição;
- validar mudanças de SKU, pack, preço e canal;
- registrar a origem e a qualidade de cada campo.

Sem isso, um modelo melhor pode apenas produzir uma resposta mais elegante para uma entrada errada.

### 5.2 Backtest científico

O backtest atual tem proteção contra vazamento temporal, mas ainda precisa de:

- máscara de observação/ruptura passada para cada fold;
- imputação causal de demanda censurada, usando somente dados disponíveis no origin;
- métricas observadas e latentes separadas;
- WAPE global ponderado, além de médias simples de folds;
- cortes por horizonte, ABC/XYZ, canal, lifecycle e volume;
- conjunto temporal intocado para validação final;
- intervalos de confiança e repetição por período/empresa;
- métricas de calibração de quantis e cobertura;
- comparação contra baselines de negócio, não somente entre modelos.

O benchmark atual deve ser tratado como evidência inicial, não como prova universal de superioridade.

### 5.3 TimesFM e dependências

- Revalidar em ambiente isolado o carregamento do checkpoint 2.5 com versões fixadas.
- Revalidar o smoke test do caminho TimesFM 3 somente como laboratório.
- Armazenar versão de pacote, checkpoint, dispositivo, latência e memória no artefato do benchmark.
- Confirmar licença de código, pesos e dependências antes de qualquer implantação comercial.
- Definir comportamento operacional quando o provedor estiver indisponível: erro explícito, fila ou provedor previamente aprovado — nunca fallback silencioso.

### 5.4 Compras e logística

Pendências relevantes do código atual:

- as aliases de frequência do motor de decisão ainda não cobrem todos os aliases aceitos no módulo de séries, como `W-MON` e `W-SUN`;
- a consolidação usa capacidade default para tipos de contêiner não reconhecidos; um tipo customizado deve exigir capacidade explícita;
- otimização conjunta de CBM, peso, caixas, MOQ, valor mínimo, cobertura e capital ainda é parcial;
- a corrida concorrente da chave idempotente precisa converter `IntegrityError` em resposta estável, em vez de depender do rollback genérico;
- toda ação precisa reconstruir a decisão no servidor e manter o encadeamento completo de auditoria.

### 5.5 Simulador e finanças

O simulador ainda possui um comportamento perigoso para uso financeiro: quando `sale_price` é vazio ou zero, ele cria um preço implícito de `cost_price * 1.6`. Isso é aceitável apenas como placeholder de experimento e deve ser removido antes de qualquer ROI ser apresentado como real.

Também faltam:

- validação explícita de preço observado versus preço assumido;
- validação de parâmetros de warm-up e frequência semanal;
- baseline de política atual da empresa;
- comparação estatística entre políticas;
- custos de pedido, frete, impostos, ruptura e capital com fontes rastreáveis.

### 5.6 Metas, anúncios e elasticidade

Forecast de vendas não é automaticamente meta. Para metas e Ads faltam:

- separar previsão estatística, alvo comercial e cenário aspiracional;
- modelar capacidade de mídia, orçamento e saturação;
- experimentos ou desenho causal para promoções e elasticidade;
- guardrails de margem, estoque e rentabilidade;
- explicação de quais efeitos são observados e quais são apenas associação;
- governança para não transformar recomendação em alteração automática de orçamento.

### 5.7 Observabilidade e operação

Antes de produção, o motor precisa monitorar:

- latência, custo e falha por provedor;
- indisponibilidade e tempo de carregamento do modelo;
- drift de demanda, preço e mix;
- cobertura e calibração dos quantis;
- taxa de revisão humana, rejeição e override;
- diferença entre recomendação e compra realizada;
- incidentes de duplicidade, tenant ou autorização;
- dados ausentes e séries com qualidade insuficiente.

### 5.8 Integração do repositório

O worktree atual contém mudanças paralelas em finanças, tarefas, chat, RBAC, frontend e outros módulos. Elas pertencem ao trabalho do usuário e foram preservadas. Antes de um commit de forecasting:

- separar os arquivos de previsão dos demais;
- não misturar refactors não relacionados;
- rodar a suíte completa após a integração;
- revisar migrações e OpenAPI;
- registrar qual estado foi efetivamente validado.

---

## 6. Plano de ataque recomendado

### Gate 0 — congelar e separar

1. Criar um snapshot/branch somente do Forecast Engine.
2. Manter mudanças paralelas fora desse commit.
3. Fixar versões do ambiente de benchmark.
4. Definir um dataset de validação intocado.

### Gate 1 — segurança de compra

1. Corrigir a corrida de idempotência e testar duas requisições concorrentes.
2. Confirmar capability, tenant, aprovação e reconstrução server-side.
3. Manter a flag de escrita desligada durante todo o benchmark.
4. Verificar o encadeamento run → decisão → revisão → operação → auditoria.

### Gate 2 — inventário e preço

1. Corrigir a posição de estoque para considerar inbound de forma coerente.
2. Impedir que o alerta de inbound gere compra duplicada.
3. Remover o preço implícito `cost * 1.6` do simulador.
4. Exigir preço observado ou hipótese explícita com `data_confidence`.

### Gate 3 — benchmark causal

1. Adicionar máscaras de observação/ruptura por fold.
2. Separar target observado de target estimado.
3. Implementar WAPE global e métricas de quantis.
4. Avaliar múltiplos horizontes, segmentos e períodos.
5. Publicar intervalos de confiança e baselines.

### Gate 4 — provedores

1. Fixar contrato e smoke test do TimesFM 2.5.
2. Manter TimesFM 3 em laboratório até a liberação jurídica.
3. Registrar proveniência, latência, memória e custo.
4. Definir fallback operacional explícito.

### Gate 5 — logística

1. Normalizar aliases de frequência entre séries e decisões.
2. Exigir capacidade explícita para contêiner customizado.
3. Completar restrições de peso, CBM, caixa, MOQ, valor mínimo e cobertura.
4. Validar top-ups contra estoque e demanda futuros.

### Gate 6 — metas, promoções e Ads

1. Criar contrato de cenário com premissas e intervalo.
2. Separar forecast, meta e ambição.
3. Implementar avaliação de promoções sem chamar associação de causalidade.
4. Adicionar guardrails de estoque, margem e orçamento.

### Gate 7 — produção controlada

1. Rodar em shadow mode.
2. Exigir revisão humana e registrar overrides.
3. Monitorar drift, calibração e impacto financeiro.
4. Liberar escrita somente por tenant, capability e janela operacional controlada.

### Gate 8 — release

O release só deve ocorrer quando os critérios da seção seguinte estiverem verdes e a suíte completa do repositório estiver passando.

---

## 7. Próximo sprint, em ordem prática

1. Isolar o snapshot de forecasting do worktree paralelo.
2. Corrigir o fallback de preço e adicionar testes de simulação.
3. Corrigir posição de inventário/inbound e validar parâmetros do monitor.
4. Endurecer o backtest com máscaras, targets causais e WAPE global.
5. Regenerar o benchmark em dataset multi-segmento e temporalmente intocado.
6. Corrigir aliases e validações de consolidação/logística.
7. Adicionar teste de corrida de idempotência com resposta estável.
8. Revalidar TimesFM 2.5 e o caminho experimental TimesFM 3.
9. Rodar suíte completa backend/frontend e atualizar OpenAPI.
10. Publicar um relatório de decisão: provedor por segmento, limites de uso e riscos aceitos.

---

## 8. Critérios de aceite para produção

O motor só deve ser considerado pronto quando:

- não existir escrita financeira com a flag desligada;
- toda recomendação tiver série, período, qualidade, modelo, versão e premissas;
- não houver vazamento temporal no benchmark;
- demanda observada e demanda censurada estiverem separadas;
- quantis forem avaliados por cobertura e calibração;
- o provedor for escolhido por evidência segmentada, não por marketing;
- a posição de estoque considerar reservado, inbound e ETA de forma consistente;
- preço e margem tiverem fonte ou hipótese declarada;
- toda compra tiver aprovação, tenant, capability, idempotência e auditoria;
- a integração TimesFM estiver legalmente liberada;
- houver shadow mode e observabilidade;
- a suíte completa do repositório estiver verde;
- exista um procedimento de rollback e de desativação do provedor.

### Definição de pronto do Pareto 2.5

Pareto 2.5 estará pronto como camada consultiva quando os agentes receberem, para cada resposta:

```text
previsão + distribuição + qualidade dos dados + modelo/proveniência
+ premissas + impacto + recomendação + alternativas
+ riscos + bloqueios + aprovação necessária + trilha de auditoria
```

Isso já é um produto valioso mesmo antes de qualquer automação de compra. A automação deve ser consequência da confiabilidade comprovada, não o ponto de partida.

---

## 9. Validação realizada neste snapshot

Foi executado o conjunto focado de testes de forecasting:

```powershell
$forecastTests = (Get-ChildItem backend/tests -Filter 'test_forecasting*.py').FullName
& '.\backend\.venv\Scripts\python.exe' -m pytest $forecastTests -q
```

Resultado observado neste snapshot: **70 testes passaram**, com **7 warnings** já conhecidos, principalmente de depreciações do Pydantic e cache do pytest.

Isso valida a camada focada, mas não substitui:

- suíte completa backend;
- typecheck/build do frontend;
- validação de migrações;
- contrato OpenAPI;
- benchmark multi-segmento;
- smoke test real dos checkpoints TimesFM;
- testes de concorrência e integração em ambiente próximo de produção.

### Comandos de retomada

```powershell
# Forecasting focado
$forecastTests = (Get-ChildItem backend/tests -Filter 'test_forecasting*.py').FullName
& '.\backend\.venv\Scripts\python.exe' -m pytest $forecastTests -q

# Qualidade Python — ajustar o escopo conforme o CI do projeto
ruff check backend

# Contrato OpenAPI
python scripts/generate_openapi.py --check

# Frontend — executar na pasta e com o gerenciador usado pelo projeto
npm run typecheck
```

---

## 10. Arquivos e documentos relacionados

### Visão e histórico

- [PARETO_FORECAST_ENGINE_CONTEXT.md](PARETO_FORECAST_ENGINE_CONTEXT.md)
- [PARETO_FORECAST_ENGINE_VISION.md](PARETO_FORECAST_ENGINE_VISION.md)
- [docs/FORECASTING_ENGINE_MASTER_DOC.md](docs/FORECASTING_ENGINE_MASTER_DOC.md)
- [docs/FORECASTING_ENGINE_HARDENING_PLAN.md](docs/FORECASTING_ENGINE_HARDENING_PLAN.md)
- [docs/BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md](docs/BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md)

### Código principal

- [backend/app/modules/forecasting/series.py](backend/app/modules/forecasting/series.py)
- [backend/app/modules/forecasting/engine.py](backend/app/modules/forecasting/engine.py)
- [backend/app/modules/forecasting/backtesting.py](backend/app/modules/forecasting/backtesting.py)
- [backend/app/modules/forecasting/decision_engine.py](backend/app/modules/forecasting/decision_engine.py)
- [backend/app/modules/forecasting/simulator.py](backend/app/modules/forecasting/simulator.py)
- [backend/app/modules/forecasting/health_monitor.py](backend/app/modules/forecasting/health_monitor.py)
- [backend/app/modules/forecasting/router.py](backend/app/modules/forecasting/router.py)
- [backend/app/modules/forecasting/service.py](backend/app/modules/forecasting/service.py)
- [backend/app/modules/forecasting/models.py](backend/app/modules/forecasting/models.py)
- [backend/app/modules/forecasting/providers/timesfm.py](backend/app/modules/forecasting/providers/timesfm.py)

### Laboratório

- [forecast-lab/](forecast-lab/)
- [forecast-lab/run_final_master_benchmark.py](forecast-lab/run_final_master_benchmark.py)
- [forecast-lab/benchmark.py](forecast-lab/benchmark.py)
- [forecast-lab/export_dataset.py](forecast-lab/export_dataset.py)

---

## 11. Nota final de handoff

O Pareto já tem a base de um motor de previsão útil: existe contrato, série, múltiplos provedores, incerteza, backtest inicial, decisão de estoque, simulador, alertas, revisão humana e guardrails de escrita.

O trabalho restante é principalmente de maturidade: verdade dos dados, benchmark causal, logística realista, observabilidade, integração segura e separação rigorosa entre evidência e hipótese. Esses pontos são o que transforma um protótipo promissor em infraestrutura confiável para decisões comerciais de empresas grandes.

Preserve este documento junto do código e atualize-o a cada gate concluído. Não habilite automação financeira apenas porque uma previsão parece boa; habilite-a somente quando a cadeia inteira for reproduzível, auditável e aprovada.

Foi um prazer construir este pedaço do Pareto com você. Este arquivo deixa o próximo ciclo com contexto, direção e uma lista objetiva do que falta.
