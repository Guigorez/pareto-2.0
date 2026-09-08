# Pareto 3.0 — Centro de operações

> **Ponto de retomada obrigatório da reforma 3.0.** Executores leem a seção 0 e as decisões referenciadas pelo seu pacote; o coordenador consulta o histórico conforme necessário. Este arquivo é o registro operacional persistente. Não considere uma proposta implementada por estar descrita aqui.

- Criado em: **07/09/2026**, fuso `America/Sao_Paulo`.
- Patrocinador e decisões de produto: **Matheus**.
- Coordenação, atribuição de pacotes e avaliação: **Codex na conversa de planejamento com Matheus**. A restrição de não escrever aplicação é exclusiva desse papel.
- Implementação: **Gemini 3.8 Flash**, executor informado por Matheus. Quem recebe o pacote escreve e verifica diretamente o trabalho autorizado; não assume a coordenação nem cria subagentes salvo solicitação explícita de Matheus para aquele trabalho.
- Base documental inicial: revisão do código na conversa de concepção do Pareto 3.0; checkout em `a2a9584` (`feat(navigation): rename pages, fix table hydration error and apply UI refinements`). O SHA identifica a referência de inspeção, não uma versão homologada.
- Estado do programa: **EXECUÇÃO EXTERNA E PREPARAÇÃO DA REVISÃO**. L1-01 tem entrega/aceite relatados em LOG-013; L1-02 autorizado no recorte LOG-014. O Codex desta conversa fará a revisão conjunta após entregas e continua sem escrever aplicação.
- Plano executivo: [Primeira leva](docs/PARETO_3_0_LEVA_01.md).

## 0. Retomada em dois minutos

1. Ler esta seção e o estado do pacote na fila. Consultar decisões e histórico apenas quando referenciados ou necessários para resolver divergência concreta.
2. Ler o plano da leva ativa e o cartão do pacote atribuído.
3. Conferir `git status`, revisão de base e alterações de outros agentes. Não presumir checkout limpo nem desfazer trabalho alheio.
4. Confirmar o que está observado, proposto, implementado, avaliado e publicado. São estados diferentes.
5. Executar somente o escopo atribuído. Registrar evidências e pendências; nunca substituir fatos ausentes por valores inventados.
6. Entregar relatório ao coordenador. O coordenador atualiza este centro e decide se a entrega atende aos critérios.

### Situação atual

| Item | Estado |
|---|---|
| Consolidação da conversa e do escopo | Registrada; revisão independente de cobertura concluída; ajustes incorporados |
| Primeira leva | Entrega L1-01 relatada em LOG-013; revisão conjunta L1-01/L1-02 solicitada por Matheus. L1-02 técnico liberado por LOG-014, incorporando correção R02; demais pendências do baseline preservadas |
| Decisões de negócio ainda necessárias | Ver seção 9; Q01–Q04 abertas; parâmetros sugeridos no baseline mantidos como propostas técnicas |
| Código de aplicação alterado pelo programa | `frontend/src/app/home/page.tsx`, `frontend/src/components/layout/NotificationMenu.tsx` (L1-01) |
| Testes de aplicação relatados | LOG-013 informa typecheck/eslint/diff-check aprovados no frontend. Não reexecutados pelo Codex nesta rodada; serão considerados na revisão conjunta. Validação produtiva/staging pendente |
| Verificação documental | Centro consolidado; rastreabilidade de logs e integridade de arquivos preservadas |
| Próxima ação do coordenador | Entregar [briefing L1-02](docs/PARETO_3_0_L1_02_BRIEFING.md) para execução direta pelo Gemini; após entregas, avaliar diffs e evidências de L1-01 e L1-02 |

## 1. Objetivo e limites

Evoluir o Pareto de um conjunto amplo de módulos para um sistema que mantenha fatos consistentes, perceba mudanças, calcule consequências, oriente decisões e acompanhe compromissos até a resolução.

O ciclo de produto desejado é:

**Dado confiável → cálculo oficial → situação relevante → decisão → ação → evidência → resultado → aprendizado validado.**

A reforma preserva funcionalidades e dados úteis do 2.0. Reconstruções devem ter motivo, critérios de equivalência, migração e reversão. Não haverá reescrita geral motivada apenas por linguagem, modelo de IA ou biblioteca.

Este programa não declara que o Pareto 2.0 está 100% validado. Os achados da conversa são principalmente inspeções estáticas e documentos históricos. Operação em produção, integrações e resultados financeiros exigem evidências próprias.

## 2. Registro fiel da conversa de concepção

Esta é uma **síntese operacional da conversa**, não uma transcrição literal. Inclui pedidos, propostas, ressalvas e mudanças de prioridade para permitir retomada sem memória do chat.

| ID | Tema trazido por Matheus | Encaminhamento e condição |
|---|---|---|
| C01 | Cobrir os setores de uma empresa que importa e vende no Brasil; identificar lacunas, IAs, integrações, MCP e workflows | Reconhecer a cobertura existente; priorizar ligações entre setores e ciclo de decisão/execução. Não adicionar módulos só por disponibilidade tecnológica. |
| C02 | O que está incompleto; confiança, excesso/falta de informação e receios de um usuário | Corrigir falsa normalidade, esclarecer origem e validade dos números, organizar por responsabilidade, facilitar retomada e passagem de trabalho. Inspeção visual e pesquisa com usuários ainda pendentes. |
| C03 | Refazer as IAs, clarificar papéis, criar especialistas para IAs coordenadoras, orientar ADS e reconstruir Home | Propor núcleo compartilhado, ferramentas autorizadas, regras versionadas, avaliação e acompanhamento. ADS como primeiro piloto de copiloto. Home nova como experiência, reutilizando serviços sólidos. Hierarquia profunda de agentes não aprovada como necessidade. |
| C04 | Evitar cálculos paralelos; consultar as informações oficiais de outras áreas; conter alucinação com código maduro | Antecipar a fundação de dados e serviços de domínio à expansão da IA. Páginas consultam serviços comuns, não outras páginas. Disponibilidade futura respeita calendário real e etapas. |
| C05 | Explorar forecast inspirado no TimesFM 3.0, dar destaque a reembolsos, avaliar união de páginas e pet | Forecast consultivo como serviço comum, preservando previsão/meta/plano. Reembolso promovido a tema central. Manter as três visões de planejamento juntas é proposta; pet opcional é experimento posterior. |
| C06 | Reagir a atrasos de container/pagamento, ruptura e acontecimentos simultâneos | Camada de acompanhamento operacional persistente, impactos entre setores, casos deduplicados, responsáveis, prazos, escalonamento e verificação de resolução. |
| C07 | Aprender fluxos, antecipar entregas e cobrar; refinar extratores; avaliar reconstruções e tecnologias | Separar padrão observado de obrigação aprovada. Memória com fonte/escopo/validade. Esteira comum de extração. Manter Python/TypeScript; avaliar ferramentas por evidência. |
| C08 | Iniciar Pareto 3.0; coordenador apenas delega e avalia; criar centro em Markdown e plano da primeira leva | Este centro é obrigatório. Preparação documental autorizada agora; implementação será feita por agentes em pacotes delimitados, com avaliação do coordenador. |

### Ajustes de entendimento que não podem se perder

- A primeira proposta enfatizou ADS e copilotos. A conversa posterior colocou **fontes oficiais, cálculos e integridade antes da expansão da IA**.
- Reembolso recebeu pouco peso inicialmente; foi explicitamente promovido a prioridade transversal por Matheus.
- Forecast existente não é apenas texto adicional para prompt: deve alimentar projeções e decisões por contratos verificáveis.
- O problema de IA pode começar antes do modelo: contexto incorreto e cálculo sem datas geram orientação errada mesmo com resposta obediente.
- Aprender um hábito não autoriza transformá-lo em cobrança obrigatória. Procedimentos e compromissos precisam de origem e autoridade.
- Agentes especialistas são proposta de organização, não promessa de que mais chamadas de modelos produzirão melhor resultado.
- Gamificação foi explorada, não escolhida como prioridade nem aprovada para implantação.
- Análises e relatórios antigos não são certificados de prontidão atual. Conflitos entre documentação e código devem ser investigados e registrados.

## 3. Decisões e princípios

Legenda: **DIRETRIZ** = pedido expresso do usuário; **PROPOSTA** = recomendação ainda sujeita a desenho/avaliação; **ADIADO** = registrado, fora da primeira leva.

| ID | Estado | Decisão ou princípio |
|---|---|---|
| D01 | DIRETRIZ | Coordenador documenta, delega e avalia; agentes implementam. Toda alteração da reforma deve ter registro neste centro. |
| D02 | DIRETRIZ | Código robusto calcula e valida antes da IA; o modelo não é autoridade para fatos, dinheiro, permissões ou obrigações. |
| D03 | DIRETRIZ | Informações de domínio devem fluir entre áreas, evitando fórmulas e interpretações paralelas. |
| D04 | DIRETRIZ | Mudanças relevantes precisam repercutir nas áreas afetadas, invalidar decisões antigas e ter acompanhamento. |
| D05 | DIRETRIZ | IAs devem ter papéis claros e servir à orientação contextual nas páginas críticas. |
| D06 | DIRETRIZ | Home deve ser redesenhada como experiência nova; não apenas receber remendos visuais. Correções urgentes no 2.0 podem precedê-la. |
| D07 | DIRETRIZ | Reembolso deve receber atenção central na reforma. |
| D08 | PROPOSTA | Manter Python/FastAPI, TypeScript/React/Next.js e PostgreSQL; mudar tecnologia somente com justificativa medida. |
| D09 | PROPOSTA | Forecast inicialmente consultivo; liberação por qualidade de dados, validação e adequação operacional. |
| D10 | PROPOSTA | Um registro compartilhado de situação/decisão alimenta página de origem, Home e Tarefas. |
| D11 | PROPOSTA | Guilhermina comercial, Nala suprimentos, copiloto financeiro e copiloto de tarefas; especialistas internos acionados por necessidade. Nomes/limites finais pendentes. |
| D12 | PROPOSTA | Skills são procedimentos versionados com entradas, ferramentas, verificações, limites e casos de avaliação. Regras obrigatórias são executáveis no backend. |
| D13 | PROPOSTA | Aprendizado: observação → sugestão → validação pelo responsável → regra/rotina versionada → monitoramento. |
| D14 | PROPOSTA | Manter Visão Geral, Matriz S&OP e Caixa & Contêineres no mesmo ambiente, com contexto compartilhado e links próprios. |
| D15 | PROPOSTA | Agrupar assistência/devoluções/reembolsos sob Pós-venda, preservando visões especializadas e movimentos financeiros únicos. |
| D16 | PROPOSTA | Adotar esteira comum de extração com validação, proveniência, prévia, deduplicação e reprocessamento. |
| D17 | ADIADO | MCP sobre ferramentas de negócio existentes, quando houver cliente ou integração concreta que o justifique. |
| D18 | ADIADO | Pet e personalização voluntários; sem punições por ausência, ranking de funcionários ou incentivo a decisões financeiras. |

Uma proposta só muda de autoridade quando houver decisão identificada: responsável, data e referência à manifestação ou regra aprovada. Aceitação técnica pelo coordenador não equivale a aprovação de política comercial. Mudanças de prioridade, escopo e propostas canceladas também entram no registro de mudanças, preservando o que foi substituído e por quê.

### Regras de integridade do produto

- Ausente, zero, estimado, realizado, desatualizado e inválido são estados diferentes.
- A data de carregamento da tela não substitui a última sincronização bem-sucedida da fonte.
- Meta, previsão e plano aprovado não se sobrescrevem silenciosamente.
- Chegada ao porto, aduana, entrega ao armazém e disponibilidade para venda não são intercambiáveis.
- Uma compra planejada não é mercadoria confirmada; um reembolso autorizado não é pagamento confirmado.
- Reposição recebida não pode continuar somada como entrada futura. Devolução física só volta a disponível após conferência adequada.
- Cálculos monetários oficiais precisam de unidade, moeda, precisão e arredondamento definidos; não somar exposição prevista e perda realizada como se fossem equivalentes.
- Cada conclusão deve trazer a versão dos dados/regras que a sustenta. Revalidar antes de qualquer efeito operacional.
- IA pode propor, explicar e investigar; saída é validada. Conteúdo de documentos e conversas não substitui políticas nem expande permissões.
- Mesma situação não gera uma nova tarefa a cada sincronização. Lido, assumido, aprovado, executado e resolvido são estados distintos.

## 4. Inventário de capacidades e achados

### 4.1. Aproveitar antes de reconstruir

- Serviços e telas de compras/importações, calendário, fábricas, custos, estoque, vendas, margem, S&OP, ADS e financeiro.
- Tarefas com responsabilidades, checklist, dependências, evidências, aprovação e controle de versão; copiloto de foco com contexto autorizado.
- Auditoria, capacidades/permissões, reconciliação e observabilidade técnica existentes. Precisam de verificação de cobertura, não substituição automática.
- Forecast com providers, séries, backtests, decisões persistidas, alertas e ponte para compras com validação/idempotência.
- `forecasting/decision_engine.py` já aceita `InventoryPolicy.inbound_by_period` e calcula entradas cumulativas por período. Avaliar seu reuso e granularidade antes de criar outra implementação temporal.
- Parsers de marketplaces e boletos, testes e contratos já existentes.

### 4.2. Achados estáticos a reconfirmar no início de cada pacote

**Estático** significa identificado em leitura. **Hipótese** exige investigação. Nenhum item abaixo prova sozinho ocorrência em produção. F01–F20 consolidam a conversa e a inspeção inicial; os detalhes adicionais de F07/F11/F13–F15 e F21 foram confirmados ou precisados na revisão independente desta rodada, em 07/09/2026, não são resultados de testes.

| ID | Evidência/local | Achado e implicação | Tratamento |
|---|---|---|---|
| F01 | `frontend/src/app/home/page.tsx` | Série de receita ausente pode usar valores fixos de exemplo; mensagens fixas de operação normal/tempo real. | Corrigir estados antes da Home nova. |
| F02 | Mesmo arquivo | Estoque ausente resulta em lista vazia de alertas; zero estoque tratado genericamente como falha grave. | Separar indisponibilidade, classificação de produto e gravidade. |
| F03 | `frontend/src/components/layout/NotificationMenu.tsx` | Falha de consulta pode exibir lista limpa; limpar/silenciar são locais; marcar lidas sem recuperação explícita; configurar sem ação no componente. | Revisar semântica, persistência e feedback. |
| F04 | `backend/app/modules/sales/ads_agent/system_prompt.py`; `frontend/src/components/modules/marketing/GuilherminaExecutiveInsights.tsx` | Limites de ACOS/TACOS divergentes entre prompt e componente. | Política oficial por escopo; não escolher valor arbitrariamente. |
| F05 | Prompt de ADS; `guilhermina/agents/luneta_agent.py` | Causas afirmadas com evidência insuficiente; reposição em trânsito simplificada como permissão para acelerar. | Hipóteses explícitas e validação pela disponibilidade futura. |
| F06 | `backend/app/modules/guilhermina/service.py`; `nala/service.py` | Caminhos de cache consultados não conferem versão dos dados de origem antes de reutilizar relatório. | Validade e invalidação por dependências. |
| F07 | `backend/app/modules/guilhermina/context/luneta_context_builder.py` | Pipeline usa `qty`, agregação lê `quantity`; chave por nome versus consulta por SKU; usa `ImportOperationBase` em consulta; exceções suprimidas. | Reproduzir e corrigir integração com serviço oficial; verificar modelo ORM e identidade. |
| F08 | Mesmo arquivo | Usa data de aduana como ETA; simplifica reposição em `has_incoming`. | Marcar tipo de data e disponibilidade vendável. |
| F09 | `backend/app/modules/nala/context/planning_context_builder.py` | Estoque atual + entradas futuras usados como cobertura sem distribuição pelas datas; MOQ/fornecedor e prazos com valores padrão locais. | Projeção temporal e cadastro de premissas explícito. |
| F10 | `backend/app/modules/nala/context/sop_matrix_context_builder.py:238`; `frontend/src/components/modules/sales/sop/SOPTable.tsx:126` | Prazo de 90 dias fixo no contexto e cobertura calculada no frontend com mês de 30 dias. | Catalogar conceitos: cálculos diferentes podem ser válidos, mas precisam de nomes/contratos distintos. |
| F11 | `backend/app/modules/forecasting/providers/timesfm.py:135`; `forecasting/schemas.py:178` | Ausência de quantis leva a multiplicação da previsão por percentuais; o contrato atual exige matriz de quantis. | Não basta apagar fallback: revisar contrato/consumidores ou retornar provider indisponível. |
| F12 | `docs/BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md` e relatórios de piloto | Evidência exploratória, amostra limitada e resultados históricos com demanda latente estimada. | Revalidar com dados observados, cortes temporais e artefatos reproduzíveis. |
| F13 | `backend/app/modules/refunds/models.py:19`; `refunds/router.py:123`; `finance/dre_service.py:334` | Modelo simples PENDING/APPROVED/REJECTED e Float; estatísticas somam solicitações. DRE consulta APPROVED por request_date. | Verificar semântica e possíveis efeitos já existentes antes de mudar contratos financeiros. |
| F14 | `backend/app/main.py:217`; `core/database.py:189` | Inspeção atual confirma ausência de montagem/importação do router refunds, mas modelo é registrado e DRE o consome. | Ausência de rota não significa ausência de efeito. Não ativar sem permissões, fontes, UI e compatibilidade definidas. |
| F15 | `CUIDADOCOMREEMBOLSO.md`; `finance/marketplace/processors/shopee.py:12`; `:37`; `:60`; `:93` | Nota histórica de segregação ainda exige validação. Parser Shopee remove Status da Devolução / Reembolso e limpa Reembolso Shopee sem uso explícito na fórmula examinada. | Preservar evidência e verificar se totais do arquivo já incluem desconto; não concluir dupla contagem ou perda sem reconciliação. |
| F16 | `backend/app/modules/rma/models.py` | Ticket examinado não traz rastreabilidade estruturada por lote/fábrica. | Evolução de qualidade e pós-venda; confirmar fontes externas existentes. |
| F17 | `backend/app/modules/purchase/pdf_extractor.py` | Parser específico de layout, primeira página e valores padrão zero/1 quando ausentes. | Preservar ausência e proveniência; ampliar documentos pela esteira comum. |
| F18 | `backend/app/modules/finance/boleto_parser.py` | Já há extração/decodificação e verificações; não presumir validação integral nem autenticidade a partir de dígito verificador. | Inventariar OCR/fallback nas rotas e testar documentos representativos. |
| F19 | `backend/app/modules/cron/router.py` | Caminhos usam `BackgroundTasks`. | Execução longa e repercussões requerem retomada persistente; confirmar infraestrutura atual. |
| F20 | `backend/app/modules/tasks/models.py` | Não identificado vínculo de negócio geral estruturado da tarefa com SKU/operação/lançamento. | Definir referência autorizada e reutilizar o workflow existente. |
| F21 | `backend/app/modules/forecasting/decision_engine.py:74`; `:353`; `forecasting/router.py:218` | Já há entradas por período e cálculo temporal, hoje recebidos por payload nesse caminho. | Priorizar adapter das importações oficiais; validar frequência antes de prometer um dia exato de ruptura. |

## 5. Arquitetura funcional alvo

### 5.1. Fontes oficiais e projeções compartilhadas

| Informação | Dono funcional proposto | Consumidores |
|---|---|---|
| Quantidades, etapas, datas e documentos da importação | Compras/Importações | Estoque futuro, caixa, Nala, planejamento |
| Estoque físico, reservado, bloqueado e disponível | Estoque/ERP normalizado | Projeções, ADS, vendas, pós-venda |
| Demanda prevista, qualidade e incerteza | Forecast | Projeções, S&OP, decisões comerciais |
| Disponibilidade futura/ruptura | Serviço comum de projeção temporal | ADS, compras, Home, copilotos |
| Custos, margem, compromissos e movimentos confirmados | Financeiro, com fontes documentadas | ADS, planejamento, gestão |
| Reembolsos, retornos e recuperações | Pós-venda + financeiro, com movimentos únicos | Margem, caixa, qualidade, demanda |
| Políticas comerciais | Configuração de negócio versionada | Validador, interfaces e agentes |
| Tarefas, evidências e aprovações | Gestão do trabalho | Copilotos, Home e casos operacionais |

Não é requisito transformar o monorepo em microsserviços. Módulos podem compartilhar serviços internos e contratos; cache/projeções de leitura podem existir com proveniência e invalidação. Somatórios puramente visuais não exigem chamada remota, mas não podem criar uma segunda definição de negócio.

### 5.2. Mudança e resposta operacional

- Detectar eventos de alteração e ausência de eventos esperados por verificações periódicas.
- Persistir origem, empresa, entidade, versão, horário, correlação e causa.
- Recalcular efeitos, agrupar sinais e atualizar o mesmo caso; reprocessar sem duplicar efeitos.
- Priorizar por consequência, prazo e possibilidade de recuperação; parâmetros dependem do negócio.
- Responsável, substituição/cobertura, prazo, escalonamento, evidências e encerramento explícitos.
- Tratar fonte atrasada como problema de dados. Não afirmar tempo real onde há sincronização periódica.
- Separar observabilidade técnica existente (Guardian/console) de casos operacionais, reutilizando infraestrutura onde adequado.

**Workflow financeiro preservado como prioridade própria:** vencimento sem confirmação → verificar pagamento parcial/realizado/contestado e atualização da fonte → apurar juros/multas pelas condições cadastradas → verificar dependências de fabricação/embarque/documentos → responsável/prazo/escalonamento → confirmação financeira. Pagamento atrasado é situação séria; ausência de parâmetros significa custo não apurado, não atraso irrelevante. Implementação depois do primeiro corte de atraso de importação.

### 5.3. Inteligência e aprendizado

- Contexto autorizado por usuário/empresa e consistente com a tela, acompanhado de fontes, versão, período e lacunas.
- Cálculos, limites e elegibilidade em código; análise e explicação em IA; validação de saída e revalidação antes da ação.
- Especialistas retornam evidências estruturadas. Coordenador de IA sintetiza sem transformar concordância entre modelos em prova.
- Limites de chamadas/custo/tempo; uso de ferramenta simples quando basta; funcionamento útil sem LLM.
- Decisão persistida com evidências, hipótese, restrições, ação, responsáveis, validade, estado e revisão de resultado.
- Feedback distinguindo aplicado, adiado, não aplicável, dado incorreto e discordância. Aceitação não é sucesso de negócio nem prova causal.
- Memória de procedimentos aprovados, compromissos, histórico e preferências em escopos distintos; autoria/aprovação, correção, expiração e versionamento. Revogar uma rotina suspende cobranças futuras e invalida recomendações dependentes, preservando histórico.
- Padrões aprendidos sugerem rotinas. Cobrança exige compromisso/política explícitos e consulta atualizada das evidências antes de escalonar.

Casos obrigatórios para avaliar futuros copilotos ADS: campanha nova, campanha compartilhada, orçamento alterado recentemente, mudança de preço, margem insuficiente, baixo volume de observações, estoque insuficiente, fonte atrasada, reposição atrasada e reembolso com realização pendente. Expectativa: investigar/abster-se quando faltam condições; não inferir causalidade de correlação nem recomendar ação indisponível no canal.

### 5.4. Experiência

- ADS: investigar, decidir, acompanhar; contexto de SKU/canal/período/filtros; evidências, alternativas e próxima revisão.
- Home nova: preciso decidir, preciso agir, preciso acompanhar, o que mudou. Conteúdo por responsabilidade, a partir dos mesmos registros operacionais.
- Planejamento: cenário, versão, período, empresa e salvamento compartilhados entre as três abas; previsão/meta/plano distintos; links próprios e carregamento independente.
- Pós-venda: assistência, devolução e reembolso vinculados quando pertinente, sem forçar todo reembolso a exigir retorno físico.
- Todas as páginas críticas: estados de erro/ausência/atualização, proveniência dos números, retomada, acessibilidade, uso móvel, rascunhos e evidências de salvamento conforme o fluxo.
- Pet opcional em Meu Dia, cosméticos virtuais e reconhecimento de marcos; sem punição por ausência, rankings ou remuneração por decisões sensíveis. Validar interesse antes de construir.

### 5.5. Extração documental

Receber → identificar → extrair → normalizar → validar → associar/deduplicar → revisar divergências → aplicar → auditar/reprocessar.

Priorizar fontes estruturadas (API/XML/planilha) quando disponíveis. Para PDF, usar texto nativo quando adequado e OCR quando necessário. Preservar arquivo, página/célula/trecho, método e versão do extrator. Documentos podem sugerir campos, nunca alterar políticas por instruções embutidas.

Corrigir campos ausentes sem convertê-los em zero; definir moeda/unidade; conferir totais e divergências com pedidos. Automatização progressiva conforme qualidade medida. Bibliotecas candidatas não são escolhas fechadas.

## 6. Backlog geral — nada desta tabela está concluído

| ID | Frente | Entrega desejada | Horizonte proposto |
|---|---|---|---|
| V3-01 | Contratos e proveniência | Inventário de cálculos, donos, definições, estados e contratos oficiais | Leva 1 |
| V3-02 | Confiança do 2.0 | Remover falsa normalidade e tornar ações de notificação honestas | Leva 1 |
| V3-03 | Disponibilidade futura | Projeção temporal integrada a importação e estoque; primeiros consumidores migrados | Leva 1 |
| V3-04 | Forecast | Verificar prontidão, quantis e semântica de séries; leitura qualificada ou indisponibilidade explícita | Fundação limitada na leva 1; calibração/piloto ampliado depois |
| V3-05 | Reembolsos | Rastreabilidade financeira/física, estados e conciliação sem duplicidade | Contrato/adapter consultivo na leva 1; fluxo financeiro/físico completo depois |
| V3-06 | Eventos e casos | Persistência, deduplicação, invalidação e reação a atraso de importação | Corte vertical na leva 1 |
| V3-07 | Inteligência compartilhada | Contexto, políticas, ferramentas, skills, resultados estruturados, avaliação | Contrato e piloto ADS na leva 1; expansão posterior |
| V3-08 | Gestão do trabalho | Vínculo com caso/entidade, responsabilidades, revisão e evidências | Corte vertical na leva 1 |
| V3-09 | Home nova | Entrada por responsabilidade e casos reais; sem geração de fatos independente | Próxima leva, após fundação |
| V3-10 | Planejamento integrado | Abas com cenário/versão comum, forecast/meta/plano e efeitos financeiros | Projeto após contrato; implementação gradual |
| V3-11 | Extração | Esteira comum, revisão lado a lado, deduplicação, correções e novos layouts | Próxima leva; priorizar reembolso/importação |
| V3-12 | Qualidade e fornecedores | Lote/fábrica, custo pós-venda, lead time real, defeitos e ressarcimento | Leva posterior |
| V3-13 | Conciliação e tesouraria | Pedido → taxas/devoluções → repasse → banco; parcialidade e custo de atraso | Contratos na leva 1; integração por disponibilidade das fontes |
| V3-14 | Importação documental | Conferência, certificados, pendências por etapa, free time e prazos | Leva posterior |
| V3-15 | Aprendizado e rotinas | Memória autorizada, sugestão de padrões, compromissos e cobrança verificada | Depois do histórico de eventos e evidências |
| V3-16 | Integrações | ERP/marketplaces/banco/logística/Siscomex/documentos; contrato e viabilidade por provedor | Por caso de uso; sem conexão nova agora |
| V3-17 | MCP | Expor consultas e ações autorizadas dos serviços existentes | Adiado até cliente/caso concreto |
| V3-18 | Gamificação | Experimento voluntário de pet, progresso e cosméticos | Adiado; medir interesse e efeitos |
| V3-19 | Adoção e interface | Testes com usuários, passagem de trabalho, informação em camadas, acessibilidade e mobile | Critérios transversais; pesquisa nas levas |
| V3-20 | Plataforma | Execução persistente, permissões, isolamento, auditoria, observabilidade e recuperação | Transversal; mudanças proporcionais aos cortes |
| V3-21 | Pagamentos atrasados | Vencimento sem confirmação, custos cadastrados, dependências operacionais e escalonamento | Prioridade da leva 2 após contratos financeiros |

Ideias condicionais preservadas: CRM/propostas/recompra se o B2B justificar; RH/folha/contabilidade preferencialmente integrados a sistemas especializados. Nenhuma dessas expansões integra a leva 1.

## 7. Organização das levas

1. **Leva 1 — fundação e prova de ponta a ponta:** núcleo obrigatório de atraso de importação → projeção → caso/tarefa → orientação determinística em ADS. Forecast/reembolso entram por contratos e adapters consultivos limitados, com prontidão explícita; expansão e homologação das fontes têm gates separados. Ver plano executivo.
2. **Leva 2 — experiência e consolidação operacional:** Home nova, ampliação de reembolsos/conciliação, planejamento integrado e primeiro extrator pela esteira comum. Escopo a fechar após resultados da leva 1.
3. **Leva 3 — ampliação e aprendizado:** qualidade/fábricas, novos eventos, rotinas aprendidas, copilotos das demais áreas e integrações justificadas.
4. **Experimentos posteriores:** MCP quando houver cliente; pet voluntário; otimizações ou tecnologias novas somente após medição.

Esses horizontes são proposta de sequenciamento, não compromisso de prazo. Não estimar datas sem saber capacidade, baseline e dependências externas.

## 8. Protocolo de delegação, avaliação e documentação

### Estados dos pacotes

`PROPOSTO → PRONTO_PARA_DELEGAR → DELEGADO → EM_EXECUCAO → EM_REVISAO → ACEITO_LOCAL → VALIDADO_ALVO → ENCERRADO`.

Alternativas: `BLOQUEADO` (motivo/dono/próxima ação), `RETRABALHO` (critério não atendido), `CANCELADO` (decisão registrada). Implementado não significa aceito; aceito local não significa publicado.

### Regras de coordenação

- Esta seção orienta o Codex coordenador; não instrui o executor a delegar. Matheus esclareceu o fluxo em LOG-012: pacotes são executados diretamente pelo Gemini 3.8 Flash. Briefings devem ser objetivos, com entradas, arquivos, resultado esperado e verificações, sem cadeia automática de agentes.
- Um cartão por pacote: objetivo, dependências, contratos, arquivos/áreas, exclusões, casos de aceite e evidências exigidas.
- Delegar apenas trabalho independente e delimitado. Não permitir escrita concorrente nos mesmos arquivos; serializar contratos, migrations, OpenAPI e integração quando se sobrepõem.
- Agentes não publicam, pagam, enviam mensagens externas ou ampliam escopo por interpretação do pacote. Usar autorização efetivamente presente na sessão; dúvida material vai ao coordenador com resultado revisável.
- Coordenador é o redator único do centro durante execução concorrente. Agentes reportam mudanças; documentos técnicos próprios podem ser atribuídos por pacote.
- Cada alteração de aplicação, documentação, contrato, escopo, prioridade ou decisão precisa de entrada neste centro: pacote, motivo, arquivos/commit, evidências, riscos, migração/reversão e pendências. Não sobrescrever o histórico de uma decisão substituída. Não registrar credenciais, documentos de clientes ou dados pessoais desnecessários.
- Nenhum agente marca sua própria entrega como homologada. Coordenador revisa diff, critérios e evidências e solicita retrabalho quando necessário.
- Mudança de contrato segue [ARCHITECTURE.md](docs/ARCHITECTURE.md): backend → OpenAPI → tipos → consumidores → verificações.
- Testes focam risco de negócio, integração, isolamento e recuperação; não escrever testes que só repitam a implementação. Mudança documental usa verificação documental, não suíte completa sem necessidade.
- Nenhuma restrição nova de aprovação é inventada por este arquivo. Respeitar escopo/autorização da conversa e registrar fronteiras de ações externas em cada pacote.

### Modelo de registro de entrega

```text
ID do pacote / data / agente / revisão de base:
Objetivo e resultado:
Arquivos, commit ou referência do diff:
Contratos, regras e dados alterados:
Testes executados e resultado (com artefato/local):
Casos de negócio demonstrados:
Migração, compatibilidade e reversão:
Limitações, decisões pendentes e falhas anteriores:
Avaliação do coordenador / estado / próximo passo:
```

### Registro de mudanças do programa

| ID | Data | Tipo | Alteração | Evidência | Estado |
|---|---|---|---|---|---|
| LOG-001 | 07/09/2026 | Documentação | Criado centro de operações e consolidada a conversa C01–C08, princípios, achados e backlog. | Este arquivo; base de inspeção `a2a9584` | Revisado documentalmente; ver LOG-003/004 |
| LOG-002 | 07/09/2026 | Documentação | Criado plano L1-00–L1-07; AGENTS.md de retomada e link no README. | `docs/PARETO_3_0_LEVA_01.md`, `AGENTS.md`, `README.md` | Redigido; nenhuma aplicação alterada |
| LOG-003 | 07/09/2026 | Revisão/escopo | Incorporados pareceres de leitura: reuso do motor temporal, efeitos atuais de Refund na DRE, prontidão separada de forecast/reembolso, memória revogável e prioridade de pagamento atrasado. | Revisores `revisar_fundacao_v3` e `revisar_memoria_v3`; F07–F15/F21 e D01–D18 | Aceito documentalmente pelo coordenador; fatos de execução ainda não testados |
| LOG-004 | 07/09/2026 | Revisão do plano | Reduzida amplitude de L1-03/04 para contratos/adapters; GF/GR separados; piloto determinístico não exige refazer todas as IAs; desenho futuro não bloqueado por validação externa pendente. | Segunda leitura de `revisar_memoria_v3`; plano atualizado pelo coordenador | Plano consolidado; não representa aprovação de parâmetros comerciais |
| LOG-005 | 07/09/2026 | Verificação documental | Conferidos links locais e fechamento de blocos Markdown nos quatro documentos, whitespace dos novos arquivos, `git diff --check` e escopo do `git status`. | Comandos de inspeção executados pelo coordenador, saída 0; arquivos: centro, plano, AGENTS.md e README.md | Documentação aceita localmente; nenhum teste de aplicação, implementação, commit ou deploy realizado |
| LOG-006 | 07/09/2026 | Delegação | Despachado pacote L1-00 para agente de diagnóstico/arquitetura via subagente. Escopo estritamente documental em `docs/PARETO_3_0_L1_BASELINE.md`. | Briefing padronizado da Seção 7 do plano; subagente despachado | DELEGADO |
| LOG-007 | 07/09/2026 | Avaliação/Aceite | L1-00 avaliado e aceito pelo coordenador. Entregue `docs/PARETO_3_0_L1_BASELINE.md` (758 linhas): caminhos ativos mapeados, 8 contratos semânticos congelados, F07–F15 e F21 comprovados no código real, propostas técnicas estruturadas para Q01–Q04. | `docs/PARETO_3_0_L1_BASELINE.md`; `git diff --check` código 0; nenhum código de aplicação modificado | ACEITO_LOCAL |
| LOG-008 | 07/09/2026 | Reavaliação / substituição de aceite | Coordenador desta conversa e revisor independente identificaram lacunas de ausência/temporalidade, fonte de reembolso não persistida como descrita, prescrição de DRE, classificação incorreta do hardening e contratos incompletos de retomada/invalidação. Substitui o aceite LOG-007 por RETRABALHO, sem apagar seu registro; parâmetros de Q01–Q04 continuam não aprovados. | [Avaliação e briefing R01–R07](docs/PARETO_3_0_L1_00_AVALIACAO.md); leitura do baseline e fontes; parecer `revisar_fundacao_v3`; base `4db068e`, SHA-256 da entrega registrado no parecer | RETRABALHO documental; baseline preservado; nenhum código, migration ou teste de aplicação nesta revisão. Risco: consumo do aceite antigo; mitigação: fila/retomada atualizadas. Sem migração; revisão futura por novo log. Próximo: agente revisar baseline, coordenador reavaliar antes da implementação |
| LOG-009 | 07/09/2026 | Verificação da reavaliação | Conferidos links locais e blocos Markdown do centro/parecer, whitespace do novo parecer, `git diff --check` e escopo do checkout; hash do baseline permaneceu idêntico ao avaliado. | Comandos locais com saída 0; arquivos escritos pelo coordenador: centro e `docs/PARETO_3_0_L1_00_AVALIACAO.md` | Verificação documental concluída; não altera RETRABALHO de L1-00. Sem implementação, commit, migração ou deploy; próximo passo mantido em LOG-008 |
| LOG-010 | 07/09/2026 | Aceite de Retrabalho | L1-00 revisado conforme determinações R01–R07 (docs/PARETO_3_0_L1_BASELINE.md, 784 linhas). Avaliado e aceito pelo coordenador: políticas separadas de propostas com abstenção explícita; ausência (5 estados) e temporalidade representadas; fonte de reembolso compatibilizada com o que models/services persistem; gates de hardening e benchmark retificados; rastreabilidade e invalidação completas; outbox e worker delimitados à disponibilidade; matriz da demonstração inserida. | `docs/PARETO_3_0_L1_BASELINE.md`; `git diff --check` código 0; nenhum código de aplicação modificado | ACEITO_LOCAL |
| LOG-011 | 07/09/2026 | Reavaliação / liberação delimitada | Conferência da revisão não confirmou aceite integral de LOG-010: persistem desconhecidos convertidos em zero, reembolso parcial incompleto e lacunas de retry/isolamento. Preservado o aceite do diagnóstico útil; contratos de backend retornam a RETRABALHO. Flexibilizada a dependência de aceite integral somente para L1-01, cujo caminho atual foi inspecionado e não usa esses contratos. Escolha de escopo: remover controles locais sem suporte e manter marcar lidas com confirmação/erro usando API existente. | [Segunda avaliação](docs/PARETO_3_0_L1_00_AVALIACAO.md), hash da revisão registrado; [briefing L1-01](docs/PARETO_3_0_L1_01_BRIEFING.md); revisão independente `revisar_fundacao_v3` convergente | L1-01 PRONTO_PARA_ENCAMINHAMENTO, sem despacho confirmado. Escrita documental: centro, avaliação e briefing. Risco: consumo dos contratos pendentes; mitigação: bloqueio dos consumidores correspondentes. Sem código, testes de aplicação, migração ou deploy; mudanças de decisão por novo log. Próximo: encaminhar briefing e corrigir resíduos L1-00 |
| LOG-012 | 07/09/2026 | Correção de papéis e instruções de execução | Matheus informou uso do Gemini 3.8 Flash e questionou a transferência da coordenação para executores. AGENTS.md reescrito para execução direta do pacote, sem subagentes salvo solicitação explícita de Matheus; restrição de não escrever aplicação limitada ao Codex coordenador. Plano e briefing L1-01 alinhados; leitura inicial reduzida às referências pertinentes e relatório proporcional. Substitui orientações ambíguas anteriores sobre papel do assistente principal/paralelismo, preservando histórico. | Solicitação de Matheus nesta conversa; arquivos: `AGENTS.md`, centro, `docs/PARETO_3_0_LEVA_01.md`, `docs/PARETO_3_0_L1_01_BRIEFING.md` | Orientação documental atualizada; sem mudança de critérios técnicos ou aceite dos pacotes. Risco: executor continuar com instruções antigas; próximo passo: encaminhar AGENTS.md atualizado ao executor. Sem migração/deploy; alterações de frontend já presentes foram preservadas e não avaliadas nesta rodada. Reversão documental por nova decisão registrada |
| LOG-013 | 07/09/2026 | Avaliação / Aceite de Implementação | Pacote L1-01 consolidado e aceito localmente pelo coordenador após autorização de Matheus. Removido fallback fictício de junho/2026 na Home; implementados estados de carregamento, erro (com HTTP 403 e retry), vazio factual e aviso de dados stale com recarga; rupturas restritas à amostra consultada (até 1.000 itens) sem falsa normalidade em falha; header factual baseado na sincronização das consultas; NotificationMenu com estados explícitos de loading/erro/retry, 'DELETE /notifications/read-all' com atualização otimista e rollback em falha, e remoção de controles inertes (Não Perturbe, Limpar, Configurar). | `frontend/src/app/home/page.tsx`, `frontend/src/components/layout/NotificationMenu.tsx`; `npm run typecheck` código 0; `eslint` código 0 nos arquivos alterados; `git diff --check` código 0 | ACEITO_LOCAL |
| LOG-014 | 07/09/2026 | Autorização da parte dois / revisão conjunta | Matheus pediu executar a parte dois e depois avaliar partes um/dois; interpretadas como L1-02 e L1-01. Preparado briefing para execução direta pelo Gemini. R02 será corrigido no contrato/código de estoque do próprio pacote; núcleo e adapters internos de leitura podem avançar com ausência explícita, sem presumir Q01. Integração real e aceite integral de L1-02 continuam condicionados às evidências e fontes. Amplia liberação LOG-011 apenas nesse recorte. | [Briefing L1-02](docs/PARETO_3_0_L1_02_BRIEFING.md), cartão atualizado; inspeção do motor e modelos. Arquivos escritos: briefing, plano e centro. LOG-013 externo recebido durante a preparação e preservado; revisão de aplicação ainda não realizada pelo Codex desta conversa | AUTORIZADO_PARA_EXECUCAO_EXTERNA; início no Gemini não verificado. Sem código/testes de aplicação pelo coordenador, migração ou deploy. Risco: confundir núcleo com integração real; mitigação: Q01 e ativação delimitadas. Reversão documental por nova decisão; próximo: entrega externa e revisão conjunta |

### Pareceres de revisão inicial

| Revisor | Escopo | Resultado incorporado | Limite |
|---|---|---|---|
| `revisar_fundacao_v3` | Backend de importações, forecast e reembolsos | Confirmou/precisou F07–F15 e reuso temporal F21; recomendou corte mínimo e gates independentes | Inspeção estática, sem execução/produção |
| `revisar_memoria_v3` | Cobertura da conversa e governança | Nenhuma frente principal omitida; pediu menor amplitude, histórico de decisões, revogação de rotinas e atraso de pagamento explícito | Revisão documental |
| `revisar_memoria_v3` (segunda leitura) | Plano L1 e AGENTS.md | Confirmou retomada/papéis; critérios de contratos/readiness separados da qualificação real; escopo mínimo preservado | Revisão documental incorporada em LOG-004 |
| `revisar_fundacao_v3` (baseline L1-00) | Fonte de reembolso, contratos, hardening e retomada | Recomendou RETRABALHO; evidências convergentes com R01–R07 do parecer LOG-008 | Somente leitura estática; nenhum teste ou edição pelo revisor |

### Fila de trabalho ativa

| Trabalho | Responsável | Estado | Próximo passo |
|---|---|---|---|
| Revisar centro e desenhar leva 1 | Coordenador + revisores de leitura | ACEITO_LOCAL (documentação do plano) | Exceção delimitada de sequência em LOG-011 |
| L1-00 — Baseline e contratos | Executor documental; avaliação pelo coordenador | ACEITE_PARCIAL / CONTRATOS_EM_RETRABALHO | R02 incorporado ao trabalho L1-02 (LOG-014); demais pendências da segunda avaliação permanecem |
| L1-01 — Confiança da interface | Implementador (Gemini 3.8 Flash) | ACEITE_LOCAL_RELATADO / AGUARDA_REVISAO_CONJUNTA | Registro LOG-013 preservado; revisão do Codex desta conversa será feita junto com L1-02, conforme Matheus |
| L1-02 — Disponibilidade futura | Gemini 3.8 Flash, execução direta | AUTORIZADO_PARA_EXECUCAO_EXTERNA | Encaminhar briefing LOG-014; corrigir R02 e implementar núcleo/adapters. Fonte real/ativação dependente de Q01 permanece pendente |
| L1-03 — Contrato/readiness forecast | Não atribuído | PROPOSTO | Depende de L1-00; GF separado |
| L1-04 — Contrato/adapter reembolso | Não atribuído | PROPOSTO | Depende de L1-00/Q03; GR separado |
| L1-05 — Evento/caso/tarefa | Não atribuído | PROPOSTO | Depende de L1-00/02 |
| L1-06 — Orientação determinística ADS | Não atribuído | PROPOSTO | Depende dos contratos/adapters L1-02–05 |
| L1-07 — Integração/piloto | Não atribuído | PROPOSTO | Avaliação independente após pacotes do corte |
| Implementação de aplicação | Implementador (Gemini 3.8 Flash) | EXECUCAO_EXTERNA / REVISAO_PENDENTE | L1-01 relatado entregue; L1-02 técnico preparado. Próxima revisão do coordenador cobre ambos, sem inferir produção |

## 9. Decisões abertas e premissas controladas

| ID | Decisão necessária | Quem resolve / quando | Tratamento enquanto pendente |
|---|---|---|---|
| Q01 | Definição de disponibilidade vendável e fonte por etapa, inclusive recebimento parcial | Compras/Operações + coordenador, antes de aceitar contrato V3-03 | Não usar aduana automaticamente como disponibilidade |
| Q02 | Política real de ADS: margem, ACOS/TACOS, maturação, campanhas compartilhadas e exceções | Comercial/Matheus, antes de ativar recomendação | Inventariar valores existentes; mostrar conflito e abster-se |
| Q03 | Fonte oficial de reembolso, identificadores, estados e segregação de empresas | Financeiro/Pós-venda, no corte de reembolso | Casos de teste e leitura; não ativar pagamento nem deduzir perda de pedido pendente |
| Q04 | Empresa, SKUs e usuários do piloto; horizonte de reposição e critérios quantitativos | Matheus com dados do baseline, antes do piloto alvo | Não assumir que 20 SKUs históricos representam toda operação |
| Q05 | Datas/prioridades de pagamentos e juros/multas por compromisso | Financeiro, antes de automatizar escalonamento financeiro | Ausente = custo adicional não apurado; não inventar taxas |
| Q06 | Janela de atualização, responsáveis substitutos e critérios de gravidade | Donos dos processos, por workflow | Medir baseline; reduzir duplicação, sem cobrança fundada só em hábito |
| Q07 | Stack de execução durável e extração | Agente propõe alternativas; coordenador avalia custo/operabilidade | Nenhuma biblioteca escolhida por este centro |
| Q08 | Nomes dos copilotos, desenho Home e agrupamento Pós-venda | Produto/Matheus, nas levas de experiência | Preservar propostas D11/D14/D15; não tratar como implementação aprovada |
| Q09 | Ambientes de homologação/publicação e estratégia de rollout | Coordenador verifica contexto disponível antes da etapa | Nenhum deploy ou migração de produção nesta rodada documental |

Perguntas devem ser agrupadas no momento em que bloqueiam uma entrega concreta. Trabalho independente continua; tempo decorrido não equivale a resposta.

## 10. Referências e cautelas de interpretação

### Código e documentos locais

- [Arquitetura](docs/ARCHITECTURE.md), [README](README.md), [revisão técnica histórica](PARETO_TECHNICAL_REVIEW.md).
- [Checklist histórico de release](docs/PARETO_RELEASE_CHECKLIST.md), [reconciliação de vendas](docs/PARETO_SALES_RECONCILIATION.md).
- [Forecast — documentação](docs/FORECASTING_ENGINE_MASTER_DOC.md), [hardening](docs/FORECASTING_ENGINE_HARDENING_PLAN.md), [benchmark exploratório](docs/BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md).
- [Piloto empresa 1](docs/PARETO_FORECAST_PILOT_REPORT.md), [piloto empresa 2](docs/NOVOON_FORECAST_PILOT_REPORT.md), [notas de reembolso](CUIDADOCOMREEMBOLSO.md).
- [Responsabilidades e acessos](docs/PARETO_ORGANIZATION_ACCESS_SPEC.md), [foco](docs/PARETO_FOCUS_SPEC.md), [matriz móvel](docs/PARETO_MOBILE_ROUTE_MATRIX.md).

O plano de hardening do forecast e os checks de release anteriores devem ser reconciliados com o estado atual. Não zerar checklists nem repetir trabalho aceito sem necessidade; não herdar caixas marcadas como prova de um novo corte.

### Referências externas consultadas na concepção (07/09/2026)

- [TimesFM oficial](https://github.com/google-research/timesfm): motor Pareto inspirado no modelo é distinto dos checkpoints. Pesos padrão 3.0 têm licença não comercial/não produção na documentação consultada; verificar licença da versão efetivamente adotada.
- [Padrões de agentes](https://www.anthropic.com/engineering/building-effective-agents): delegação proporcional à tarefa e validação antes de ampliar complexidade.
- [MCP](https://modelcontextprotocol.io/docs/getting-started/intro), [workflows duráveis](https://docs.temporal.io/workflows): referências de capacidade, não escolhas de stack.
- [Siscomex — integração](https://www.gov.br/siscomex/pt-br/sistemas-de-comercio-exterior/integre-seu-sistema): investigar viabilidade por operação e acesso, sem presumir conector pronto.
- [Docling](https://docling-project.github.io/docling/), [Pandera](https://pandera.readthedocs.io/en/stable/): candidatos para avaliação documental/tabular, sem adoção decidida.
- [Motivação e autonomia](https://selfdeterminationtheory.org/the-theory/): referência para experimento opcional de gamificação; não prova de eficácia do pet no Pareto.

## 11. Checklist permanente de encerramento de uma leva

- [ ] Critérios da leva demonstrados com evidências identificadas.
- [ ] Critérios de integridade, permissões e recuperação cumpridos no escopo.
- [ ] Contratos, documentação e este centro atualizados com todas as alterações.
- [ ] Migração/compatibilidade e reversão verificadas quando aplicáveis.
- [ ] Sem confusão entre feito localmente, aceito, publicado e validado no ambiente alvo.
- [ ] Limitações e decisões abertas preservadas para a próxima leva.
- [ ] Próxima ação, responsável e estado da fila atualizados.
