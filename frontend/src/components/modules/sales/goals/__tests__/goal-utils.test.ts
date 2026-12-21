import { describe, expect, it } from "vitest"
import {
    distributeVolume,
    reconcileWeeklyVolumes,
    sumWeeklyVolumes,
    weeklyVolumesFromConfig,
} from "../goal-utils"

describe("distributeVolume", () => {
    it("divide em partes iguais e joga o resto na última semana", () => {
        expect(distributeVolume(10, 3)).toEqual([3, 3, 4])
        expect(distributeVolume(0, 4)).toEqual([0, 0, 0, 0])
        expect(distributeVolume(10, 0)).toEqual([])
    })
})

describe("reconcileWeeklyVolumes", () => {
    it("preserva a distribuição quando a soma já fecha com o mês", () => {
        expect(reconcileWeeklyVolumes(10, [3, 3, 4], 3)).toEqual([3, 3, 4])
    })

    it("cai na divisão uniforme quando o contrato antigo não traz volumes", () => {
        expect(reconcileWeeklyVolumes(10, undefined, 3)).toEqual([3, 3, 4])
        expect(reconcileWeeklyVolumes(10, [0, 0, 0], 3)).toEqual([3, 3, 4])
    })

    it("reconcilia com o total mensal preservando o formato da distribuição", () => {
        expect(reconcileWeeklyVolumes(100, [1, 1, 2], 3)).toEqual([25, 25, 50])

        const reconciled = reconcileWeeklyVolumes(7, [1, 1, 1], 3)
        expect(reconciled.reduce((sum, value) => sum + value, 0)).toBe(7)
        expect(reconciled.every((value) => value >= 2)).toBe(true)
    })

    it("zera tudo quando a meta mensal é zero e nunca produz valores negativos", () => {
        expect(reconcileWeeklyVolumes(0, [3, 2], 2)).toEqual([0, 0])
        expect(reconcileWeeklyVolumes(7, [-5, 2.6, 4.4], 3)).toEqual([0, 3, 4])
    })

    it("devolve lista vazia sem semanas", () => {
        expect(reconcileWeeklyVolumes(10, [3, 3], 0)).toEqual([])
    })
})

describe("sumWeeklyVolumes", () => {
    it("ignora valores inválidos e arredonda", () => {
        expect(sumWeeklyVolumes([1, 2, 3])).toBe(6)
        expect(sumWeeklyVolumes([1.4, 2.6, Number.NaN])).toBe(4)
        expect(sumWeeklyVolumes(undefined)).toBe(0)
    })
})

describe("weeklyVolumesFromConfig", () => {
    it("restaura volumes semanais persistidos", () => {
        expect(weeklyVolumesFromConfig(5, [{ volume: 3 }, { volume: 2 }], 2)).toEqual([3, 2])
    })

    it("reconcilia o total do mês com a distribuição salva", () => {
        expect(weeklyVolumesFromConfig(10, [{ volume: 3 }, { volume: 2 }], 2)).toEqual([6, 4])
    })

    it("trata configuração antiga sem volume como divisão uniforme", () => {
        const legacyConfig = [{ price: 10 }, { price: 12 }]
        expect(weeklyVolumesFromConfig(9, legacyConfig, 3)).toEqual([3, 3, 3])
    })
})
