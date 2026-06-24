# Documentação: Componentes de Abas (Tabs) com Contadores

Esta documentação explica a estrutura e o estilo implementados para os botões de abas (Tabs) na página de lançamentos financeiros (`app/finance/postings/page.tsx`), especificamente as abas "A Pagar", "A Receber" e "Histórico".

## Visão Geral

Os botões de aba foram construídos utilizando o componente `Tabs` (baseado no Radix UI), com customizações de estilo via Tailwind CSS para criar uma aparência limpa e moderna (estilo "linha" ou `variant="line"`). Um destaque importante é a inclusão de *badges* dinâmicos que exibem o número de itens pendentes em cada categoria.

## Estrutura do Código

A estrutura principal é composta pelos componentes `TabsList` e `TabsTrigger`. Aqui está o trecho principal do código:

```tsx
<TabsList variant="line" className="flex justify-start gap-6 border-b border-gray-200/60 pb-px w-auto h-auto">
    {/* Aba A Pagar */}
    <TabsTrigger value="inbox" className="px-1 pb-3 text-[14px] data-[state=active]:text-slate-900">
        A Pagar
        {pendingPayables.length > 0 && (
            <span className="ml-2 py-0.5 px-2 bg-slate-100 text-slate-700 rounded-full text-[11px] font-mono font-semibold">
                {pendingPayables.length}
            </span>
        )}
    </TabsTrigger>

    {/* Aba A Receber */}
    <TabsTrigger value="receivables" className="px-1 pb-3 text-[14px] data-[state=active]:text-green-600">
        A Receber
        {pendingReceivables.length > 0 && (
            <span className="ml-2 py-0.5 px-2 bg-green-100 text-green-700 rounded-full text-[11px] font-mono font-semibold">
                {pendingReceivables.length}
            </span>
        )}
    </TabsTrigger>

    {/* Aba Histórico */}
    <TabsTrigger value="history" className="px-1 pb-3 text-[14px]">
        Histórico
    </TabsTrigger>
</TabsList>
```

## Detalhamento da Implementação

### 1. O Container Principal (`TabsList`)
- `variant="line"`: Define que o estilo visual das abas ativas será uma linha inferior, em vez de um botão sólido.
- `flex justify-start gap-6`: Organiza os botões em linha horizontal com um espaçamento consistente (`gap-6`) entre eles.
- `border-b border-gray-200/60 pb-px`: Cria uma linha delimitadora muito sutil na parte inferior de toda a lista de abas, dando uma base visual para as linhas indicadoras de aba ativa se apoiarem.

### 2. Os Botões Individuais (`TabsTrigger`)
- **Espaçamento e Tipografia**: `px-1 pb-3 text-[14px]` garante que o texto tenha o tamanho ideal e que haja respiro suficiente na parte inferior (`pb-3`) para que a linha indicadora de estado ativo não fique colada no texto.
- **Estilos de Estado Ativo**: Utilizamos o seletor `data-[state=active]` (recurso do Radix UI) para mudar a cor do texto e de outros elementos apenas quando a aba está selecionada.
  - Aba "A Pagar": `data-[state=active]:text-slate-900` (escurece o texto ao ativar).
  - Aba "A Receber": `data-[state=active]:text-green-600` (o texto fica verde para enfatizar que se trata de uma entrada de receita).

### 3. Contadores Dinâmicos (Badges)
A parte mais interativa das abas são os contadores. Eles são renderizados condicionalmente:

```tsx
{pendingPayables.length > 0 && ( ... )}
```
Isso garante que o *badge* só apareça se houver itens pendentes (maior que zero). Se a lista estiver vazia, o contador não aparece, mantendo a aba com visual limpo.

**Estilização dos Badges:**
- **Posicionamento e Forma**: As classes `ml-2 py-0.5 px-2 rounded-full` afastam o badge do texto, ajustam o preenchimento interno e deixam as bordas totalmente arredondadas (formato de pílula).
- **Tipografia**: O uso de `text-[11px] font-mono font-semibold` define uma fonte monoespaçada e menor, que é a escolha ideal para exibir números, garantindo que o texto seja legível e alinhado.
- **Cores Semânticas**:
  - **A Pagar**: `bg-slate-100 text-slate-700` (um fundo cinza claro com texto escuro, mantendo um tom neutro de alerta/trabalho pendente).
  - **A Receber**: `bg-green-100 text-green-700` (fundo verde claro com texto verde escuro, associado à positividade de receber pagamentos).

## Resumo das Decisões de Design
1. **Feedback Visual Imediato**: O usuário sabe instantaneamente quantos lançamentos precisam de sua atenção sem precisar clicar e entrar na aba.
2. **Cores com Significado (Semânticas)**: O uso de tons de verde especificamente para os recebíveis ajuda a construir um modelo mental imediato de que a área diz respeito à entrada de fluxo de caixa.
3. **Limpeza Visual (Clean UI)**: Esconder o contador quando não há itens (quando o valor é zero) ajuda a evitar sobrecarga cognitiva na interface.
