import { test } from "node:test";
import assert from "node:assert/strict";
import {
    computeOwnView,
    computeAnimoshopView,
    computeConsolidatedView,
    SPEC_ANIMOSHOP_PORTFOLIO,
    SPEC_OWN_DEFAULTS,
} from "../src/lib/finance/patrimonio.ts";

const own = computeOwnView({
    bankBalance: 13472.29,
    containers: 707724.01,
    stock: 519560.27,
    receivablesPending: SPEC_OWN_DEFAULTS.marketplaceReceivablesPending,
    receivablesAvailable: SPEC_OWN_DEFAULTS.marketplaceReceivablesAvailable,
    receivablesTotal: 0,
    inmetros: SPEC_OWN_DEFAULTS.inmetrosEmAndamento,
    equipamentos: SPEC_OWN_DEFAULTS.equipamentosEscritorio,
    devedoresSocio: 0,
    debtSocioAngelo: 0,
    debtFinimp: 0,
    aporteHistorico: SPEC_OWN_DEFAULTS.totalAporteHistorico,
    lucroHistorico: SPEC_OWN_DEFAULTS.lucroHistorico,
});
const animo = computeAnimoshopView(SPEC_ANIMOSHOP_PORTFOLIO);
const cons = computeConsolidatedView(own, animo);

test("operação própria fecha com a especificação", () => {
    assert.equal(own.totalAssets, 1398760.92);
    assert.equal(own.expectedEquity, 1398421.0);
    assert.equal(own.reconciliationDiff, 339.92);
    assert.equal(own.assets.find((a) => a.key === "receivables").value, 135152.47);
});

test("operação AnimoShop concilia em zero", () => {
    assert.equal(animo.totalAssets, 173109.11);
    assert.equal(animo.assets.find((a) => a.key === "intercompany").value, 172451.59);
    assert.equal(animo.expectedEquity, 173109.11);
    assert.equal(animo.reconciliationDiff, 0);
});

test("consolidado soma as operações sem duplicar a devolução", () => {
    assert.equal(cons.totalAssets, 1571870.03);
    assert.equal(cons.expectedEquity, 1571530.11);
    assert.equal(cons.reconciliationDiff, 339.92);
});

test("sem abertura, recebíveis usam o total informado", () => {
    const v = computeOwnView({ ...own, bankBalance: 0, containers: 0, stock: 0, inmetros: 0, equipamentos: 0,
        devedoresSocio: 0, debtSocioAngelo: 0, debtFinimp: 0, aporteHistorico: 0, lucroHistorico: 0,
        receivablesPending: null, receivablesAvailable: null, receivablesTotal: 1000 });
    assert.equal(v.totalAssets, 1000);
});
