import { describe, it, expect } from "vitest"
import { buildLocationPipelineData } from "../location"
import type { CityPerformance, StatePerformance } from "../types"

describe("buildLocationPipelineData - Integridade e Fallback de Estados", () => {
    const mockCities: CityPerformance[] = [
        { city_name: "São Paulo, SP", revenue: 50000, orders_count: 200, items_count: 260, uf: "SP" },
        { city_name: "Campinas, SP", revenue: 30000, orders_count: 120, items_count: 150, uf: "SP" },
        { city_name: "Curitiba, PR", revenue: 20000, orders_count: 80, items_count: 95, uf: "PR" },
        { city_name: "Belo Horizonte, MG", revenue: 15000, orders_count: 60, items_count: 72, uf: "MG" },
        { city_name: "Rio de Janeiro, RJ", revenue: 10000, orders_count: 40, items_count: 48, uf: "RJ" },
        { city_name: "Porto Alegre, RS", revenue: 8000, orders_count: 35, items_count: 41, uf: "RS" },
    ]

    const totalRealRevenue = 200000 // Receita total real do período (muito superior à soma de 10 cidades)

    describe("Quando state_performance está ausente ou vazio (Fallback)", () => {
        it("NÃO deriva ranking parcial de estados a partir de cidades quando state_performance é undefined", () => {
            const result = buildLocationPipelineData(mockCities, undefined, totalRealRevenue)

            expect(result.hasStateData).toBe(false)
            expect(result.stateSegments).toEqual([])
            expect(result.stateUnavailableMessage).toBeDefined()
            expect(result.stateUnavailableMessage).toContain("Ranking estadual indisponível")
        })

        it("NÃO deriva ranking parcial de estados quando state_performance é array vazio", () => {
            const result = buildLocationPipelineData(mockCities, [], totalRealRevenue)

            expect(result.hasStateData).toBe(false)
            expect(result.stateSegments).toEqual([])
        })

        it("mesmo sem ranking de estados, preserva as top cidades com share sobre o faturamento real", () => {
            const result = buildLocationPipelineData(mockCities, undefined, totalRealRevenue)

            expect(result.cityItems).toHaveLength(5)
            expect(result.cityItems[0].rawName).toBe("São Paulo, SP")
            expect(result.cityItems[0].orders).toBe(200)
            expect(result.cityItems[0].items).toBe(260)
            // 50.000 / 200.000 = 25% (e não 50.000 / 133.000)
            expect(result.cityItems[0].share).toBe(25)
            // 30.000 / 200.000 = 15%
            expect(result.cityItems[1].share).toBe(15)
        })
    })

    describe("Quando state_performance é fornecido pelo backend (Base Completa)", () => {
        const mockStates: StatePerformance[] = [
            { uf: "SP", total_revenue: 100000, orders_count: 450, items_count: 590, share_percent: 50 },
            { uf: "RJ", total_revenue: 40000, orders_count: 180, items_count: 230, share_percent: 20 },
            { uf: "MG", total_revenue: 30000, orders_count: 130, items_count: 165, share_percent: 15 },
            { uf: "PR", total_revenue: 20000, orders_count: 90, items_count: 110, share_percent: 10 },
            { uf: "RS", total_revenue: 10000, orders_count: 40, items_count: 48, share_percent: 5 },
        ]

        it("retorna hasStateData true e preserva o ranking e share oficiais dos estados", () => {
            const result = buildLocationPipelineData(mockCities, mockStates, totalRealRevenue)

            expect(result.hasStateData).toBe(true)
            expect(result.stateSegments).toHaveLength(5)
            expect(result.stateSegments[0].uf).toBe("SP")
            expect(result.stateSegments[0].name).toBe("São Paulo")
            expect(result.stateSegments[0].revenue).toBe(100000)
            expect(result.stateSegments[0].orders).toBe(450)
            expect(result.stateSegments[0].items).toBe(590)
            expect(result.stateSegments[0].share).toBe(50)
            expect(result.stateSegments[1].uf).toBe("RJ")
            expect(result.stateSegments[1].name).toBe("Rio de Janeiro")
        })

        it("trata items_count ausente como zero sem afetar o ranking", () => {
            const statesWithoutItems: StatePerformance[] = [
                { uf: "SP", total_revenue: 100000, orders_count: 450, share_percent: 50 },
            ]

            const result = buildLocationPipelineData(mockCities, statesWithoutItems, totalRealRevenue)
            expect(result.stateSegments[0].items).toBe(0)
        })

        it("calcula o share sobre totalRealRevenue caso share_percent venha ausente no item", () => {
            const statesWithoutShare: StatePerformance[] = [
                { uf: "SP", total_revenue: 100000, orders_count: 450, share_percent: undefined as any },
            ]

            const result = buildLocationPipelineData(mockCities, statesWithoutShare, totalRealRevenue)
            expect(result.stateSegments[0].share).toBe(50)
        })
    })

    describe("Cidades e tratamento de Estados Desconhecidos", () => {
        it("identifica corretamente UFs em formatos diversos e marca 'N/D' para estados desconhecidos", () => {
            const mixedCities: CityPerformance[] = [
                { city_name: "Campinas", revenue: 5000, orders_count: 20, uf: "SP" },
                { city_name: "Niterói, RJ", revenue: 4000, orders_count: 15, uf: undefined },
                { city_name: "Cidade Desconhecida", revenue: 3000, orders_count: 10, uf: undefined },
                { city_name: "Outra Cidade,   ", revenue: 2000, orders_count: 8, uf: "" },
            ]

            const result = buildLocationPipelineData(mixedCities, undefined, 100000)

            expect(result.cityItems[0].uf).toBe("SP")
            expect(result.cityItems[0].name).toBe("Campinas, SP")

            expect(result.cityItems[1].uf).toBe("RJ")
            expect(result.cityItems[1].name).toBe("Niterói, RJ")

            expect(result.cityItems[2].uf).toBe("N/D")
            expect(result.cityItems[2].name).toBe("Cidade Desconhecida")

            expect(result.cityItems[3].uf).toBe("N/D")
        })

        it("lida com totalRealRevenue zero sem gerar NaN ou Infinity", () => {
            const result = buildLocationPipelineData(mockCities, undefined, 0)

            expect(result.cityItems[0].share).toBe(0)
            expect(Number.isNaN(result.cityItems[0].share)).toBe(false)
        })

        it("lida com cityPerformance nulo ou vazio", () => {
            const result = buildLocationPipelineData(null, null, 0)

            expect(result.cityItems).toEqual([])
            expect(result.stateSegments).toEqual([])
            expect(result.hasStateData).toBe(false)
        })
    })
})
