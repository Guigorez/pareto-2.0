import { describe, expect, it } from "vitest";
import {
    companyScopedKey,
    isNovoonCompany,
    normalizeCompanySlug,
} from "../company";
import {
    resolveClosingDisplayStatus,
    resolveDreMonthSource,
} from "../dre-sources";
import type { DREYearSummaryItem } from "@/types/dre";

function summary(overrides: Partial<DREYearSummaryItem>): DREYearSummaryItem {
    return {
        year: 2026,
        month: 9,
        month_name: "Setembro",
        status: "draft",
        closing: null,
        ...overrides,
    };
}

describe("empresa e escopo financeiro", () => {
    it("não trata empresa ausente como Novoon", () => {
        expect(isNovoonCompany(undefined)).toBe(false);
        expect(isNovoonCompany(null)).toBe(false);
        expect(isNovoonCompany("")).toBe(false);
        expect(isNovoonCompany("   ")).toBe(false);
        expect(isNovoonCompany("novoon-outra")).toBe(false);
        expect(isNovoonCompany("NOVOON")).toBe(true);
    });

    it("normaliza o slug sem inventar empresa padrão", () => {
        expect(normalizeCompanySlug("  Novoon ")).toBe("novoon");
        expect(normalizeCompanySlug("")).toBeNull();
        expect(normalizeCompanySlug(undefined)).toBeNull();
    });

    it("isola a chave de cache por empresa, inclusive sem empresa", () => {
        expect(companyScopedKey(["dre", "periods", 2026], "novoon")).toEqual([
            "dre",
            "periods",
            2026,
            "novoon",
        ]);
        expect(companyScopedKey(["dre"], null)).toEqual(["dre", "__no_company__"]);
    });
});

describe("fonte por período da DRE", () => {
    it("só usa planilha oficial quando a empresa é Novoon e o híbrido foi escolhido", () => {
        expect(
            resolveDreMonthSource({
                companySlug: "novoon",
                sourceMode: "hybrid",
                hasOfficialRecord: true,
                hasErpMovement: false,
            }),
        ).toBe("official_sheet");

        expect(
            resolveDreMonthSource({
                companySlug: "novoon",
                sourceMode: "erp",
                hasOfficialRecord: true,
                hasErpMovement: false,
            }),
        ).toBe("empty");

        expect(
            resolveDreMonthSource({
                companySlug: "outra-empresa",
                sourceMode: "hybrid",
                hasOfficialRecord: true,
                hasErpMovement: false,
            }),
        ).toBe("empty");
    });

    it("prioriza o ERP fora da base oficial e sinaliza falha de ERP", () => {
        expect(
            resolveDreMonthSource({
                companySlug: "novoon",
                sourceMode: "hybrid",
                hasOfficialRecord: false,
                hasErpMovement: true,
            }),
        ).toBe("erp");

        expect(
            resolveDreMonthSource({
                companySlug: "novoon",
                sourceMode: "erp",
                hasOfficialRecord: false,
                hasErpMovement: false,
                erpUnavailable: true,
            }),
        ).toBe("unavailable");

        expect(
            resolveDreMonthSource({
                companySlug: "novoon",
                sourceMode: "erp",
                hasOfficialRecord: false,
                hasErpMovement: false,
                erpUnavailable: false,
            }),
        ).toBe("empty");
    });
});

describe("aprovação da DRE só com registro", () => {
    it("mostra sem registro quando o mês não tem closing", () => {
        expect(
            resolveClosingDisplayStatus({
                summary: summary({ status: "approved", closing: null }),
                monthSelected: true,
            }),
        ).toBe("not_recorded");
    });

    it("mostra o status real quando existe closing", () => {
        expect(
            resolveClosingDisplayStatus({
                summary: summary({
                    status: "approved",
                    closing: {
                        company_id: 1,
                        year: 2026,
                        month: 9,
                        status: "approved",
                    },
                }),
                monthSelected: true,
            }),
        ).toBe("approved");
    });

    it("não atribui status a ano completo nem a consulta falha", () => {
        expect(
            resolveClosingDisplayStatus({
                summary: summary({
                    status: "approved",
                    closing: {
                        company_id: 1,
                        year: 2026,
                        month: 9,
                        status: "approved",
                    },
                }),
                monthSelected: false,
            }),
        ).toBe("no_period");

        expect(
            resolveClosingDisplayStatus({
                summary: undefined,
                monthSelected: true,
                periodsUnavailable: true,
            }),
        ).toBe("unavailable");

        expect(
            resolveClosingDisplayStatus({
                summary: undefined,
                monthSelected: true,
                periodsLoading: true,
            }),
        ).toBe("loading");
    });
});
