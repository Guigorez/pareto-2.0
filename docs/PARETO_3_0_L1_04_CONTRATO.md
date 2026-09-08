# Pareto 3.0 — Contrato Semântico de Reembolsos e Pós-Venda (L1-04)

- **Data:** 07/09/2026.
- **Status:** Entregue para avaliação da coordenação (Gemini 3.8 Flash, execução direta).
- **Módulos:** `backend/app/modules/refunds/consultative/`, `backend/app/modules/refunds/__init__.py`, `backend/tests/test_refund_consultative_contract.py`.
- **Referências:** Cartão L1-04 de [Plano Leva 1](PARETO_3_0_LEVA_01.md), Seções 3.1 e 5.5 de [Baseline L1-00](PARETO_3_0_L1_BASELINE.md), [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md).

---

## 1. Objetivo e Escopo

Entregar o contrato consultável de reembolsos e pós-venda, segregando rigorosamente solicitação, decisão comercial, liquidação financeira e retorno físico da mercadoria. O pacote elimina a agregação cega de solicitações como perdas financeiras (**Achado F13**), reconhece a perda de evidências brutas na ingestão legada de marketplace (**Achado F15** / **Diretriz R03**) e previne a dupla dedução na DRE quando o desconto já tiver sido absorvido no repasse bancário.

---

## 2. Resolução dos Problemas Estruturais (F13, F15 e R03)

1. **Separação em Quatro Dimensões Independentes:**
   - **Solicitação (`RefundRequestDimension`):** Rastreia se o cliente solicitou, se o lojista aprovou ou rejeitou, e o motivo.
   - **Movimento Financeiro (`RefundFinancialDimension`):** Rastreia se o valor foi efetivamente descontado no repasse do marketplace (`DEDUCTED_BY_MARKETPLACE`), se está pendente (`PENDING_SETTLEMENT`) ou se foi estornado diretamente.
   - **Movimento Físico (`RefundPhysicalDimension`):** Rastreia se houve devolução de pacote e se chegou ao armazém (`RECEIVED_IN_CD`).
   - **Recuperação e Triagem (`RefundRecoveryDimension`):** Rastreia a destinação física das peças: reincorporação ao estoque vendável (`quantity_restocked`) vs descarte/avaria (`quantity_scrapped`).
2. **Eliminação do Bug de Estatísticas F13:**
   - O endpoint legado `/stats` somava cegamente todas as linhas sem filtrar status (`func.sum(Refund.amount)`). O adapter [`RefundConsultativeAdapter`](../backend/app/modules/refunds/consultative/adapter.py) contabiliza separadamente solicitações pendentes (`pending_settlement_amount`) e rejeitadas, garantindo que `confirmed_settled_amount` reflita apenas débitos reais confirmados.
3. **Prevenção de Dupla Dedução na DRE:**
   - O campo `already_deducted_in_payout` identifica reembolsos que já foram deduzidos diretamente pelo marketplace na coluna de repasse líquido (payout), impedindo que copilotos ou relatórios financeiros apliquem nova dedução sobre a mesma venda.
4. **Honestidade de Evidências (R03):**
   - Ao mapear da tabela legada `refunds`, campos ausentes (evidências brutas, tracking de devolução física) são marcados como `UNKNOWN` e `has_raw_status_evidence = False`. O resumo reporta integridade `PARTIAL_UNVERIFIED_EVIDENCE`, alertando sobre a falta de conciliação bancária.

---

## 3. Contratos Semânticos Implementados (`refunds/consultative/contracts.py`)

- `RefundRequestStatus`: `REQUESTED`, `MERCHANT_APPROVED`, `MERCHANT_REJECTED`, `DISPUTED`, `UNKNOWN`.
- `RefundFinancialSettlement`: `PENDING_SETTLEMENT`, `DEDUCTED_BY_MARKETPLACE`, `DIRECT_REVERSAL`, `UNKNOWN`.
- `PhysicalReturnStatus`: `NO_RETURN_REQUIRED`, `AWAITING_RETURN`, `RECEIVED_IN_CD`, `UNKNOWN`.
- `ProductTriageOutcome`: `RESTOCKED_VENDABLE`, `SCRAPPED_LOSS`, `PENDING_TRIAGE`, `NOT_APPLICABLE`.
- `RefundSignalContract`: Contrato semântico principal com chave determinística e idempotente (`signal_id`), garantindo que reimportações do mesmo evento não dupliquem registros.
- `RefundSummary`: Resumo agregado por SKU e Empresa, respeitando isolamento estrito de tenant (`company_id`).

---

## 4. Integração Consultiva com Luneta e ADS

O método `build_luneta_refund_context` do adapter fornece contexto auditável para copilotos comerciais (Luneta/Guilhermina/ADS):
- Expõe `confirmed_refund_amount_brl`, `pending_refund_exposure_brl` e `already_deducted_in_payout_brl`.
- **Restrição de Interpretação Explícita:** Copilotos e decisões de ADS são instruídos a não deduzir novamente valores que já foram retidos no repasse bancário e a não computar solicitações rejeitadas como prejuízo oficial antes da deliberação comercial.

---

## 5. Declaração Formal do Gate GR (Homologação Financeira)

Conforme determinado em `docs/PARETO_3_0_LEVA_01.md`:
- **Estado de GR:** **PENDENTE DE HOMOLOGAÇÃO FINANCEIRA**.
- Os contratos e adapters consultivos estão prontos e validados contra todas as invariantes e regras de conciliação.
- A homologação contábil definitiva e a ativação de fluxos automáticos dependem da decisão de negócio **Q03** (definição de fonte oficial de arquivos brutos e conciliação com extratos bancários).

---

## 6. Cobertura da Suíte de Testes

Os 12 testes implementados em [`backend/tests/test_refund_consultative_contract.py`](../backend/tests/test_refund_consultative_contract.py) cobrem:
1. `test_caso_1_multi_item_order_segregation`: Segregação de múltiplos itens com mesmo `order_id`.
2. `test_caso_2_partial_refund`: Reembolso parcial proporcional com precisão decimal.
3. `test_caso_3_rejected_refund_not_counted_as_financial_loss`: Rejeitado não entra em perdas financeiras (F13).
4. `test_caso_4_authorized_pending_settlement`: Autorizado pendente de liquidação entra em passivo, não em caixa liquidado.
5. `test_caso_5_already_deducted_in_payout_prevents_double_deduction`: Flag de repasse para evitar dupla dedução.
6. `test_caso_6_physical_return_awaiting_triage_not_restocked`: Mercadoria em triagem não é reincorporada antecipadamente ao vendável.
7. `test_caso_7_partial_physical_recovery_split`: Divisão de lote devolvido entre reincorporado e sucateado.
8. `test_caso_8_idempotent_signal_generation`: Idempotência de signal_id determinístico contra reprocessamentos.
9. `test_caso_9_tenant_isolation_identical_order_ids`: Isolamento estrito de duas empresas com mesmo `order_id`.
10. `test_caso_10_empty_valid_vs_unverified_evidence`: Diferenciação entre consulta vazia válida e evidência parcial.
11. `test_caso_11_mapping_from_legacy_refund_orm_model`: Mapeamento factual da tabela legada `Refund`.
12. `test_caso_12_copilot_ads_consultative_context`: Contexto consultivo com guardrails de interpretação para ADS.
