# Migração Pareto → Aurora (Desktop) & Nala (Web)

Consolidação da auditoria estática de **1.081 fluxos** do Pareto atual frente ao protótipo **Pareto Aurora**, mantendo **100% intacta a identidade visual aprovada** (banners claro/escuro, paleta, tipografia, ilustrações e gráficos) e mapeando apenas as **alterações leves de uso, superfícies ausentes, decisões de ramificação, camada de movimento e riscos técnicos** antes da fase de novas funcionalidades e colaboração estilo Slack.

## Mapa dos documentos

- **Identidade e Rebrand:** [prototipos/pareto-desktop/marca/README.md](../../prototipos/pareto-desktop/marca/README.md) · [prancha.html](../../prototipos/pareto-desktop/marca/prancha.html) (28 SVGs vetoriais: **Pareto Aurora** desktop + **Pareto Nala** web)
- **Propostas ousadas (pós-migração):** [PROPOSTAS.md](PROPOSTAS.md) (12 apostas de produto, automações e colaboração)
- **UX de planilhas e arquivos:** [PLANILHAS.md](PLANILHAS.md) (padrão da Mesa de Arquivos + 7 fluxos reais)
- **Mapa de rotas Next.js → Aurora:** [ROTAS.md](ROTAS.md) (37 rotas e preservação de deep links)
- **Inventários detalhados (1.081 itens):**
  - [inventario/comercial.md](inventario/comercial.md) — 207 itens (`Espelhado=37`, `Parcial=41`, `Ausente=53`, `Infra=71`, `Incerto=5`)
  - [inventario/compras-financeiro.md](inventario/compras-financeiro.md) — 222 itens (`Espelhado=13`, `Parcial=34`, `Ausente=123`, `Infra=46`, `Incerto=6`)
  - [inventario/operacoes.md](inventario/operacoes.md) — 160 itens (`Espelhado=14`, `Parcial=26`, `Ausente=83`, `Infra=36`, `Incerto=1`)
  - [inventario/plataforma.md](inventario/plataforma.md) — 191 itens (`Espelhado=21`, `Parcial=24`, `Ausente=86`, `Infra=55`, `Incerto=5`)
  - [inventario/trabalho.md](inventario/trabalho.md) — 263 itens (`Espelhado=37`, `Parcial=61`, `Ausente=72`, `Infra=84`, `Incerto=9`)
  - [inventario/complementos.md](inventario/complementos.md) — 38 itens (`Parcial=4`, `Ausente=10`, `Infra=24`)

---

## 1. Fundação obrigatória antes da primeira tela (Onda 0)

O protótipo Aurora abre direto em `#canais` com dados estáticos em memória. No produto real, a ordem de bootstrap é inegociável (**sessão → empresa → acesso efetivo → dados**):

1. **Autenticação Clerk (Web Nala vs Desktop Aurora Tauri):** criar a tela de entrada (`/login`, hoje sem tela no Aurora — `PLA-001`, `PLA-002`), distinguir carregamento de sessão ausente, preservar retorno à aba/rota pedida, saída explícita (`PLA-006`) e barra arrastável da janela Tauri já ativa no login (`PLA-172`).
2. **Troca de empresa com isolamento total (`PLA-007..011`):** seletor real de empresas do usuário + tratamento quando uma empresa some (`EXT-003`). Ao trocar empresa, **invalidar abas ocultas, requisições em curso, notificações e conversas abertas** (`PLA-011`, `EXT-004`).
3. **Permissões efetivas por página e por ação (`PLA-077..080`, `TRA-041..044`):** menu lateral, paleta `Ctrl+K` (`PLA-151`) e botões de escrita/aprovação dirigidos pelo RBAC real — nunca mostrar sucesso local quando o servidor nega (`PLA-039`).
4. **Herdar o shell de abas divididas do Pareto (`PLA-176..185`):** o Aurora tem apenas barra de abas simples. Em vez de reescrever o gerenciamento de abas na maquete, **manter `desktop-workspace.tsx` como único dono do estado** (split view, reordenar por arraste, trocar painéis, mover aba entre painéis, redimensionar por ponteiro/teclado, atalhos `Ctrl+T/W/Tab`, `Alt+setas`) e aplicar sobre ele a pele visual do Aurora.
5. **Primitivas comuns de resiliência:** retry por fonte sem perder estado (`TRA-015`, `TRA-103`), trava contra duplo disparo (`TRA-016`), reversão otimista em falhas (`PLA-160/161`, `TRA-178`), distinção entre valor zero e dado ausente (`EXT-015`), e remoção de avisos/trocas simuladas por timer (`PLA-018`).

---

## 2. Alterações leves no Aurora (sem mudar o visual aprovado)

Regra de preservação: **banners claro/escuro, ilustrações, paleta, tipografia Geist e os gráficos aprovados (especialmente Metas/Luneta) permanecem intactos.** O que muda é a **ergonomia operacional** quando o usuário entra em modo de trabalho pesado.

### 2.1 Padrão transversal para planilhas e lotes ([PLANILHAS.md](PLANILHAS.md))
- **Modo Conferência expansível:** ao abrir qualquer importação (Shopee/ML/TikTok Ads, Extratos Marketplaces, LisaLog, Romaneio, S&OP→Luneta, PDF de Pesquisa), o banner superior e o painel lateral de chat **recolhem temporariamente** (com um clique para reabrir) para dar 100% da largura útil à grade de conferência.
- **Botão pelo resultado:** nunca “Usar exemplo” em produção; ações explícitas (“Importar gastos”, “Gerar etiquetas”, “Conferir extrato”, “Puxar do S&OP”) com seletor de arquivo + teclado + drag-and-drop.
- **Semântica honesta de estado:** separar visualmente *leitura local → arquivo já salvo no servidor → prévia/diff → aplicação confirmada*, sempre preservando texto com zeros à esquerda, número da linha de origem, filtro “Só pendências” e retomada na mesma linha após corrigir um vínculo de SKU.

### 2.2 Superfícies ausentes que precisam ser desenhadas na linguagem do Aurora
| Domínio | Novas sub-telas / drawers necessários | IDs principais |
|---|---|---|
| **Acesso** | Tela de Login + Seletor de Empresa (com identidade Pareto Aurora / Nala) | `PLA-001..011` |
| **Marketing** | Mesa de importação Ads (3 adaptadores: Shopee, ML, TikTok) + Gerenciador de tags de decisão | `COM-155..158`, `COM-181..190`, `COM-203` |
| **Comercial / S&OP** | Gestão de famílias S&OP, Split view vendas×estoque, Cubagem consolidada 40HC, Simulador de margem na célula + Cotação Correios | `COM-058..060`, `COM-084..085`, `COM-087..099`, `COM-109` |
| **Importações** | Workflow de revisão/aprovação da operação, Central de Documentos editáveis (Proforma + Packing List + Invoice + Peças + Custo), Modelos de custo, Cadastros (operação/produto/fábrica/molde), Pesquisa de importação com PDF + extração de custos definitivos | `FIN-010`, `FIN-028..039`, `FIN-057..080`, `FIN-091..098` |
| **Financeiro** | Tesouraria/contas bancárias, Categorias/subcategorias, Aba Patrimônio + Remessa SWIFT, Governança de fechamento mensal, Balanço mensal por produto, Fluxo de conciliação Marketplaces (envio → seleção → lacunas), Leitura de Boleto/Pix, Extrato LisaLog PDF | `FIN-103..106`, `FIN-138..146`, `FIN-160..211` |
| **Operações** | Drawer “Gerenciar grupos”, Histórico de lotes + Evidências de Romaneio, 3 vistas de auditoria LisaLog, Pré-postagens operáveis + Embalagens + Declaração fiscal nos Correios, 5ª etapa (Sucata) + vista tabela na Assistência | `OPE-018..024`, `OPE-061..067`, `OPE-078..100`, `OPE-110..136` |

### 2.3 Ajustes pontuais nas telas já desenhadas
- **#vendas:** filtros cruzados preservados ao trocar data, dois calendários comparativos explícitos, quebra de canais na linha do SKU, exportação **XLSX completo + captura PNG** (hoje a maquete gera só CSV simples — `COM-006..020`).
- **#metas:** estado vazio com 2 portas (importar S&OP ou manual), expansão por canal, troca preço↔margem na grade, indicador de célula bloqueada, persistência real das etapas mensal/semanal (`COM-046..075`).
- **#lancamentos:** aba de recebíveis, paginação real, **ações em lote** (baixar/reverter/excluir com resultado parcial), comentários + auditoria com autor e deep links de filtro (`FIN-114..137`).
- **#inventario / #ficha:** aviso explícito do limite de 2.000 SKUs (`OPE-005`), seletor de colunas, kit virtual, conciliação de CMV com antes/depois, URL + foto local (`OPE-006..041`).
- **#inicio / #kanban / #meu-dia / #calendario:** pendências financeiras na Home (`TRA-003/014`), filas de supervisão e recusa de conclusão pelo servidor (evidência/predecessora — `TRA-257..259`), data real (remover data fixa 11/12/2026) e correção dos bugs de edição/exclusão do Calendário (`TRA-168/169`).

---

## 3. Mapa de Ramificação (para avaliar com calma)

Você comentou que o Aurora pareceu ramificar bastante algumas áreas. O cruzamento dos 1.081 itens mostrou um retrato interessante — em alguns lugares o Aurora **ramificou bem**, em outros **ramificou além do produto atual**, e em dois lugares **concentrou demais**:

| Área | Pareto atual | Aurora (maquete) | Diagnóstico | Recomendação |
|---|---|---|---|---|
| **Administração / Config** | 6 abas em `/configuracoes?tab=` | 1 hub com 3 seções (`Pessoas`, `Configurações`, `Perfil`) | **Simplificou** (6 → 3), mas precisa manter compatibilidade de `?tab=` (`PLA-012`) | **Manter** a consolidação do Aurora com aliases de URL |
| **Importações / Compras** | 2 rotas densas + 4 abas internas | 6 fragmentos (`#importacoes`, `#planejamento`, `#catalogo`, `#tributos`, `#fabricas`, `#pesquisa`) | Separa bem permissões de escrita, mas quebra o fio se a operação não viajar no contexto | **Manter** os 4 pilares principais e **reintegrar `#tributos` como aba dentro de `#catalogo`** (reduz de 6 para 5 e evita duas verdades de NCM) |
| **Marketing / Ads** | 1 página unificada + diálogos | 6 visões incluindo `#criativos` (que não existe no Pareto) | Ramificação excessiva; `#criativos` é superfície nova sem backend | **Consolidar** Painel + Campanhas + Planos em `#ads` com sub-abas leves; abrir importadores na Mesa expansível; deixar Criativos para a Fase 2 |
| **Financeiro** | `/financeiro` único + `/dre` com 6 subáreas | `#financeiro` dividido em 4–5 superfícies, mas `#dre` espremido em 1 visão | **Desequilibrado:** Caixa ficou fragmentado e DRE ficou apertada demais | **Reequilibrar:** agrupar Fluxo + Contas/Avulsas em abas do mesmo workspace `#financeiro`, e abrir sub-abas claras na `#dre` (DRE · Balanço por Produto · Patrimônio · Fechamento) |
| **Luneta / Metas** | 4 rotas (`/luneta`, `/[period]`, `/weekly`, `/overview`) | Tudo em `#metas` | **Concentrou demais:** perdeu deep link por período e retorno direto à etapa | **Manter a continuidade visual do `#metas`**, mas refletir período e etapa na URL (`/vendas/luneta/[period]/[etapa]`) |
| **S&OP** | 1 matriz com 3 sub-abas + split vendas×estoque | Sequência separada (`demanda → cobertura → reposição`) | Ótimo didaticamente, mas tira a visão simultânea de quem opera a matriz todo dia | **Manter as 3 etapas** como modos da mesma tela `#matriz-sop`, devolvendo o **toggle Split Vendas×Estoque** (`COM-099`) |
| **Colaboração (`#canais`, `#documentos`, `#respostas`)** | Só chat interno por operação de Compras | 4 páginas estilo Slack | **Não é migração — é produto novo** (sem backend no Pareto hoje) | **Separar do escopo da migração:** migrar primeiro o chat da operação de Compras (`TRA-194..213`) e atacar Canais/Docs na Fase 2 |

---

## 4. Camada de Animações, Micro-interações e Comportamento

Para tirar o aspecto **“meio duro”** sem alterar um pixel da direção visual aprovada:

1. **Curvas e tempos padronizados:** micro-interações táteis em `120–160 ms` (`cubic-bezier(0.2, 0.8, 0.2, 1)`), drawers/sheets e expansão da Mesa de Arquivos em `220–260 ms` com desaceleração orgânica, e respeito integral a `prefers-reduced-motion`.
2. **Transição viva entre Claro ↔ Escuro:** crossfade suave dos banners ilustrados (`300 ms`) com interpolação dos tokens de cor e deslocamento sutil dos elementos celestes (sol/lua/luzes do porto), reforçando o que você mais gostou no protótipo.
3. **Coreografia de abas e painéis (Tauri):** abertura/fechamento de abas sem pulo seco, indicador de barra ativa deslizante (`layoutId`), redimensionamento fluido do split-pane com snap magnético em 50/50, e recolhimento animado de banner + chat ao abrir a Mesa de Planilhas.
4. **Feedback imediato em tabelas e formulários:** skeleton com proporção real (sem layout shift), destaque breve (`highlight fade`) na linha recém-alterada ou recém-importada, estados otimistas com reversão suave se a API rejeitar, e animações de mola nos cards do Kanban e nos gráficos (tooltip magnético + transição de série ao mudar período).
5. **Teclado de primeira classe:** foco visível consistente, navegação por setas em grades densas (S&OP/Luneta), `Ctrl+K` com abertura instantânea, e `J/K` para pular entre pendências em importações e conciliações.

---

## 5. Armadilhas técnicas descobertas (Python × Rust e dados simulados)

Antes de ligar telas reais, 6 armadilhas precisam de decisão explícita:

1. **Rotas 503 ou retiradas no Rust:** Romaneio (importar, evidências e exportar devolvem `503` no Rust — `OPE-110/128..133`); Retrospectiva mensal foi removida no Rust (`COM-028`); Previsões (`forecasting`) exige flag `FORECAST_WRITE_ACTIONS_ENABLED` (`COM-134`); Etiquetas no Rust rejeita `.xls` e não tem o segundo ERP de fallback do Python (`OPE-057..060`).
2. **Bugs de contrato já existentes no Pareto atual (não portar o bug):**
   - **Recorrência quebrada (`FIN-124/125`):** frontend envia `recurrence` plano, mas Python e Rust leem objeto aninhado (cria 1 lançamento em vez de N).
   - **Conciliação de marketplaces (`FIN-195/196`):** confirmação hoje manda listas vazias e a consulta de lacunas fecha o mês no dia 28 (`PLANILHAS §04`).
   - **Remessa sem atomicidade (`FIN-181/182`):** altera saldo da conta antes de confirmar a criação do lançamento.
   - **Calendário (`TRA-168/169`):** editar evento abre criação duplicada e excluir apenas mostra aviso.
3. **Dados simulados dentro do próprio Pareto atual:** `SOPCashFlowCockpit` (`SANDBOX_CONTAINERS`, `SANDBOX_WEEKS` com junho/2026 hardcoded como realizado — `COM-111..119`), `CockpitDREMatrixView` (`SANDBOX_DRE_DATA` — `COM-120..122`) e `MarketplaceCalendar` (`COM-152`). Nunca migrar como se fossem dados de ERP sem rótulo ou fonte real.
4. **Cortes silenciosos de volume:** Inventário corta em 2.000 SKUs (`OPE-005`) e Financeiro pede 1.000 lançamentos / 500 itens (`FIN-100..110`) sem avisar na tela.
5. **O que preservar fora da UI:** contratos MCP / `bot_query` (`EXT-016..030`, `PLA-117..123`), geradores XLSX do backend Rust (`EXT-031..033`) e conversor CLI JSON→XLSX (`EXT-008`), e eventos de workflow de atraso (`EXT-034..038`, verificando o agendador de `process_pending_events`).
6. **O que deixar de fora da migração:** telas do cliente nativo Windows `pareto-rust` (`EXT-001..015`, aproveitando só as regras de higiene de contexto), console técnico (`PLA-096..107`), widgets legados da Home (`TRA-017..021`), Reembolsos e Previsões sem tela (até entrarem como produto planejado) e divergências de duplicidade entre inventários já mapeadas (`COM-116`×`FIN-216`, `COM-110`≡`FIN-215`, `COM-084`≡`OPE-102`, `FIN-204`≡`OPE-057`).

---

## 6. Ordem recomendada de execução (Migração → Novas Features + Slack)

| Onda | Escopo | Entregável concreto |
|---|---|---|
| **Onda 0 · Fundação & Marca** | Rebrand **Pareto Aurora** / **Pareto Nala**, Login Clerk, Seletor/troca de empresa, RBAC, Shell de abas divididas Tauri vestido de Aurora, Design System + camada de Motion | App autenticado, multi-empresa, com abas divididas fluidas e identidade nova |
| **Onda 1 · Comercial & S&OP** | `#vendas`, `#metas` (Luneta com URLs por período), `#margem`, `#matriz-sop` (com split view e gestão de famílias), `#ads` + Mesa de Planilhas (Shopee/ML/TikTok) | Núcleo de receita e planejamento 100% operacional com planilhas usáveis |
| **Onda 2 · Operações & Logística** | `#inventario`, `#ficha`, Drawer de grupos, `#expedicao` (LisaLog 3 vistas + XLSX), `#correios` (pré-postagens/embalagens/declaração), `#romaneio` (multi-arquivo + evidências), `#assistencia` | Operação diária completa sem depender da UI antiga |
| **Onda 3 · Importações & Financeiro** | `#importacoes` + `#planejamento` (aprovação + Documentos editáveis + Proforma), `#catalogo`/`#tributos`, `#fabricas`, `#pesquisa` (PDF), `#financeiro` (Tesouraria + Fluxo), `#lancamentos` (lote + Boleto/Pix), `#marketplaces`, `#dre` (4 sub-abas) | Fechamento operacional e financeiro completo com correção dos bugs legados |
| **Onda 4 · Trabalho & Transição** | `#inicio` (Home real), `#kanban` (regras de servidor), `#meu-dia`, `#calendario` (corrigido), `#administracao` (aliases `?tab=` + persistência real) + chat da operação de Compras | 100% de paridade funcional com o Pareto atual atingida |
| **Fase 2 · Aurora 2.0 (Propostas + Slack)** | **Colaboração nativa estilo Slack** (canais, threads, DMs, docs vivos, tarefas a partir de mensagens, *Trabalhar junto em uma aba* e *Reunião que continua no gráfico*) + **Inteligência & Automação** (*Voltar no tempo*, *Ensaio da operação*, *Caixa de decisões*, *Automações em ensaio*, *Pergunte ao número* e *Plantão Aurora ↔ Nala*) — detalhes em [PROPOSTAS.md](PROPOSTAS.md) | O salto de produto além do ERP tradicional |
