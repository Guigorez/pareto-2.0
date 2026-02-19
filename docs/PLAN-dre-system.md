# PLAN-dre-system - DRE Structure Definition

## 1. Context & Objective
Translate the user's legacy spreadsheet DRE (Demonstração do Resultado do Exercício) into the Pareto 2.0 system.
**Current Focus**: Frontend Visualization & Structure (Mock Data). No backend integration yet.

## 2. Structure Breakdown (The 5 Blocks)

### Block 1: Receita (Revenue)
| Item | Source (Future) | Logic |
| :--- | :--- | :--- |
| **(+) Faturamento Bruto** | Sales Module | Sum `total_value` of all orders |
| *(-) Impostos* | Sales (Calc) | `Faturamento * TaxRate` (Simples Nacional) |
| *(-) Devoluções* | Refunds Module | Sum `amount` of approved refunds |
| **(=) RECEITA LÍQUIDA** | Calculated | `Faturamento - Impostos - Devoluções` |

### Block 2: Custo do Produto (COGS)
| Item | Source (Future) | Logic |
| :--- | :--- | :--- |
| *(-) CMV* | Sales/Inventory | Sum `total_cost` of sold items |
| *(-) Lisa Variável* | Finance (Tags) | Fulfillment/Logistics costs (Variable) |
| **(=) LUCRO BRUTO** | Calculated | `Receita Líquida - CMV - Lisa Variável` |

### Block 3: Vendas (Variable Expenses)
| Item | Source (Future) | Logic |
| :--- | :--- | :--- |
| *(-) Taxas Marketplace* | Sales (Fees) | Sum marketplace commissions |
| *(-) Frete Envio* | Sales (Freight) | Shipping costs paid by seller |
| *(-) ADS* | Finance (Tags) | Marketing/Ads spend |
| **(=) MARGEM CONTRIBUIÇÃO** | Calculated | `Lucro Bruto - Taxas - Frete - Ads` |

### Block 4: Estrutura (Fixed OPEX)
| Item | Source (Future) | Logic |
| :--- | :--- | :--- |
| *(-) Gastos Fixos* | Finance (Cat) | Sum of Fixed Categories |
| *> Logística: Lisa Fixo* | Finance (Cat) | Fixed warehousing costs |
| *> Pessoal: Salários* | Finance (Cat) | Payroll |
| *> Tecnologia/Sistemas* | Finance (Cat) | Software subscriptions |
| *> Admin/Outros* | Finance (Cat) | General admin expenses |
| **(=) EBITDA** | Calculated | `Margem Contribuição - Gastos Fixos` |

### Block 5: Financeiro (Financial Result)
| Item | Source (Future) | Logic |
| :--- | :--- | :--- |
| *(-) Despesas Financeiras* | Finance (Cat) | Bank fees, interest, loans |
| **(=) LUCRO LÍQUIDO** | Calculated | `EBITDA - Despesas Financeiras` |

## 3. Visualization Strategy (Frontend)

### Table View
- **Expandable Rows**: Click on "Gastos Fixos" to see breakdown (Logística, Pessoal, etc.).
- **Percentage Column**: Vertical analysis (% of Gross Revenue).
- **Trend Column**: Comparison vs previous month.

### Sankey Diagram (Flow)
- **Nodes**: Blocks 1 to 5 + Net Profit.
- **Goal**: Show where the money "leaks" at each stage.

## 4. Implementation Steps (Frontend Only Phase)
1.  **Mock Data Structure**: Create a JSON structure reflecting the 5 blocks above with realistic sample values.
2.  **DRE Component**: Build the table with the logic defined above.
3.  **Sankey Adaptation**: Update the Sankey chart to use the detailed nodes from the 5 blocks.

## 5. Verification
- [ ] Visual check: Does the Sankey flow match the Table total?
- [ ] Layout check: Is the hierarchy clear (Bold headers, indented sub-items)?
- [ ] Responsive check: Does it work on smaller screens?
