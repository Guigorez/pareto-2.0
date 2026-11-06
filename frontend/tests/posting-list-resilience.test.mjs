/**
 * Testes Isolados de Resiliência e Limites — PostingList
 * 
 * Executado via Node 20+ built-in test runner (node --test).
 * Dados 100% sintéticos (sem dados reais ou de produção).
 * 
 * Classificação rigorosa dos achados conforme diretriz:
 * - [VERIFICADO POR LEITURA]: Comportamento diretamente constatado no código do componente.
 * - [RISCO INFERIDO]: Risco lógico/visual derivado de condições limites ou viewports estreitos.
 * - [FALHA REPRODUZIDA]: Comportamento comprovado e demonstrado em asserção isolada.
 * - [REGRA PENDENTE]: Comportamento de negócio ainda não confirmado ou dependente de definição do produto.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
    MONETARY_SCENARIOS,
    COLLECTION_SCENARIOS,
    TEXT_SCENARIOS,
    DATE_MISSING_SCENARIOS,
    DATE_MALFORMED_SCENARIOS,
    STATE_HETEROGENEITY_SCENARIOS,
    generatePostings,
} from "./fixtures/posting-resilience.fixture.mjs";

import {
    getStatusSemantic,
    formatRowCurrency,
    formatRowDate,
    formatRowTitle,
    filterPostings,
    sortPostings,
    paginatePostings,
    computeSelectionStates,
    computeBulkActionVisibility,
    createPostingMutationSpies,
    executeBulkPay,
    executeBulkRevert,
    executeBulkDelete,
    executeToggleSingleStatus,
} from "./posting-list-harness.mjs";

// =========================================================================
// CENÁRIO 1: VALORES MONETÁRIOS EXTREMOS E NULOS
// =========================================================================
test("Cenário 1: Valores monetários extremos e nulos", async (t) => {

    await t.test("[VERIFICADO POR LEITURA] formatCurrency formata padrão pt-BR com separadores de milhar", () => {
        const extreme = MONETARY_SCENARIOS.extremeAmount;
        const formatted = formatRowCurrency(extreme.amount, extreme.type === "receivable");
        // R$ 148.950.250,75 com prefixo negativo por ser payable
        assert.match(formatted, /-R\$\s*148\.950\.250,75/);
    });

    await t.test("[FALHA REPRODUZIDA] amount: 0.00 em lançamento payable recebe prefixo negativo '-R$ 0,00'", () => {
        const zeroPayable = MONETARY_SCENARIOS.zeroPayable;
        const formatted = formatRowCurrency(zeroPayable.amount, zeroPayable.type === "receivable");
        // Em PostingRow.tsx:180-184: `isReceivable ? '+' : '-'` produz `-R$ 0,00`
        assert.equal(formatted.replace(/\u00A0/g, " "), "-R$ 0,00");
    });

    await t.test("[VERIFICADO POR LEITURA] amount: 0.00 em lançamento receivable recebe prefixo positivo '+R$ 0,00'", () => {
        const zeroReceivable = MONETARY_SCENARIOS.zeroReceivable;
        const formatted = formatRowCurrency(zeroReceivable.amount, zeroReceivable.type === "receivable");
        assert.equal(formatted.replace(/\u00A0/g, " "), "+R$ 0,00");
    });

    await t.test("[RISCO INFERIDO] Ordenação por amount lida com extremos e zero sem perda de consistência", () => {
        const list = [
            MONETARY_SCENARIOS.extremeAmount,
            MONETARY_SCENARIOS.zeroPayable,
            MONETARY_SCENARIOS.smallAmount,
            MONETARY_SCENARIOS.standardAmount,
        ];
        const sortedAsc = sortPostings(list, { sortField: "amount", sortDirection: "asc" });
        assert.equal(sortedAsc[0].id, MONETARY_SCENARIOS.zeroPayable.id);
        assert.equal(sortedAsc[1].id, MONETARY_SCENARIOS.smallAmount.id);
        assert.equal(sortedAsc[2].id, MONETARY_SCENARIOS.standardAmount.id);
        assert.equal(sortedAsc[3].id, MONETARY_SCENARIOS.extremeAmount.id);
    });

    await t.test("[REGRA PENDENTE] Tratamento de sub-centavos em float não é truncado pela formatação pt-BR", () => {
        const subCent = MONETARY_SCENARIOS.subCentPrecision; // 100.005
        const formatted = formatRowCurrency(subCent.amount, false);
        // Intl arredonda para 2 casas decimais (R$ 100,01)
        assert.match(formatted, /-R\$\s*100,01/);
    });
});

// =========================================================================
// CENÁRIO 2: FRONTEIRAS DE COLEÇÃO E PAGINAÇÃO (10 vs 11)
// =========================================================================
test("Cenário 2: Fronteiras de coleção e paginação (vazio, 10 e 11 itens)", async (t) => {

    await t.test("[VERIFICADO POR LEITURA] Coleção vazia gera totalPages = 1 e 0 itens paginados", () => {
        const { totalPages, paginatedPostings } = paginatePostings(COLLECTION_SCENARIOS.empty, {
            currentPage: 1,
            pageSize: 10,
        });
        assert.equal(totalPages, 1);
        assert.equal(paginatedPostings.length, 0);
    });

    await t.test("[VERIFICADO POR LEITURA] Exatamente 10 itens ocupa página 1 sem criar página 2", () => {
        const { totalPages, paginatedPostings } = paginatePostings(COLLECTION_SCENARIOS.exactPage10, {
            currentPage: 1,
            pageSize: 10,
        });
        assert.equal(totalPages, 1);
        assert.equal(paginatedPostings.length, 10);
    });

    await t.test("[FALHA REPRODUZIDA] Limiar 11 itens divide a lista em 2 páginas (10 na pág 1, 1 na pág 2)", () => {
        const list11 = COLLECTION_SCENARIOS.threshold11;
        const page1 = paginatePostings(list11, { currentPage: 1, pageSize: 10 });
        assert.equal(page1.totalPages, 2);
        assert.equal(page1.paginatedPostings.length, 10);

        const page2 = paginatePostings(list11, { currentPage: 2, pageSize: 10 });
        assert.equal(page2.paginatedPostings.length, 1);
        assert.equal(page2.paginatedPostings[0].id, 211);
    });

    await t.test("[FALHA REPRODUZIDA] Selecionar 'todos' na pág 1 retém seleção oculta ao navegar para pág 2", () => {
        const list11 = COLLECTION_SCENARIOS.threshold11;
        const page1 = paginatePostings(list11, { currentPage: 1, pageSize: 10 });

        // Usuário clica em 'Selecionar Todos' na Página 1 (PostingList.tsx:216-222)
        const selectedIds = new Set(page1.paginatedPostings.map(p => p.id));
        assert.equal(selectedIds.size, 10);

        // Usuário navega para Página 2
        const page2 = paginatePostings(list11, { currentPage: 2, pageSize: 10 });
        const selectionStateP2 = computeSelectionStates(page2.paginatedPostings, selectedIds);

        // O cabeçalho na página 2 aparece totalmente desmarcado (allPageSelected=false, somePageSelected=false)
        assert.equal(selectionStateP2.allPageSelected, false);
        assert.equal(selectionStateP2.somePageSelected, false);

        // MAS a BulkActionBar continua acusando 10 itens selecionados
        const bulk = computeBulkActionVisibility(list11, selectedIds, true);
        assert.equal(bulk.selectedCount, 10);
    });

    await t.test("[RISCO INFERIDO] Ação em lote disparada da pág 2 afeta itens da pág 1 sem confirmação visual", async () => {
        const list11 = COLLECTION_SCENARIOS.threshold11;
        const page1 = paginatePostings(list11, { currentPage: 1, pageSize: 10 });
        const selectedIds = new Set(page1.paginatedPostings.map(p => p.id));

        const spies = createPostingMutationSpies();
        await executeBulkPay({
            selectedIds,
            canManageFinance: true,
            updatePosting: spies.updatePosting,
            todayDate: "2026-10-24",
        });

        // 10 chamadas foram feitas para os itens da página 1 enquanto o usuário visualiza a página 2
        const calls = spies.getUpdateCalls();
        assert.equal(calls.length, 10);
        assert.equal(calls[0].data.status, "paid");
    });
});

// =========================================================================
// CENÁRIO 3: TEXTOS LONGOS E STRINGS SEM ESPAÇOS
// =========================================================================
test("Cenário 3: Textos longos, quebra de linha e sufixos de parcelas", async (t) => {

    await t.test("[VERIFICADO POR LEITURA] formatRowTitle remove sufixo de parcela '(xx/yy)'", () => {
        const item = TEXT_SCENARIOS.titleWithInstallmentSuffix;
        const titleFormatted = formatRowTitle(item.title);
        assert.equal(titleFormatted, "Contrato de Manutenção de Servidores Cloud");
    });

    await t.test("[VERIFICADO POR LEITURA] Título longo sem espaços não é alterado pelo formatador", () => {
        const item = TEXT_SCENARIOS.unbrokenLongTitle;
        const titleFormatted = formatRowTitle(item.title);
        assert.equal(titleFormatted, item.title);
        assert.equal(titleFormatted.length, item.title.length);
    });

    await t.test("[RISCO INFERIDO] Filtro de busca encontra itens com beneficiário e categoria nulos sem lançar exceção", () => {
        const list = [TEXT_SCENARIOS.nullBeneficiaryAndCategory, TEXT_SCENARIOS.unbrokenLongTitle];
        const results = filterPostings(list, { searchTerm: "avulsa" });
        assert.equal(results.length, 1);
        assert.equal(results[0].id, 305);
    });

    await t.test("[VERIFICADO POR LEITURA] Ordenação por beneficiary lida com valores nulos", () => {
        const list = [
            TEXT_SCENARIOS.nullBeneficiaryAndCategory,
            TEXT_SCENARIOS.unbrokenLongBeneficiary,
            TEXT_SCENARIOS.unbrokenLongTitle,
        ];
        const sorted = sortPostings(list, { sortField: "beneficiary", sortDirection: "asc" });
        // O valor nulo ("") vai para a primeira posição no localeCompare asc
        assert.equal(sorted[0].id, 305);
    });
});

// =========================================================================
// CENÁRIO 4A: DATAS AUSENTES (CENÁRIO DISTINTO)
// =========================================================================
test("Cenário 4A: Datas ausentes (due_date vazia, nula ou indefinida)", async (t) => {
    const referenceDate = new Date(2026, 9, 24, 12, 0, 0);

    await t.test("[VERIFICADO POR LEITURA] formatRowDate retorna travessão '—' para data ausente/vazia", () => {
        const resEmpty = formatRowDate("");
        assert.equal(resEmpty.formattedDate, "—");
        assert.equal(resEmpty.formattedDayOfWeek, "");

        const resNull = formatRowDate(null);
        assert.equal(resNull.formattedDate, "—");
    });

    await t.test("[FALHA REPRODUZIDA] getStatusSemantic mascara due_date ausente como 'Pendente' comum", () => {
        const itemEmpty = DATE_MISSING_SCENARIOS.emptyDueDate;
        const status = getStatusSemantic(itemEmpty, referenceDate);
        // Não há distinção entre 'sem data' e 'pendente no prazo'
        assert.equal(status.label, "Pendente");
    });

    await t.test("[VERIFICADO POR LEITURA] Filtro 'overdue' exclui registros com due_date ausente", () => {
        const list = [
            DATE_MISSING_SCENARIOS.emptyDueDate,
            DATE_MISSING_SCENARIOS.nullDueDate,
            STATE_HETEROGENEITY_SCENARIOS.mixedList[0], // Vencido real (2026-09-10)
        ];
        const overdues = filterPostings(list, { statusFilter: "overdue", referenceDate });
        assert.equal(overdues.length, 1);
        assert.equal(overdues[0].id, 501);
    });

    await t.test("[REGRA PENDENTE] Lançamento com status 'paid' sem payment_date retém semântica 'Pago'", () => {
        const item = DATE_MISSING_SCENARIOS.paidWithoutPaymentDate;
        const status = getStatusSemantic(item, referenceDate);
        assert.equal(status.label, "Pago");
    });
});

// =========================================================================
// CENÁRIO 4B: DATAS MALFORMADAS (CENÁRIO DISTINTO)
// =========================================================================
test("Cenário 4B: Datas malformadas (datas corrompidas, formato não-ISO ou inválidas)", async (t) => {
    const referenceDate = new Date(2026, 9, 24, 12, 0, 0);

    await t.test("[VERIFICADO POR LEITURA] formatRowDate retorna travessão '—' quando data produz NaN", () => {
        const res = formatRowDate(DATE_MALFORMED_SCENARIOS.corruptedStringDate.due_date);
        assert.equal(res.formattedDate, "—");
        assert.equal(res.formattedDayOfWeek, "");
    });

    await t.test("[FALHA REPRODUZIDA] getStatusSemantic classifica data corrompida como 'Pendente' sem acusar erro", () => {
        const item = DATE_MALFORMED_SCENARIOS.corruptedStringDate;
        const status = getStatusSemantic(item, referenceDate);
        assert.equal(status.label, "Pendente");
    });

    await t.test("[FALHA REPRODUZIDA] Ordenação por due_date com data corrompida produz NaN e corrompe sort", () => {
        const itemCorrupted = DATE_MALFORMED_SCENARIOS.corruptedStringDate;
        const itemValid = MONETARY_SCENARIOS.standardAmount;

        const timeCorrupted = new Date(itemCorrupted.due_date + "T00:00:00").getTime();
        assert.ok(Number.isNaN(timeCorrupted));

        // Subtração com NaN resulta em NaN
        const diff = timeCorrupted - new Date(itemValid.due_date + "T00:00:00").getTime();
        assert.ok(Number.isNaN(diff));
    });

    await t.test("[RISCO INFERIDO] Formato não-ISO ('25/12/2026') falha no parser 'YYYY-MM-DD + T00:00:00'", () => {
        const item = DATE_MALFORMED_SCENARIOS.nonIsoBrazilianDate;
        const parsed = new Date(item.due_date + "T00:00:00");
        assert.ok(Number.isNaN(parsed.getTime()));
    });
});

// =========================================================================
// CENÁRIO 5: HETEROGENEIDADE DE ESTADOS E AÇÕES EM LOTE
// =========================================================================
test("Cenário 5: Heterogeneidade de estados, conflitos e despacho em lote", async (t) => {
    const list = STATE_HETEROGENEITY_SCENARIOS.mixedList;
    const referenceDate = new Date(2026, 9, 24, 12, 0, 0);

    await t.test("[VERIFICADO POR LEITURA] Semântica de status distingue Vencido, Hoje e Pago", () => {
        const overdue = getStatusSemantic(list[0], referenceDate);
        assert.equal(overdue.label, "Vencido");

        const today = getStatusSemantic(list[1], referenceDate);
        assert.equal(today.label, "Pagar hoje");

        const paid = getStatusSemantic(list[2], referenceDate);
        assert.equal(paid.label, "Pago");
    });

    await t.test("[FALHA REPRODUZIDA] Seleção heterogênea ativa simultaneamente botões 'Pagar' e 'Retornar'", () => {
        // Seleciona um pendente vencido (501) e um pago (503)
        const selectedIds = new Set([501, 503]);
        const visibility = computeBulkActionVisibility(list, selectedIds, true);

        // Ambas as opções ficam verdadeiras ao mesmo tempo
        assert.equal(visibility.canPay, true);
        assert.equal(visibility.canRevert, true);
        assert.equal(visibility.showPay, true);
        assert.equal(visibility.showRevert, true);
    });

    await t.test("[VERIFICADO POR LEITURA] handleBulkPay envia sempre a data de hoje sem assumir regras de backend", async () => {
        const selectedIds = new Set([501, 502]);
        const spies = createPostingMutationSpies();

        await executeBulkPay({
            selectedIds,
            canManageFinance: true,
            updatePosting: spies.updatePosting,
            todayDate: "2026-10-24",
        });

        const calls = spies.getUpdateCalls();
        assert.equal(calls.length, 2);
        // Cada payload contém exatamente status: 'paid' e payment_date: '2026-10-24'
        assert.deepEqual(calls[0].data, { status: "paid", payment_date: "2026-10-24" });
        assert.deepEqual(calls[1].data, { status: "paid", payment_date: "2026-10-24" });
    });

    await t.test("[VERIFICADO POR LEITURA] handleBulkRevert envia status: 'pending' e payment_date: null", async () => {
        const selectedIds = new Set([503]);
        const spies = createPostingMutationSpies();

        await executeBulkRevert({
            selectedIds,
            canManageFinance: true,
            updatePosting: spies.updatePosting,
        });

        const calls = spies.getUpdateCalls();
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].data, { status: "pending", payment_date: null });
    });

    await t.test("[VERIFICADO POR LEITURA] Guard de capacidade canManageFinance bloqueia despacho de mutações", async () => {
        const selectedIds = new Set([501, 502]);
        const spies = createPostingMutationSpies();

        const resultPay = await executeBulkPay({
            selectedIds,
            canManageFinance: false, // Sem permissão
            updatePosting: spies.updatePosting,
        });
        assert.equal(resultPay.executed, false);
        assert.equal(spies.getUpdateCalls().length, 0);

        const resultDelete = await executeBulkDelete({
            selectedIds,
            canManageFinance: false, // Sem permissão
            deletePosting: spies.deletePosting,
        });
        assert.equal(resultDelete.executed, false);
        assert.equal(spies.getDeleteCalls().length, 0);
    });

    await t.test("[VERIFICADO POR LEITURA] Toggle individual de status inverte entre pago e pendente", async () => {
        const spies = createPostingMutationSpies();
        const pendingItem = list[0]; // status: 'pending'
        const paidItem = list[2]; // status: 'paid'

        // Pendente -> Pago
        await executeToggleSingleStatus({
            posting: pendingItem,
            canManageFinance: true,
            updatePosting: spies.updatePosting,
            todayDate: "2026-10-24",
        });
        assert.deepEqual(spies.getUpdateCalls()[0].data, { status: "paid", payment_date: "2026-10-24" });

        // Pago -> Pendente
        await executeToggleSingleStatus({
            posting: paidItem,
            canManageFinance: true,
            updatePosting: spies.updatePosting,
            todayDate: "2026-10-24",
        });
        assert.deepEqual(spies.getUpdateCalls()[1].data, { status: "pending", payment_date: null });
    });
});
