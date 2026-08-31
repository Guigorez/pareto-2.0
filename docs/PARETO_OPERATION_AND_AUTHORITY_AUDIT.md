# Pareto — Auditoria de páginas, operações, responsabilidades e autoridade

Status: proposta de arquitetura v1.0  
Data da análise: 31 de agosto de 2026

## 1. Decisão executiva

O Pareto não deve organizar acesso por pessoa nem transformar cada endpoint em
uma permissão. O modelo recomendado é:

1. **Time** informa em qual operação a pessoa trabalha: Financeiro, Comercial,
   Marketing, Suprimentos, Operações, TI etc.
2. **Responsabilidade** informa quais trabalhos reais ela pode executar dentro
   dessas operações: lançar movimentação, manter catálogo, importar ADS,
   atualizar estoque etc.
3. **Função** informa o nível de autoridade da pessoa **dentro de cada time**:
   Execução, Supervisão, Gerência ou Diretoria.
4. **Administrador do sistema** é uma autoridade técnica separada. Não é uma
   função operacional e não deve depender de time.

O conceito de **Papel** deve sair da interface. No código atual, Papel e
Responsabilidade são dois pacotes de capacidades com diferenças técnicas que
não geram uma decisão clara para o usuário. A camada de dados pode preservar
temporariamente `AccessRole` para migração, mas a experiência final deve
mostrar somente Time, Responsabilidades e Função.

Na interface atual de Organização & Acessos, a aba e o formulário de Papel já
foram removidos do fluxo operacional. Identificadores técnicos, como slug,
escopo e chaves de capacidade, também não são apresentados ao administrador;
eles continuam disponíveis somente para o resolvedor e para auditoria.

Função não deve conceder automaticamente o direito de editar os dados do
domínio. Um Supervisor Financeiro pode delegar, priorizar, revisar e aprovar o
trabalho da equipe, mas só altera um lançamento se também possuir a
responsabilidade financeira correspondente.

## 2. O que foi auditado

Foram analisados:

- todas as rotas `page.tsx` do frontend;
- menus desktop, mobile e atalhos da paleta de comandos;
- hooks e chamadas de API usados por cada módulo;
- routers de Tarefas, Vendas, Marketing/ADS, Inventário, Compras/Importação,
  Financeiro, LisaLog, Marketplaces, Assistência, Organização, Configuração e
  Auditoria;
- RBAC legado, resolvedor novo de capacidades, vínculos de equipes, funções,
  responsabilidades e coberturas;
- modelos de tarefa, responsáveis e eventos de calendário;
- comportamento atual de carregamento e erros.

As recomendações de interface também consideram as
[Web Interface Guidelines da Vercel](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md),
principalmente na distinção entre carregamento, vazio, erro e acesso negado.

## 3. Diagnóstico do código atual

### 3.1 Proteção de páginas e APIs

Hoje existem três sistemas parcialmente sobrepostos:

- o menu usa o RBAC legado `can_view`, `can_edit` e `can_delete`;
- Configuração, Organização e Auditoria protegem endpoints com
  `RequirePermission`;
- Tarefas começou a usar o novo `EffectiveAccess`, e o piloto já conecta
  `tasks.create`, `tasks.edit`, `tasks.assign`, `tasks.approve`,
  `tasks.boards_manage`, `tasks.columns_manage`, `tasks.tags_manage` e
  `tasks.calendar_manage` a verificações reais;
- o primeiro lote do Financeiro passou a proteger mutações de lançamentos,
  categorias, DRE, anexos e leitura de boletos com `finance.manage`,
  `finance.categories_manage`, `finance.dre_manage` e `finance.boleto_parse`;
- Marketplace e LisaLog também protegem upload, exclusão, confirmação e
  exportação com capacidades explícitas; a leitura permanece separada para
  não bloquear consulta operacional;
- Suprimentos & Importação iniciou a mesma migração: NCM/custos, pedidos,
  operações, documentos, notas, fábricas, catálogo, simulação, etiquetas e
  sincronização S&OP agora exigem capacidades específicas nas mutações;
- Operações & Logística iniciou a mesma migração: inventário, sincronização
  manual com o ERP e assistência técnica agora exigem capacidades específicas
  nas mutações;
- Marketing/ADS iniciou a mesma migração: grupos, gastos, importação,
  reprocessamento e perfil de segurança agora exigem capacidades específicas
  nas mutações;
- Comercial e Planejamento Integrado iniciaram a mesma migração: sincronização
  de vendas, metas, S&OP e exportação de compras agora exigem capacidades
  específicas; análises continuam separadas das mutações;
- a maioria dos endpoints operacionais de Financeiro, Vendas, ADS, Inventário,
  Compras, Importação e Assistência exige autenticação e empresa válida, mas
  não verifica a permissão operacional específica.

No piloto de Tarefas, a autoridade por time já produz concessões limitadas de
`tasks.assign` e `tasks.approve` para Supervisão, Gerência e Diretoria. Isso não
concede edição global nem acesso a outros domínios. A aprovação fica em estado
próprio, separado da coluna do Kanban, e cada decisão gera histórico e auditoria.

Consequência: esconder um item no menu não protege o dado. Uma pessoa
autenticada pode, em vários módulos, chamar diretamente uma API que o menu não
mostra. A primeira regra da implementação precisa ser: **o backend decide; o
frontend apenas representa essa decisão**.

Também não há um bloqueio geral de rota no `MainLayoutWrapper`. Se alguém abrir
uma URL conhecida diretamente, a página tenta carregar normalmente. O
interceptor de API registra o erro no console, mas não traduz `403` em um estado
de produto compreensível.

O contexto determinístico de uma tarefa passou a ter uma API própria. Ela
resume apenas estado persistido e autorização efetiva, permitindo que o
frontend, o widget e a IA usem o mesmo contrato sem duplicar regras.

### 3.2 Divergências já encontradas

| Problema | Evidência | Efeito |
|---|---|---|
| Nome de permissão de Tarefas divergente | Frontend usa `Geral / Trabalho`; backend usa `Geral / Tarefas` | Uma concessão pode não ser reconhecida no outro lado |
| Marketing divergente | Frontend possui `Marketing / Dashboard`; backend registra apenas `Marketing / Anúncios (ADS)` | Menu e API podem discordar sobre o acesso |
| Menu duplicado | Sidebar desktop e mobile mantêm listas independentes | Alterações podem aparecer em um dispositivo e faltar no outro |
| Paleta de comandos separada | Atalhos mantêm outro catálogo de rotas | Página removida pode continuar acessível pela busca |
| Função sem time | `UserFunctionAssignment` liga pessoa e função, mas não a equipe | A mesma pessoa não consegue ser Execução em um time e Supervisão em outro |
| Supervisor por texto | A tarefa procura nomes contendo “supervisor” ou “manager” | Autoridade depende de nomenclatura, não de uma relação confiável |
| Supervisor como responsável | `TaskAssignee.role = supervisor` | Não cria direito de aprovar, rejeitar, reabrir ou delegar |
| Responsáveis duplicados | JSON em `Task.assignees` e tabela `TaskAssignee` coexistem | Há risco de projeções divergirem durante a migração |
| Escopos incompatíveis | Tarefa usa `general/team/personal`; acesso usa `own/team/company/global` | Exige tradução manual e aumenta erro de autorização |
| Capacidades prematuras | Catálogo expõe dezenas de ações, mas somente duas estão implementadas | A tela promete proteção que o backend ainda não realiza |

### 3.3 Autoridade operacional ainda inexistente

O código possui campos de responsável, supervisor opcional, cobertura de
ausência e histórico de alterações. Ainda faltam os elementos que transformam
Supervisão em uma função real:

- relação `pessoa + time + função`;
- quem pode delegar para quem;
- pedido de aprovação;
- decisão de aprovar ou rejeitar com autor, data e justificativa;
- reabertura de trabalho concluído;
- regra contra autoaprovação quando houver risco financeiro;
- fila de pendências do supervisor;
- substituição temporária da autoridade durante ausência;
- políticas por transição de estado;
- auditoria consistente de decisões, não apenas de alterações de campos.

Portanto, ligar o nome “Supervisor” na interface sem construir esse fluxo seria
decorativo.

## 4. Nova arquitetura de navegação

### 4.1 Categorias-mãe recomendadas

| Categoria proposta | Páginas | Decisão |
|---|---|---|
| **Início** | Home | Mantém visão transversal e atalhos pessoais |
| **Trabalho** | Kanban, Meu Dia, Calendário, Histórico, Widget | Mantém as diferentes visões da mesma base de tarefas |
| **Comercial** | Dashboard de Vendas, Metas/Luneta, Viabilidade de Margem | Remove estoque, logística e S&OP de Vendas |
| **Planejamento Integrado** | S&OP; futuramente Plano de Compras e Projeção de Caixa | Nova categoria porque S&OP pertence ao processo, não a uma equipe isolada |
| **Marketing** | ADS, promoções e calendário comercial | Mantém um domínio próprio com ações especializadas |
| **Operações & Logística** | Inventário, Expedição & Etiquetas, Assistência Técnica | Nova categoria; absorve Pós-Venda enquanto houver apenas uma página |
| **Suprimentos & Importação** | Operações de Importação, Catálogo & Fornecedores, Tributos & NCM, Viabilidade de Importação | Renomeia Importação e inclui procurement/sourcing explicitamente |
| **Financeiro** | Posição Consolidada, Lançamentos, Conciliação de Marketplaces, Custos Logísticos | Mantém dado financeiro e recebe a aplicação financeira da LisaLog |
| **Administração** | Pessoas, Times & Acessos; Configurações; Auditoria; Integrações | Separa operação diária da administração técnica |

### 4.2 Categorias atuais que devem mudar

- **Vendas** deve ser renomeada para **Comercial**. O domínio atual contém
  estoque, expedição e planejamento, que não são propriedade exclusiva de
  Vendas.
- **Pós-Venda** deve ser removida como categoria-mãe por enquanto. Com uma única
  página, Assistência Técnica fica mais clara em Operações & Logística. Se o
  produto ganhar Garantias, Trocas, Devoluções e Atendimento, a categoria pode
  voltar.
- **Importação** deve virar **Suprimentos & Importação**, pois catálogo,
  fornecedores, fábricas, pedidos e sourcing começam antes do embarque.
- **Financeiro & Gestão** deve virar somente **Financeiro**. Organização e
  gestão de acessos pertencem a Administração, não ao dashboard financeiro.
- **Sistema** deve virar **Administração**, com Configuração, Organização,
  Auditoria e Integrações como áreas explícitas.
- **Planejamento Integrado** deve ser criado. Colocar S&OP dentro de Vendas
  sugere que Vendas controla sozinha uma decisão que afeta estoque, compras,
  caixa e importação.

### 4.3 Rotas que precisam ser fundidas, divididas ou tratadas como detalhe

| Rota atual | Tratamento recomendado |
|---|---|
| `/compras/catalogo` e `/compras/fabricas` | Manter uma única página “Catálogo & Fornecedores”; a rota de fábricas vira redirecionamento ou aba canônica |
| `/compras/planejamento?operationId=...` | É detalhe de uma operação, não item de menu; migrar para `/suprimentos/importacoes/[id]` |
| `/vendas/marketplace` | Fundir no Dashboard Comercial; hoje repete análises de canal e não está no menu |
| `/vendas/planejamento/sandbox` e `/vendas/planejamento/sandbox-visao-geral` | Não expor em produção; tratar como laboratórios internos até utilizarem dados reais e autorização |
| `/vendas/lisalog` | Dividir em “Expedição & Etiquetas” e “Custos Logísticos”; a mesma tela mistura operação e aplicação financeira |
| `/vendas/inventario` | Migrar para Operações & Logística, preservando redirecionamento temporário |
| `/vendas/assistencia` | Migrar para Operações & Logística |
| `/vendas/planejamento` | Migrar para Planejamento Integrado |
| `/vendas/luneta/[period]`, `/vendas/luneta/[period]/overview` e `/vendas/luneta/[period]/weekly` | Manter como etapas internas do fluxo da Luneta, sem itens adicionais no menu |
| `/widget` | Manter fora do layout principal, mas com a mesma sessão e mesmas decisões de acesso do módulo Trabalho |

## 5. Matriz página por página

Legenda de preparo técnico:

- **Parcial**: existe alguma autorização de backend, mas não cobre o fluxo.
- **Legado**: o menu conhece a permissão, porém o módulo não usa o novo motor.
- **Sem proteção operacional**: há autenticação/empresa, mas não capacidade por
  ação.
- **Proposto**: depende de um fluxo que ainda não existe.

### 5.1 Início e Trabalho

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Home (`/home`) | Início | Consultar resumo comercial, estoque e hub pessoal | Gerência pode ver indicadores ampliados; sem mutações na Home | Legado |
| Kanban (`/tarefas`) | Trabalho | Criar e editar tarefas; vincular responsabilidade; atribuir responsáveis; mover status; alterar prioridade/prazo; gerenciar boards, colunas e etiquetas; excluir tarefa | Supervisor delega, reprioriza, solicita revisão, aprova/rejeita, reabre e acompanha bloqueios | Parcial: criação/edição, distribuição por time, responsabilidade visível nas três visões e aprovação conectadas; falta validar o fluxo completo com usuários |
| Meu Dia (`/tarefas/meu-dia`) | Trabalho | Capturar tarefa; escolher até três compromissos; ordenar; planejar horário; iniciar, pausar e concluir foco | Supervisor não deve controlar o Meu Dia individual; pode apenas enxergar compromissos compartilhados pelo fluxo normal | Parcial |
| Calendário (`/tarefas/calendario`) | Trabalho | Consultar agenda; criar, editar e excluir evento; planejar tarefa; sincronizar Microsoft; iniciar reunião | Supervisor pode planejar eventos da equipe somente com responsabilidade de calendário; integração é permissão separada | Sem proteção completa |
| Histórico (`/tarefas/historico`) | Trabalho | Consultar mudanças, responsáveis, bloqueios e transições | Supervisão consulta histórico da equipe; Gerência consulta histórico ampliado; ações continuam auditadas | Parcial |
| Widget (`/widget`) | Trabalho | Ver compromissos; iniciar/pausar/concluir foco; abrir tarefa no Pareto | Nunca amplia direitos; replica exatamente o acesso efetivo do frontend principal | Parcial |

### 5.2 Comercial e Planejamento Integrado

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Dashboard de Vendas (`/vendas`) | Comercial | Consultar faturamento, pedidos, canais, produtos e localização; exportar imagem/planilha | Supervisão acompanha indicadores; Gerência pode autorizar sincronização/reprocessamento, se atribuído | Legado; endpoints operacionais sem autorização granular |
| Luneta (`/vendas/luneta` e subrotas) | Comercial | Criar ciclo/meta; editar metas e estratégia; adicionar/remover produto; registrar acompanhamento; manter tags; importar S&OP; salvar/excluir período | Supervisor revisa e devolve; Gerência aprova e congela versão; execução edita rascunho | Sem workflow de submissão/aprovação |
| Viabilidade de Margem (`/vendas/viabilidade-margem`) | Comercial | Consultar dados e simular preço, tarifa, custo e margem | Normalmente sem aprovação; salvar uma premissa oficial exigirá responsabilidade específica | Leitura/simulação sem autorização granular |
| S&OP (`/vendas/planejamento`) | Planejamento Integrado | Criar/renomear/excluir aba; alterar período; adicionar, mover, ordenar e remover produto; editar metas mensais; salvar; exportar compras; executar/aceitar/rejeitar sugestão da Nala | Supervisor valida seção da equipe; Gerência aprova cenário; Diretoria congela versão; IA nunca aprova | Sem workflow e sem autorização granular |
| Sandboxes de planejamento (`/vendas/planejamento/sandbox` e `/vendas/planejamento/sandbox-visao-geral`) | Interno | Simular caixa e experimentar a visão geral/DRE com dados de laboratório | Nenhum até virarem produto real | Experimentais; retirar da produção |

### 5.3 Marketing

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Marketing/ADS (`/marketing`) | Marketing | Consultar KPIs; manter grupos e itens; importar gasto; editar/excluir gasto semanal; reprocessar período; reconstruir perfil de segurança; consultar calendário e análises | Supervisor revisa orçamento e distribuição; Gerência aprova reprocessamentos e mudanças sensíveis; IA apenas sugere | Sem proteção operacional granular |

### 5.4 Operações & Logística

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Inventário (`/vendas/inventario`) | Operações & Logística | Consultar estoque; manter grupos; alterar visibilidade de produtos; abrir ficha técnica | Supervisor autoriza ajuste excepcional e acompanha divergência; não ganha edição automática de perfil | Sem proteção operacional granular |
| Produto/SKU (`/vendas/inventario/[sku]`) | Operações & Logística | Editar ficha, descrição e fotos; registrar entrada física; executar conciliação de CMV; consultar histórico | Supervisor revisa ajustes de alto impacto; Financeiro pode conferir CMV sem editar ficha | Sem workflow e sem proteção granular |
| Expedição & Etiquetas (parte de `/vendas/lisalog`) | Operações & Logística | Validar planilha de pedidos; identificar repetidos/lacunas; gerar etiquetas; exportar arquivo de expedição | Supervisor redistribui lote, libera reprocessamento e acompanha exceções | Sem proteção operacional granular |
| Custos Logísticos/LisaLog (parte de `/vendas/lisalog`) | Financeiro | Importar PDF; conferir tarifas unitárias; aplicar custos nas configurações; exportar conferência | Supervisor Financeiro revisa; Gerência confirma aplicação; operação pode consultar sem aplicar | Sem proteção operacional granular |
| Assistência Técnica (`/vendas/assistencia`) | Operações & Logística | Criar, editar, excluir e mover atendimento; atribuir responsável; manter etiquetas; registrar conteúdo | Supervisor distribui chamados, muda prioridade, aprova encerramento/reabertura | Sem aprovação e sem proteção granular |

### 5.5 Suprimentos & Importação

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Operações de Importação (`/compras`) | Suprimentos & Importação | Consultar, criar e excluir operação; editar datas e detalhes; acompanhar cronograma/status | Supervisor delega operação e revisa custos/prazos; Gerência autoriza fechamento | Sem proteção operacional granular |
| Detalhe da Importação (`/compras/planejamento`) | Suprimentos & Importação | Adicionar/editar/excluir produto; alternar modo de cálculo; editar despacho/pagamento/datas; custos definitivos; documentos; notas; contêineres; exportar relatórios | Supervisor revisa carga e documentos; Gerência aprova preço definitivo/fechamento; ações sensíveis exigem separação | Sem workflow e sem proteção granular |
| Catálogo & Fornecedores (`/compras/catalogo`) | Suprimentos & Importação | Criar/editar/excluir produto de compra; criar/editar/excluir fábrica e fábrica de molde; consultar/copiar dados bancários | Supervisor valida cadastro; dados bancários e exclusão pedem capacidade sensível | Sem proteção operacional granular |
| Fábricas (`/compras/fabricas`) | Suprimentos & Importação | Repete a aba de fábricas do catálogo | Não deve ter regra própria; fundir | Rota duplicada |
| Tributos & NCM (`/compras/impostos`) | Suprimentos & Importação | Consultar/criar/editar/excluir NCM; manter alíquotas e custos | Supervisor revisa; Gerência aprova alteração tributária publicada | Sem proteção operacional granular |
| Viabilidade de Importação (`/compras/pesquisa-importacao`) | Suprimentos & Importação | Simular cenário; pesquisar produto/NCM; adicionar produto ao catálogo; salvar premissas; extrair/aplicar dados de PDF/DI | Execução simula; Supervisor publica premissas; Gerência aprova cenário para virar plano | Sem workflow e sem proteção granular |

### 5.6 Financeiro

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Posição Consolidada (`/financeiro`) | Financeiro | Consultar caixa, contas, lançamentos, inventário e importações; abrir detalhes; ajustar/restaurar valores manuais | Supervisor revisa divergências; Gerência aprova override; leitura de diretoria pode ser ampliada | Sem proteção operacional granular |
| Lançamentos (`/financeiro/lancamentos`) | Financeiro | Criar/editar/excluir lançamento; anexar e interpretar boleto; liquidar/reverter; ações em lote; manter categorias e DRE | Supervisor revisa e delega; aprovador liquida; regra de segregação impede criar e aprovar o mesmo lançamento sensível | Sem workflow e sem proteção granular |
| Conciliação de Marketplaces (`/financeiro/marketplaces`) | Financeiro | Importar/excluir arquivo; revisar linhas; consultar cobertura/lacunas; confirmar consolidação | Execução importa e corrige; Supervisor revisa; Gerência confirma consolidação | Confirmação existe, mas não representa uma aprovação autorizada |
| Marketplace analítico (`/vendas/marketplace`) | Comercial | Consultar resumo de canais | Fundir no Dashboard Comercial | Rota redundante |

### 5.7 Administração

| Página | Categoria | Responsabilidades reais | Poderes de função | Preparo |
|---|---|---|---|---|
| Configurações (`/configuracoes`) | Administração | Perfil; parâmetros gerais; modelos; módulos; importação; pessoas/times/acessos; auditoria | Função operacional não concede acesso; somente Administração do Sistema e concessões explícitas | É uma das poucas áreas com proteção de backend, ainda presa ao RBAC legado |
| Pessoas, times e acessos | Administração | Cadastrar/editar/desativar pessoa; criar time; vincular membros; atribuir responsabilidade, função e cobertura | Admin configura; Gerência pode solicitar alteração, não conceder a si mesma | Novo motor existe parcialmente; modelo de Função ainda não está ligado ao time |
| Auditoria | Administração | Consultar eventos, entidades e mudanças | Admin e auditor designado; eventos não podem ser editados | Protegido pelo RBAC legado |
| Login (`/login`) | Acesso | Autenticar | Sem responsabilidade operacional | Clerk/middleware |

## 6. Catálogo recomendado de responsabilidades

As linhas abaixo são itens de negócio apresentados ao administrador. Cada linha
agrupa ações técnicas que fazem sentido juntas. A interface deve usar uma
matriz compacta, por exemplo:

`Lançamentos financeiros | Ver ✓ | Criar/Editar ✓ | Aprovar — | Excluir —`

“Ver” é concedido amplamente nos módulos operacionais quando não houver
sensibilidade; Financeiro, Administração, dados bancários e auditoria podem ter
leitura restrita. Tarefas compartilhadas continuam visíveis a toda a empresa;
tarefas privadas permanecem exclusivas do proprietário.

### Trabalho

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Tarefas compartilhadas | Padrão da empresa | Configurável | Atribuir; priorizar; excluir |
| Quadros Kanban | Sim | Configurável | Criar board; gerenciar colunas |
| Etiquetas de tarefas | Sim | Configurável | Criar/alterar/excluir etiqueta |
| Calendário compartilhado | Sim | Configurável | Excluir evento; sincronizar integração |
| Histórico de tarefas | Configurável | Não | Exportar/auditar, se necessário |
| Modo Foco e Meu Dia | Próprio | Próprio | Usar sugestão de IA |

### Comercial e planejamento

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Indicadores de vendas | Configurável | Não | Exportar relatório |
| Metas/Luneta | Configurável | Configurável | Excluir ciclo; importar S&OP |
| Acompanhamento de metas | Configurável | Configurável | Registrar comentário/log |
| Viabilidade de margem | Configurável | Simular | Publicar premissa oficial |
| Planejamento S&OP | Configurável | Configurável | Criar/excluir aba; alterar período |
| Produtos do S&OP | Configurável | Configurável | Mover/remover/reordenar produto |
| Exportação de compras do S&OP | Configurável | Não | Exportar para Compras |
| Análise Nala de S&OP | Configurável | Não | Executar e aceitar sugestão em rascunho |
| Sincronização de vendas | Configurável | Não | Executar/reprocessar período |

### Marketing

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Indicadores ADS | Configurável | Não | Exportar |
| Grupos de anúncios | Configurável | Configurável | Excluir grupo/item |
| Gastos ADS | Configurável | Configurável | Importar CSV; excluir semana |
| Histórico ADS | Configurável | Não | Reprocessar período |
| Perfil de segurança ADS | Configurável | Não | Reconstruir perfil |
| Calendário comercial | Configurável | Configurável | Publicar promoção/campanha |

### Operações & Logística

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Inventário físico | Configurável | Configurável | Sincronizar; registrar ajuste/entrada |
| Ficha técnica de produto | Configurável | Configurável | Fotos; descrição; CMV |
| Visibilidade de produtos | Configurável | Configurável | Alteração em lote |
| Grupos de produtos | Configurável | Configurável | Excluir grupo/item |
| Expedição e etiquetas | Configurável | Configurável | Validar pedidos; gerar/exportar etiquetas |
| Assistência técnica | Configurável | Configurável | Atribuir; mover status; excluir; encerrar |

### Suprimentos & Importação

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Operações de importação | Configurável | Configurável | Criar/excluir; fechar operação |
| Produtos da operação | Configurável | Configurável | Adicionar/remover; alterar modo de custo |
| Cronograma e despacho | Configurável | Configurável | Alterar datas/pagamento/despachante |
| Custos definitivos | Configurável | Configurável | Publicar valor definitivo |
| Documentos de importação | Configurável | Configurável | Upload; excluir; baixar |
| Notas da operação | Configurável | Configurável | Editar/excluir nota própria ou autorizada |
| Catálogo de compras | Configurável | Configurável | Criar/excluir produto |
| Fábricas e fornecedores | Configurável | Configurável | Dados bancários; excluir cadastro |
| Tributos e NCM | Configurável | Configurável | Publicar/excluir regra tributária |
| Viabilidade de importação | Configurável | Simular/Editar | Salvar premissas; aplicar DI/PDF |
| Relatórios de importação | Configurável | Não | Exportar proforma, invoice, packing list e custos |
| Integração Compras–S&OP | Configurável | Não | Sincronizar/exportar plano |

### Financeiro

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Posição financeira consolidada | Configurável | Não | Ajustar/restaurar override |
| Lançamentos financeiros | Configurável | Configurável | Liquidar; reverter; excluir; ação em lote |
| Recorrências | Configurável | Configurável | Criar/encerrar recorrência |
| Boletos e anexos | Configurável | Configurável | Interpretar documento; aplicar campos |
| Categorias financeiras | Configurável | Configurável | Excluir categoria |
| Estrutura DRE | Configurável | Configurável | Publicar/excluir subcategoria |
| Arquivos de marketplace | Configurável | Configurável | Importar/excluir arquivo |
| Consolidação de marketplace | Configurável | Configurável | Confirmar consolidação |
| Custos LisaLog | Configurável | Configurável | Importar; aplicar tarifas; exportar |

### Administração

| Responsabilidade | Ver | Criar/Editar | Ações especiais |
|---|---:|---:|---|
| Pessoas | Restrito | Restrito | Criar/desativar; redefinir vínculo |
| Times e membros | Restrito | Restrito | Criar/excluir time; mover membro |
| Responsabilidades | Restrito | Restrito | Publicar matriz de acesso |
| Funções de autoridade | Restrito | Restrito | Atribuir por time; conceder temporariamente |
| Coberturas de ausência | Restrito | Restrito | Ativar/encerrar plano |
| Configuração da empresa | Restrito | Restrito | Recalcular tributos; alterar parâmetros |
| Integrações | Restrito | Restrito | Conectar/desconectar; sincronizar |
| Auditoria | Restrito | Não | Exportar, quando criado |

## 7. Funções e “superpoderes”

### 7.1 Matriz de autoridade

| Função no time | Pode executar responsabilidades atribuídas | Delegar | Repriorizar | Solicitar revisão | Aprovar/rejeitar | Reabrir | Ver fila do time |
|---|---:|---:|---:|---:|---:|---:|---:|
| Execução | Sim | Não | Próprias, conforme regra | Sim | Não | Não | Opcional |
| Supervisão | Sim | Sim, dentro do time | Sim | Sim | Sim, quando configurado | Sim | Sim |
| Gerência | Sim | Sim, entre responsáveis do domínio | Sim | Sim | Sim, inclusive decisões sensíveis autorizadas | Sim | Sim |
| Diretoria | Conforme responsabilidades | Sim | Sim | Sim | Decisões estratégicas configuradas | Sim | Visão transversal |

Esses poderes são autoridade sobre o **fluxo**, não acesso automático ao dado.
Um Supervisor de Operações não edita lançamentos financeiros. Uma pessoa que é
Supervisora em Financeiro e Execução em Procurement terá poderes diferentes em
cada time.

### 7.2 Fluxo mínimo de delegação

1. O supervisor escolhe uma demanda ou cria uma nova.
2. O sistema lista apenas pessoas ativas no time ou coberturas válidas.
3. A atribuição registra autor, responsável anterior, novo responsável,
   motivo, prazo e data.
4. A pessoa recebe a demanda no Kanban/Meu Dia, sem ganhar capacidades além das
   necessárias para aquela responsabilidade.
5. A redistribuição aparece no histórico e pode ser desfeita por autoridade
   equivalente.

### 7.3 Fluxo mínimo de aprovação

1. Execução salva o trabalho como rascunho.
2. A ação “Enviar para revisão” cria uma solicitação imutável com a versão dos
   dados submetidos.
3. O aprovador não pode ser o mesmo autor quando a política exigir segregação.
4. Aprovar, rejeitar ou solicitar ajustes exige comentário nas decisões de
   risco.
5. Rejeição devolve ao responsável sem apagar o histórico.
6. Aprovação publica a versão ou executa a ação crítica, conforme o módulo.
7. Alteração posterior cria nova versão e nova aprovação, não reescreve a
   decisão anterior.

### 7.4 Onde aprovação realmente faz sentido

- conclusão/reabertura de tarefas críticas;
- metas e versão oficial do S&OP;
- custos definitivos e fechamento de importação;
- alteração publicada de NCM/tributos;
- ajuste relevante de estoque/CMV;
- liquidação ou exclusão de lançamento financeiro;
- confirmação de consolidação de marketplace;
- aplicação de tarifas LisaLog;
- encerramento excepcional de assistência técnica;
- reprocessamentos que alteram histórico de ADS/vendas.

Não vale criar aprovação para captura do Meu Dia, simulação de margem,
visualização de dashboard ou edição de preferências pessoais.

## 8. Como a interface reage às permissões

### 8.1 Matriz de estados

| Situação | Menu | URL direta | Conteúdo | Botões e campos |
|---|---|---|---|---|
| Carregando acesso | Pode exibir estrutura neutra | Aguarda resolução | Skeleton de carregamento | Inativos durante a carga |
| Sem permissão de ver | Item oculto | Estado 403 claro | “Você não tem acesso a esta área” + voltar/solicitar acesso | Não renderizar dados |
| Pode ver, não editar | Item visível | Página normal | Dados reais em modo leitura | Ocultar ações primárias de criar/editar; mostrar cadeado com motivo apenas quando a descoberta da ação for útil |
| Pode editar, não excluir | Item visível | Página normal | Dados reais | Editar visível; excluir oculto ou bloqueado com explicação |
| Ação sensível depende de aprovação | Item visível | Página normal | Rascunho e estado do fluxo | Botão “Enviar para aprovação”; não mostrar “Aprovar” ao autor sem autoridade |
| Permissão mudou durante a sessão | Item pode desaparecer após atualização | Backend retorna 403 | Manter dados já carregados somente se não forem sensíveis; informar mudança e atualizar acesso | Reverter atualização otimista e explicar |
| Recurso privado de outra pessoa | Não aplicável | Responder 404 | Não confirmar que o recurso existe | Nenhuma ação |
| Falha técnica | Item continua visível | Estado de erro | Mensagem de falha + tentar novamente | Não apresentar como “sem permissão” |
| Lista vazia autorizada | Item visível | Página normal | Empty state com próxima ação permitida | Criar somente se autorizado |

### 8.2 Decisões obrigatórias de UX

- **Skeleton significa carregamento, nunca acesso negado.** Usá-lo para negar
  acesso deixa a pessoa esperando algo que não chegará.
- Esconder o item do menu reduz ruído, mas uma URL direta deve mostrar um 403
  útil, não tela branca, erro genérico ou redirecionamento silencioso.
- Em modo somente leitura, a página permanece funcional para consulta. Campos
  viram texto ou controles `readOnly`; não se deve cobrir a tela inteira com
  uma camada opaca.
- Botões principais sem autorização devem ser omitidos. Em ações contextuais
  importantes para aprendizado, um controle bloqueado pode aparecer com
  tooltip: “Somente Supervisão Financeira pode confirmar a consolidação”.
- Toda negação de backend precisa gerar mensagem amigável. O console pode
  guardar diagnóstico técnico, mas não é resposta ao usuário.
- Menus, paleta de comandos, widget, atalhos da Home e links internos devem
  consumir a mesma fonte de navegação e a mesma decisão de acesso.
- Não se deve baixar dados de uma página proibida para depois escondê-los com
  CSS.

## 9. Arquitetura técnica recomendada

### 9.1 Modelo organizacional

Substituir o vínculo global de função por um vínculo por equipe:

```text
Pessoa
  └─ vínculo com Time
       ├─ função: execução | supervisão | gerência | diretoria
       ├─ início/fim da autoridade
       └─ responsabilidades atribuídas
```

Implementação escolhida para o primeiro corte: adicionar `authority_level` ao
`OrganizationTeamMembership`. É a opção mais simples para a realidade atual e
mantém a autoridade explicitamente presa ao time. Se futuramente houver mais de
uma autoridade simultânea no mesmo time, pode-se evoluir para uma tabela
`TeamFunctionAssignment` sem alterar a experiência do usuário.

`UserFunctionAssignment` atual continua somente como legado descritivo durante a
migração e não é fonte de autoridade.

### 9.2 Motor único de autorização

Criar uma dependência de backend baseada em capacidade efetiva, por exemplo:

```python
Depends(require_capability("finance.postings.manage"))
```

Ela deve receber, quando aplicável, empresa, time, proprietário e recurso-alvo.
Cada comando de mutação faz sua própria verificação. Não basta proteger somente
o `GET` da página.

O endpoint `/organization/access/me` deve ser a fonte do frontend e devolver:

- responsabilidades e ações efetivas;
- função por time;
- concessões temporárias e data de expiração;
- motivos/proveniência da concessão;
- ações de autoridade disponíveis;
- versão do conjunto de acesso para invalidação de cache.

### 9.3 Componentes de frontend

Criar componentes e hooks compartilhados:

- `AccessBoundary`: resolve carregar, negar, permitir ou falhar;
- `Can`: renderiza uma ação quando a capacidade está presente;
- `ActionGuard`: bloqueia ação sensível e explica o motivo;
- `ForbiddenState`: estado 403 padronizado;
- `ReadOnlyBanner`: informa que a página está em consulta;
- `useEffectiveAccess`: consulta única com cache e invalidação;
- `navigationCatalog`: fonte única para sidebar desktop, mobile, Home e paleta.

Esses componentes melhoram consistência, mas nunca substituem a autorização da
API.

### 9.4 Camada de trabalho e decisões

Nem todo registro financeiro ou de importação deve virar uma tarefa completa.
O caminho mais seguro é criar uma camada pequena de ligação:

- `work_bindings`: liga `task_id` a `resource_type/resource_id`;
- `assignment_events`: registra delegação e redistribuição;
- `approval_requests`: registra item, versão, estado, solicitante e aprovador;
- `approval_decisions`: registra decisão, justificativa e snapshot;
- `workflow_policies`: define quais ações exigem aprovação e qual função pode
  decidir;
- `workflow_events`: trilha imutável de transições.

Assim o Kanban mostra e distribui trabalho, enquanto cada módulo continua dono
do seu dado. Aprovar uma tarefa não deve, por acidente, aprovar um pagamento;
a política do recurso decide o efeito.

### 9.5 IA depois do determinismo

O sistema consegue produzir bastante inteligência sem gastar tokens:

- caminhos de conclusão definidos por tipo de responsabilidade;
- checklists gerados por regra;
- detecção de prazo, bloqueio, dependência e falta de responsável;
- sugestão de próximo passo por estado do workflow;
- fila de supervisão ordenada por risco e vencimento;
- redistribuição baseada em time, capacidade, carga e cobertura;
- alertas de segregação de função e autoaprovação;
- resumo determinístico do histórico.

A IA entra depois para explicar contexto, decompor trabalho não estruturado,
resumir documentos e sugerir planos. Ela não deve decidir permissão, aprovar
ação financeira nem alterar dados críticos sem confirmação humana.

## 10. Ordem de implementação

### Fase 0 — Corrigir falsas garantias

1. Não permitir atribuir capacidades marcadas como não implementadas.
2. Corrigir os nomes divergentes de Tarefas e Marketing.
3. Padronizar resposta 403 no frontend.
4. Centralizar o catálogo de navegação.
5. Ocultar sandbox e consolidar rotas duplicadas.

### Fase 1 — Modelo simples no administrador

1. Interface final: Pessoas → Times → Responsabilidades → Função no time.
2. Remover Papel da experiência do usuário.
3. Ligar Função ao vínculo pessoa-time.
4. Manter Admin como autoridade técnica separada.
5. Migrar as concessões existentes sem retirar o acesso do administrador
   `guilherme.andrade@animoshop.com.br`.

### Fase 2 — Autorização real por domínio

1. Trabalho/Tarefas.
2. Financeiro.
3. Suprimentos & Importação.
4. Operações, Inventário e LisaLog.
5. Marketing/ADS.
6. Comercial, Luneta e S&OP.
7. Assistência Técnica.

Para cada domínio: backend, testes, frontend, auditoria e estado 403 são uma
única entrega. Não ativar uma responsabilidade antes de todos esses pontos.

### Fase 3 — Delegação

1. Função por time.
2. Relação de supervisão derivada do time.
3. Atribuir/redistribuir com motivo.
4. Fila do supervisor.
5. Cobertura por férias distribuída entre várias pessoas.
6. Histórico e notificações.

### Fase 4 — Aprovação

1. Infraestrutura de solicitações e decisões.
2. Tarefas críticas e S&OP como piloto.
3. Financeiro com segregação de função.
4. Importação/custos definitivos.
5. Marketplace/LisaLog.
6. Ajustes de estoque e encerramento de assistência.

### Fase 5 — Navegação nova e inteligência

1. Aplicar a nova distribuição de categorias.
2. Dividir Expedição/Etiquetas de Custos LisaLog.
3. Mover S&OP para Planejamento Integrado.
4. Criar resumos, checklists e caminhos determinísticos.
5. Medir lacunas antes de ampliar a IA.
6. Construir o widget sobre as mesmas APIs e decisões efetivas.

## 11. Critérios de aceite

O novo modelo só estará pronto quando:

- uma pessoa puder ter funções diferentes em times diferentes;
- uma responsabilidade ativa corresponder a verificações reais no backend;
- abrir uma URL proibida nunca carregar dados protegidos;
- todas as mutações importantes retornarem 403 sem a capacidade correta;
- frontend, widget e API produzirem a mesma decisão;
- Supervisor puder delegar, acompanhar, aprovar/rejeitar e reabrir dentro do
  próprio time;
- Supervisor não ganhar edição de outro domínio por causa do título;
- decisões sensíveis registrarem autor, momento, versão e justificativa;
- cobertura de férias puder distribuir responsabilidades entre várias pessoas;
- tarefas privadas continuarem privadas;
- navegação desktop, mobile, Home e paleta usarem um catálogo único;
- skeleton, vazio, erro e acesso negado forem estados diferentes;
- IA não puder contornar autorização nem confirmar ação crítica.

## 12. Conclusão

A reorganização de páginas e o novo modelo de autoridade precisam caminhar
juntos. Mudar somente o menu deixaria a arquitetura mais bonita, mas manteria o
problema de segurança e o Supervisor decorativo. Implementar somente
capacidades, por outro lado, perpetuaria uma navegação que não representa como
a empresa trabalha.

O melhor primeiro corte é: simplificar o administrador para **Time,
Responsabilidade e Função por time**, corrigir a autorização real de um domínio
por vez e começar pelos módulos de maior risco e uso diário. O Kanban continua
como camada transversal de trabalho; os módulos continuam donos dos dados; e a
função de autoridade governa delegação e decisão, sem substituir as
responsabilidades operacionais.
