# Resolução: Desalinhamento do DatePicker (Dropdown)

## O Problema
No componente `GuilherminaInsights.tsx`, o botão de seleção de data (DatePicker) utilizava o componente `<Popover>` da biblioteca Radix UI. 

Apesar de o Popover ser excelente na maioria dos casos, ele estava sendo renderizado dentro de um contexto complexo de layout (Header com Flexbox, `align-items`, etc). Isso fazia com que:
1. Renderizar com o **Portal ativo (`portal={true}`)**: O menu perdia as coordenadas exatas devido aos contextos de empilhamento do CSS. O dropdown "dançava" pela tela ou ficava muito deslocado para a esquerda.
2. Renderizar **Inline sem Portal (`portal={false}`)**: A matemática do Popover ainda tentava usar a lógica do *Popper.js* para calcular posição, e o container se comportava como um elemento *flex*, forçando o calendário para cima do próprio botão.

## A Solução (Abordagem Absoluta e Manual)

Em alinhamento com a estratégia adotada no arquivo `problema-dropdown.md` (onde o `MonthPicker` foi recriado de forma *inline*), **abandonamos o uso do componente Popover do Radix para este caso específico**.

### Como foi feito:

Substituímos todo o Wrapper do Popover por uma estrutura clássica do CSS (`relative` + `absolute`):

```tsx
<div className="relative">
  {/* Trigger (Botão) */}
  <Button onClick={() => setCalendarOpen(!calendarOpen)}>...</Button>
  
  {/* Conteúdo Dropdown */}
  {calendarOpen && (
    <>
      <div 
        className="fixed inset-0 z-40" 
        onClick={() => setCalendarOpen(false)}
      />
      <div className="absolute right-0 top-full mt-2 z-50 bg-white shadow-md">
        <Calendar />
      </div>
    </>
  )}
</div>
```

### Vantagens dessa solução:
- **`relative` no Container:** Mantém tudo encapsulado.
- **`absolute right-0 top-full mt-2`**: A propriedade `top-full` garante matematicamente que o calendário só começará *abaixo* do limite inferior do botão. A propriedade `right-0` prende ele na borda direita do botão.
- **Fundo Fixo Invisível (`inset-0`)**: Adicionamos um *backdrop* invisível de clique para fechar o calendário ao clicar fora, simulando a funcionalidade nativa do *ClickOutside* do Popover.
- **Previsibilidade:** Sem cálculos dinâmicos de Javascript via *Popper.js*. Renderização por conta do motor CSS puro do navegador.

Dessa forma, garantimos estabilidade visual em qualquer resolução ou zoom do usuário.
