# Finance Module Context

## Overview
The Finance module serves as the central ledger for all financial transactions, handling payables, receivables, and providing a comprehensive view of the company's financial health via a dynamic DRE (Demonstração do Resultado do Exercício / Income Statement).

## Core Domain & Logic
1. **Financial Postings (Contas a Pagar/Receber):** Tracks individual transactions (`FinancialPosting`) including due dates, payment dates, amounts, fines, and interest. Postings can be recurring.
2. **Categorization:** Every posting is linked to a `FinancialCategory` (customizable per company) for high-level expense/income tracking.
3. **DRE (Income Statement):** Postings are mapped to predefined DRE subcategories (e.g., salarios, tecnologia_sistemas, juros_pronampe) to automatically generate real-time profit and loss statements.
4. **Marketplace Consolidation:** An advanced sub-module that processes marketplace financial settlement files to reconcile expected ERP revenues/fees against actual deposits.

## Key Models
- `FinancialPosting`: The central ledger entry for payables and receivables.
- `FinancialCategory`: Custom, color-coded tagging for financial entries.
- `PostingType`, `PostingStatus`: Enums defining the lifecycle and direction of cash flow.
