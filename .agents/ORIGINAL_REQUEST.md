# Original User Request

## 2026-09-11T13:56:40Z

Elaborar um estudo estratégico e técnico aprofundado sobre a viabilidade, valor prático e arquitetura de um ecossistema MCP (Model Context Protocol) integrado ao sistema Pareto, avaliando a automação de workflows inteligentes (troca de preços assistida com human-in-the-loop, geração e análise de planilhas operacionais e coordenação cross-módulos com LLMs agnósticas a provedor).

Working directory: docs/estudos/pareto_mcp_viability
Integrity mode: development

## Requirements

### R1. Diagnóstico do Pareto e Mapeamento de Recursos e Ferramentas MCP
Mapear as entidades e serviços dos módulos centrais do Pareto (`sales`, `mercado_livre`, `inventory`, `finance`, `workflow`, `rma`, `forecasting`), categorizando com clareza quais capacidades devem ser expostas como:
- **MCP Resources** (fontes de contexto read-only e streaming de dados: extratos de vendas, posições de estoque, dados de contêineres/CBM, relatórios de DRE e histórico de preços);
- **MCP Tools** (funções executáveis com validação estrita: simular impacto de margem, montar lote de atualização de preço, gerar planilha Excel formatada, disparar evento no outbox);
- **MCP Prompts** (templates de contexto padronizados para guiar LLMs em tarefas recorrentes de análise financeira e auditoria).

### R2. Análise Técnica dos Casos de Uso Fundamentais
Analisar criticamente a funcionalidade prática nos seguintes cenários:
1. **Alteração de Preços com Human-in-the-loop**:
   - Modelagem de workflow em 2 etapas: (a) IA/MCP calcula sugestão, projeta elasticidade/margem e monta proposta; (b) Operador humano revisa e aprova no ERP antes de qualquer chamada de mutação para APIs externas (Mercado Livre/Bling).
   - Definição de salvaguardas (circuit breaker de markup mínimo, limites de variação percentual, bloqueio de alucinações e log imutável de auditoria).
2. **Manipulação e Consolidação de Planilhas/Relatórios**:
   - Comparação entre processamento determinístico (scripts Python/Pandas encapsulados como ferramentas MCP) versus análise puramente generativa via LLM.
   - Cenários práticos de exportação/leitura de arquivos `.xlsx` (CBM de contêineres, conciliação financeira, curvas ABC).
3. **Orquestração de Workflows Autônomos e Cross-Módulos**:
   - Integração do ecossistema MCP com o motor transacional de workflow do Pareto (`Transactional Outbox`, `OperationalCase`, `DecisionInvalidator` do módulo `workflow`).
   - Avaliação de compatibilidade e independência de provedor (Codex, Gemini Spark/Flash, Hermes, Claude, etc.), evitando vendor lock-in e garantindo interoperabilidade.

### R3. Matriz de Trade-offs, Riscos e Arquitetura Alternativa
Comparar a solução MCP com alternativas tradicionais:
- MCP Server vs REST API direta com Function Calling nativo;
- MCP vs Background Workers / Event-Driven clássicos (Celery, Temporal, Redis Streams);
- Critérios avaliados: Segurança e isolamento de credenciais, latência de rede, custo de inferência/tokens, facilidade de manutenção e governança operacional.

### R4. Parecer Conclusivo, Governança e Roadmap de Adoção
Entregar um documento técnico estruturado respondendo com precisão:
- Compensa criar um ambiente MCP para o Pareto? Em quais módulos gera valor real e onde adiciona apenas complexidade desnecessária?
- Especificação da arquitetura proposta (FastMCP em Python acoplado ao FastAPI do backend Pareto vs container independente).
- Trilha de governança e controle de permissões por agente/usuário.

## Acceptance Criteria

### Profundidade e Contextualização Real
- [ ] O estudo referencia explicitamente o código e as regras de domínio dos módulos existentes no repositório (`backend/app/modules/`), sem inventar abstrações hipotéticas desconectadas do Pareto.
- [ ] O modelo de alteração de preços estabelece formalmente o padrão Human-in-the-loop para escritas críticas, com definição de contratos de payload para a proposta e para a confirmação.
- [ ] O estudo inclui contratos de schema JSON (assinaturas de Tools e Resources) demonstrando como seriam as chamadas de ferramentas no protocolo MCP.

### Comparativo e Decisão Estratégica
- [ ] A matriz comparativa contrasta formalmente MCP vs Function Calling direto vs APIs/Workers nos pilares: Segurança, Desacoplamento, Custo, Latência e Maturidade.
- [ ] O veredito categoriza as áreas do Pareto em três faixas nítidas: (1) Altamente recomendado para MCP, (2) Opcional / Médio prazo, e (3) Contraindicado / Manter código tradicional determinístico.
