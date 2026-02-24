# 🧠 Plano de Expansão: IA, Comunicação, Sales & QA

> Documento de visão estratégica baseado no brainstorm de 23/02/2026.
> Status: **Em análise** — para execução em sessões futuras.

---

## 1. 🤖 Refinamento da IA — De Bot Genérico a Copiloto de Negócio

### Visão
A IA hoje é reativa (responde perguntas SQL). O objetivo é torná-la **proativa e contextual** — um copiloto que entende o negócio, antecipa necessidades e age.

### Fases de Evolução

#### Fase 1: Personalidade e Memória (4h)
- **Persona fixa**: A IA deve falar como um analista da empresa, não como um chatbot genérico
- **System prompt rico**: Incluir contexto da empresa (pet shop, importação China, marketplaces BR)
- **Memória de sessão**: Manter histórico das últimas N perguntas e usar para contextualizar respostas
- **Vocabulário do negócio**: Ensinar termos como "DI", "NCM", "FOB", "CIF", "colagem", "saco de boxe" (nomes reais dos produtos)

#### Fase 2: Ações Proativas (8h)
- **Morning Briefing**: Ao abrir o sistema, a IA resume o dia (vendas de ontem, alertas de estoque, operações travadas)
- **Anomaly Detection**: Se vendas caem 30% vs semana anterior, notificar automaticamente
- **Smart Suggestions**: Baseado no que o usuário está olhando, sugerir análises relevantes
  - Está na tela de Estoque? → "O SKU X vai acabar em 8 dias. Quer que eu calcule quanto repor?"
  - Está na tela de Compras? → "A operação IMP-2024-X89 está parada há 15 dias. Atualizar status?"

#### Fase 3: Multi-modal e Integração (20h)
- **Upload de arquivos**: Usuário sobe planilha do fornecedor → IA extrai itens, preços e monta o rascunho da operação
- **Conexão com WhatsApp**: Resumo diário enviado via WhatsApp Business API
- **Voice-to-Query**: Transformar áudio do microfone em consulta para o assistente

### 💡 Minha Sugestão
O maior ROI está na **Fase 1 + Morning Briefing da Fase 2**. É o que transforma a percepção do usuário de "chatbot" para "assistente inteligente" com menos esforço.

---

## 2. 💬 Sistema de Notas/Chat/Comentários

### Visão
Comunicação interna leve para registro de decisões e contexto — sem substituir WhatsApp, mas complementando com informação rastreável.

### Conceito: "Notas Ancoradas"
Cada nota é vinculada a uma entidade do sistema (operação, SKU, tarefa):

```
[Operação IMP-2024-X89] @rafael: "Fornecedor confirmou embarque dia 15/03. Pedi seguro extra."
[SKU Saco de Boxe]      @clara:  "Produto com defeito no lote 3. Abrir RMA com fornecedor."
[Tarefa #412]           @rafael: "Preciso do NCM atualizado antes de emitir a DI."
```

### Implementação Técnica
- **Backend**: Tabela `notes` (id, entity_type, entity_id, author_id, content, created_at, mentions)
- **Frontend**: Timeline de comentários em cada detalhe de operação/produto/tarefa
- **Menções**: @usuario gera notificação no sino
- **Busca**: Integrar ao Assistant AI — "O que foi comentado sobre a operação X89?"

### 💡 Minha Sugestão
Começar **apenas com notas em operações de importação** (onde a comunicação é mais crítica). Se funcionar bem, expandir para SKUs e tarefas. Evitar construir um chat completo — o WhatsApp já cumpre esse papel.

---

## 3. 📊 Refinamento do Módulo Sales

### Visão
Com forecasting e IA operacionais, o módulo Sales pode evoluir de "visualização de dados" para "central de inteligência comercial".

### Melhorias Planejadas

#### 3.1 Dashboard Principal de Vendas (Redesign)
- **KPIs dinâmicos**: Faturamento vs meta, variação semanal, ticket médio com tendência
- **Alertas inline**: "Vendas 20% abaixo da meta. Projeção: não vai bater se manter ritmo."
- **Comparativo temporal**: Mês atual vs anterior vs mesmo mês ano passado

#### 3.2 Análise de Produto com IA
- **Classificação ABC/XYZ automática** (Tier 2 do plano anterior)
- **Margem Real por SKU** cruzando custo CIF importação com preço de venda real
- **Elasticidade percebida**: Como variações de preço afetam volume (dados de 3+ anos)

#### 3.3 Análise de Canal
- **Performance por marketplace**: GMV, margem líquida (após comissões), taxa de devolução
- **Recomendação de mix**: "Produto X vende 3x mais no Shopee com margem 15% maior que no ML"

#### 3.4 Integração Forecasting × Sales
- **Forecast no card de produto**: Ao abrir qualquer produto, mostrar mini gráfico de tendência
- **Alerta de oportunidade**: "SKU Y teve spike de 40% esta semana. Considere aumentar estoque."

### 💡 Minha Sugestão
O redesign do Dashboard Principal (3.1) é o de maior impacto visual. As análises de produto (3.2) têm maior valor estratégico. Recomendo atacar 3.1 primeiro (causa boa impressão) e 3.2 em seguida (gera insight real).

---

## 4. 🧪 Sistema de Testes & QA com Jules

### Visão
Construir um pipeline de qualidade usando as skills do `.agent/` e o Google Jules para automação de testes, detecção de vulnerabilidades e code review contínuo.

### Estratégia

#### 4.1 Testes Automatizados (Prioridade Máxima)
- **Backend (pytest)**: Testes para cada endpoint da API (sales, purchases, finance, forecast, assistant)
- **Frontend (Playwright)**: E2E para fluxos críticos (login → dashboard → criar operação → exportar PDF)
- **Cobertura mínima**: 70% backend, 50% frontend
- **Scripts disponíveis**: `test_runner.py`, `playwright_runner.py` já existem nas skills

#### 4.2 Segurança (Vulnerability Scanning)
- **Usar `security_scan.py`** da skill `vulnerability-scanner` para OWASP 2025
- **Usar `dependency_analyzer.py`** para scan de dependências (supply chain)
- **SQL Injection no Assistant**: O `safety.py` já bloqueia, mas precisa de testes adversariais
- **Auth bypass**: Testar se endpoints sem cookie realmente retornam 401

#### 4.3 Jules Integration (Prompts otimizados)
- Gerar prompts contextuais usando as skills do `.agent/`:
  - `testing-patterns` → estratégia de mocks e fixtures
  - `webapp-testing` → Playwright E2E com auditoria profunda
  - `vulnerability-scanner` → scan completo OWASP
  - `code-review-checklist` → review automatizado
- Jules executa os testes, abre PRs com fixes, e reporta issues

#### 4.4 CI/CD Pipeline (Futuro)
- GitHub Actions: lint → test → security scan → build → deploy
- Pre-commit hooks: ESLint + Prettier + `tsc --noEmit`

### 💡 Minha Sugestão
Começar pelo **4.1 com pytest nos endpoints mais críticos** (auth, sales, purchases). Depois integrar Jules com prompts gerados a partir das skills. O retorno é imediato: bugs encontrados antes do deploy.

---

## 5. ✅ Checklist de Testes — Sessão de Hoje (23/02)

### Backend
- [ ] Assistente AI responde perguntas sobre vendas
- [ ] Assistente AI responde perguntas sobre estoque
- [ ] Assistente AI responde perguntas sobre importações
- [ ] Forecast de um SKU com dados retorna gráfico e KPIs
- [ ] Forecast de um SKU sem dados retorna mensagem amigável
- [ ] Top Risk retorna lista ordenada por urgência
- [ ] Gerar Alertas cria notificações no banco
- [ ] Relatórios PDF exportam corretamente (4 templates)
- [ ] Notificações aparecem no sino do header

### Frontend
- [ ] Sidebar mostra "Previsão de Demanda" na seção Vendas
- [ ] Dashboard de Forecast carrega e mostra painel de risco
- [ ] Busca por SKU no forecast funciona
- [ ] Gráfico Recharts renderiza corretamente (histórico + previsão + banda)
- [ ] Seletor de horizonte (30/60/90 dias) altera o gráfico
- [ ] Interpretação AI aparece no card
- [ ] Assistente Pareto (chatbox) responde perguntas reais
- [ ] Command Palette (Ctrl+K) busca operações e tarefas

---

## 📅 Sequência Recomendada de Execução

| Sessão | Foco | Estimativa |
|--------|------|------------|
| Próxima | Testes do que foi feito hoje (Seção 5) | 1-2h |
| +1 | IA Fase 1: Personalidade + Memória | 4h |
| +2 | Notas em Operações de Importação | 4h |
| +3 | Sales Dashboard Redesign (3.1) | 6h |
| +4 | pytest para endpoints críticos + Jules Setup | 6h |
| +5 | IA Fase 2: Morning Briefing + Anomaly Detection | 8h |
| Contínuo | Integrar Jules no CI/CD | Incremental |
