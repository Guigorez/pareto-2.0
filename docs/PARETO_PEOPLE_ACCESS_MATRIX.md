# Matriz de pessoas, autoridade e responsabilidades

**Status:** decisão funcional consolidada em 01/09/2026  
**Objetivo:** servir como fonte de verdade para configurar equipes, responsabilidades, autoridade e fluxos de aprovação no Pareto.

## Regras que valem para todos

- Tarefas compartilhadas ficam visíveis para a empresa. Tarefas privadas continuam restritas às pessoas participantes.
- Função/cargo descreve a posição profissional; não concede acesso sozinho.
- Equipe define o contexto operacional e a autoridade naquela área.
- Responsabilidade representa o trabalho que a pessoa pode executar.
- Autoridade de supervisão/gerência concede poderes de fluxo (criar, distribuir, revisar e aprovar tarefas) conforme o escopo definido.
- Ser administrador técnico não transforma a pessoa em responsável operacional por todas as áreas.
- S&OP só pode ser editado por **Fernando, Carlos e Guilherme**. Os demais podem visualizar.
- Uma atividade externa só pode ser concluída com evidência registrada: anexo, link, protocolo, comentário, data/canal ou resposta recebida.

## Matriz consolidada

| Pessoa | Contexto principal | Autoridade | Pode executar | Pode delegar/aprovar | Restrições e observações |
| --- | --- | --- | --- | --- | --- |
| **André** | Financeiro | Supervisão | Não é executor habitual; revisa dados e entregas | Cria e distribui tarefas financeiras; revisa e aprova entregas | Não edita lançamentos operacionais. Deve validar a DRE antes de sua apresentação. Supervisor padrão de Camila. |
| **Bruno** | Nenhum | Somente leitura | Nenhuma | Nenhuma | CEO apenas descritivo. Não é admin, não cria, edita, delega ou aprova. Nenhum fluxo pode depender dele. |
| **Camila** | Financeiro | Execução | Todo o Financeiro: pagamentos, lançamentos, boletos, categorias, DRE, marketplaces e LisaLog | Não | Prepara a DRE e registra evidências de cobranças externas. A aprovação final fica com André. |
| **Caio** | Financeiro; Procurement/Importação; Operações/Logística | Execução | Financeiro operacional, pedidos, operações, documentos, notas, fábricas, catálogo, tributos, simulações, estoque/inventário, etiquetas e despacho/LisaLog | Não | Não edita S&OP. Não delega nem aprova. |
| **Carlos** | Chefe de Procurement/Compras; TI; escopo operacional geral | Gerência operacional | Todas as capacidades operacionais atualmente protegidas | Cria, edita, delega, revisa e aprova | Não administra usuários, permissões, equipes ou configurações técnicas. É supervisor padrão de Caio e Guilherme em Procurement. Editor de S&OP. |
| **Fernando** | Gerência geral; escopo operacional geral | Gerência operacional | Todas as capacidades operacionais atualmente protegidas | Cria, edita, delega, revisa e aprova | Mesmo nível de autoridade de Carlos. Editor de S&OP. Não é admin. |
| **Guilherme** (`guilherme.andrade@animoshop.com.br`) | Admin; Procurement; TI | Admin técnico + execução operacional | Procurement e TI; editor de S&OP | Pode tecnicamente administrar o sistema; no Procurement, sua entrega depende de Carlos | Admin técnico não substitui a aprovação empresarial de Carlos. Ações administrativas fora das responsabilidades devem ser auditadas. |
| **Welington** | Operações/Logística; Marketing; Vendas | Execução | Operações, inventário, RMA, etiquetas/LisaLog, ADS, metas, acompanhamento e sincronização de vendas | Não | Não edita S&OP. Não delega nem aprova. |
| **Diretoria** | Cadastro indevido | Nenhuma | Nenhuma | Nenhuma | Não atribuir acesso. Desativar depois da revisão, preservando histórico. |
| **Rodrigo Cunha** | Cadastro indevido | Nenhuma | Nenhuma | Nenhuma | Ignorar e desativar depois da revisão, preservando histórico. |
| **Rodrigo Dantas** | Cadastro indevido | Nenhuma | Nenhuma | Nenhuma | Ignorar e desativar depois da revisão, preservando histórico. |

## Responsabilidades operacionais previstas

As responsabilidades abaixo devem ser atribuídas às pessoas, sem transformar o cargo em um pacote de acesso:

### Financeiro

- Operação financeira: lançamentos, pagamentos, categorias e leitura de boletos — Camila, Caio.
- Preparação da DRE — Camila, Caio.
- Operação de marketplaces — Camila, Caio.
- Gestão LisaLog — Camila, Caio e Welington quando a atividade for despacho/logística.
- Revisão e aprovação financeira — André; Carlos e Fernando podem intervir como gerentes operacionais.

### Procurement e importação

- Pedidos, operações, documentos e notas — Caio, Carlos, Guilherme.
- Fábricas, catálogo e tributos — Caio, Carlos, Guilherme.
- Simulações — Caio, Carlos, Guilherme.
- Etiquetas de importação/logística — Caio, Carlos, Guilherme quando operacionalmente necessário.
- Aprovação e revisão de entregas de Caio/Guilherme — Carlos.

### Operações e logística

- Estoque e inventário — Caio e Welington; Carlos/Fernando podem atuar por autoridade operacional.
- Etiquetas, despacho e LisaLog — Caio e Welington.
- RMA/assistência — Welington; demais gerentes somente quando necessário.

### Marketing e vendas

- ADS operacional — Welington; gerentes podem intervir.
- Metas e acompanhamento de vendas — Welington; gerentes podem revisar/aprovar.
- Sincronização de vendas — Welington; gerentes podem executar.
- S&OP — edição exclusiva de Fernando, Carlos e Guilherme.

### TI

Não há ainda módulo ou catálogo de atividades de TI no Pareto. Guilherme é a referência da área; demandas de TI devem ser registradas como tarefas comuns até existir um fluxo próprio. Não criar permissões técnicas fictícias.

## Fluxos de aprovação

### Financeiro

`Camila/Caio executam → registram evidências → André revisa → aprovado ou ajustes solicitados`

Cobranças externas devem separar a ação de cobrar da chegada da resposta:

`Cobrar contabilidade → Aguardando terceiro → Resposta recebida → Revisão → Aprovação`

### Procurement

`Caio/Guilherme executam → Carlos revisa → aprovado ou ajustes solicitados`

Fernando pode acompanhar ou executar como gerente par, mas não substitui automaticamente Carlos como supervisor funcional de Procurement.

### S&OP

Fernando, Carlos e Guilherme são editores pares. Até existir uma regra diferente, não há aprovador obrigatório entre eles.

## Mudanças técnicas necessárias

1. Criar o perfil de **Gerência operacional geral**, com escopo empresarial e todas as capacidades operacionais protegidas, sem capacidades administrativas.
2. Diferenciar autoridade técnica de administração do sistema; `is_superuser` não deve ser usado como aprovação empresarial.
3. Fazer supervisão/gerência conceder também criação e edição de tarefas no escopo da equipe, para André conseguir criar e distribuir demandas financeiras.
4. Implementar supervisor obrigatório por fluxo, começando por Carlos em Procurement e André no Financeiro.
5. Implementar estados e aprovação da DRE: `Rascunho → Em revisão → Ajustes solicitados/Aprovada → Apresentada`.
6. Separar operação e confirmação de marketplace; Camila/Caio operam, André aprova.
7. Aplicar `sales.sop_manage` apenas a Fernando, Carlos e Guilherme; os demais permanecem em leitura.
8. Permitir atribuição de responsabilidades em lote por pessoa/equipe, usando prévia e auditoria.
9. Desativar contas indevidas sem apagar histórico: Diretoria, Rodrigo Cunha e Rodrigo Dantas.
10. Adicionar registro de evidência e estado `Aguardando terceiro` para atividades externas.

## Ordem recomendada de implementação

1. Confirmar os IDs/e-mails das contas válidas e identificar as três contas indevidas.
2. Criar equipes e atribuições de autoridade.
3. Criar o catálogo de responsabilidades operacionais.
4. Aplicar a matriz por pessoa em modo de prévia.
5. Implementar os supervisores obrigatórios e a regra de S&OP.
6. Validar visualmente com o usuário e só então ativar os fluxos de aprovação.

