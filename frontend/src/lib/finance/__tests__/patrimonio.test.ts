import { describe, expect, it } from "vitest";
import {
    buildOwnOperationInputs,
    buildPatrimonioStorageKeys,
    createEmptyAnimoshopPortfolio,
    createEmptyPatrimonioState,
    hasSubstantiveLocalPatrimonio,
    loadPatrimonioStorage,
} from "../patrimonio";

describe("persistência patrimonial segregada por empresa", () => {
    it("cria chaves apenas com empresa resolvida", () => {
        expect(buildPatrimonioStorageKeys(null)).toBeNull();
        expect(buildPatrimonioStorageKeys("  ")).toBeNull();

        const keys = buildPatrimonioStorageKeys("Novoon");
        expect(keys).not.toBeNull();
        expect(keys?.bankAccounts).toBe("pareto:patrimonio:novoon:bank_accounts");
        expect(keys?.scope).toBe("pareto:patrimonio:novoon:scope");
        expect(keys?.bankAccounts).not.toContain("financeiro_bank_accounts");

        const other = buildPatrimonioStorageKeys("animoshop");
        expect(other?.bankAccounts).not.toBe(keys?.bankAccounts);
    });

    it("não lê espelho local sem empresa", () => {
        expect(loadPatrimonioStorage(null)).toBeNull();
        expect(loadPatrimonioStorage("")).toBeNull();
    });

    it("começa vazio, sem contas ou carteira de exemplo", () => {
        const empty = createEmptyPatrimonioState();
        expect(empty.accounts).toHaveLength(0);
        expect(empty.metricOverrides).toEqual({});
        expect(empty.history).toEqual([]);
        expect(createEmptyAnimoshopPortfolio().vendasTotal).toBe(0);

        const loaded = loadPatrimonioStorage("novoon");
        expect(loaded?.accounts).toHaveLength(0);
        expect(loaded?.animoshopPortfolio.vendasTotal).toBe(0);
        expect(hasSubstantiveLocalPatrimonio(loaded!)).toBe(false);
    });
});

describe("indicadores da operação própria", () => {
    it("não aplica a especificação Novoon em outra empresa", () => {
        const inputs = buildOwnOperationInputs({
            metricOverrides: {},
            currentBankBalance: 0,
            totalContainersValue: 0,
            totalStockValue: 0,
            totalFutureReceivables: 1200,
        });

        expect(inputs.inmetros).toBe(0);
        expect(inputs.equipamentos).toBe(0);
        expect(inputs.aporteHistorico).toBe(0);
        expect(inputs.lucroHistorico).toBe(0);
        expect(inputs.receivablesPending).toBeNull();
        expect(inputs.receivablesAvailable).toBeNull();
        expect(inputs.receivablesTotal).toBe(1200);
    });

    it("mantém os valores aprovados quando a empresa é Novoon", () => {
        const inputs = buildOwnOperationInputs({
            metricOverrides: { inmetrosEmAndamento: null },
            currentBankBalance: 0,
            totalContainersValue: 0,
            totalStockValue: 0,
            totalFutureReceivables: 0,
            applySpecDefaults: true,
        });

        expect(inputs.inmetros).toBe(0);
        expect(inputs.equipamentos).toBeGreaterThan(0);
        expect(inputs.aporteHistorico).toBeGreaterThan(0);
        expect(inputs.receivablesPending).toBeGreaterThan(0);
    });
});
