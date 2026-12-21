import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'

vi.mock('@clerk/nextjs', () => ({
    useAuth: () => ({ getToken: vi.fn(async () => 'test-token') }),
}))

vi.mock('@/context/UserContext', () => ({
    useUserContext: () => ({ currentUser: null, activeCompanySlug: '' }),
}))

import {
    INVALIDATION_DEBOUNCE_MS,
    createDebouncedDomainInvalidator,
    createSseEventParser,
    domainToQueryPrefixes,
    matchesActiveCompany,
    parseSseEventBlock,
    processRealtimeEvent,
    queryKeyMatchesDomainPrefixes,
    type RealtimeSyncEvent,
} from '../RealtimeSyncProvider'

const EXPECTED_DOMAIN_PREFIXES: Record<string, string[]> = {
    finance: ['finance', 'postings', 'cashflow', 'accounts', 'marketplaces', 'dre'],
    work: ['work', 'my-day', 'tasks', 'focus', 'notifications'],
    aurora: ['aurora', 'channels', 'inbox', 'calendar', 'events'],
    sales: ['sales', 'dashboard', 'goals', 'luneta'],
    purchases: ['purchase', 'purchases', 'imports', 'catalog', 'factories'],
    organization: ['organization', 'users', 'members', 'teams', 'settings', 'company', 'rbac'],
    operations: ['inventory', 'logistics', 'lisalog', 'correios', 'ficha'],
    marketing: ['marketing', 'ads', 'campaigns'],
    sop: ['sop', 'targets', 'sheets'],
}

describe('domainToQueryPrefixes', () => {
    it('mapeia cada domínio para seus prefixos de query key', () => {
        for (const [domain, prefixes] of Object.entries(EXPECTED_DOMAIN_PREFIXES)) {
            expect(domainToQueryPrefixes(domain)).toEqual(prefixes.map((prefix) => [prefix]))
        }
    })

    it('normaliza o domínio e retorna vazio para domínios desconhecidos', () => {
        expect(domainToQueryPrefixes('  Finance  ')).toEqual(
            EXPECTED_DOMAIN_PREFIXES.finance.map((prefix) => [prefix]),
        )
        expect(domainToQueryPrefixes('unknown')).toEqual([])
        expect(domainToQueryPrefixes('')).toEqual([])
    })
})

describe('parsing de eventos SSE', () => {
    it('ignora comentários/heartbeats e extrai o JSON de data:', () => {
        expect(parseSseEventBlock(':ping')).toBeNull()
        expect(parseSseEventBlock(':keep-alive\n:ping')).toBeNull()
        expect(parseSseEventBlock('data: [DONE]')).toBeNull()
        expect(parseSseEventBlock('data: {invalid json')).toBeNull()
        expect(parseSseEventBlock('data: {"company_slug":"novoon","domain":"finance"}')).toEqual({
            company_slug: 'novoon',
            domain: 'finance',
        })
        expect(parseSseEventBlock('event: sync\ndata: {"company_slug":"novoon","domain":"work"}')).toEqual({
            company_slug: 'novoon',
            domain: 'work',
        })
    })

    it('remonta frames SSE recebidos em chunks e descarta heartbeats', () => {
        const events: RealtimeSyncEvent[] = []
        const parser = createSseEventParser((event) => events.push(event))

        parser.push(':ping\n\n')
        parser.push('data: {"company_slug":"novoon","dom')
        parser.push('ain":"sales"}\n\n')
        parser.push('data: {"company_slug":"novoon",\ndata: "domain":"finance"}\n\n')
        parser.flush()

        expect(events).toEqual([
            { company_slug: 'novoon', domain: 'sales' },
            { company_slug: 'novoon', domain: 'finance' },
        ])
    })
})

describe('invalidação de queries e isolamento por company_slug', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('compara o primeiro segmento da queryKey contra os prefixos do domínio', () => {
        const prefixes = domainToQueryPrefixes('finance')

        expect(queryKeyMatchesDomainPrefixes(['finance', 'kpis'], prefixes)).toBe(true)
        expect(queryKeyMatchesDomainPrefixes(['postings', { page: 1 }], prefixes)).toBe(true)
        expect(queryKeyMatchesDomainPrefixes(['finance-extra'], prefixes)).toBe(false)
        expect(queryKeyMatchesDomainPrefixes(['sales', 'dashboard'], prefixes)).toBe(false)
        expect(queryKeyMatchesDomainPrefixes([42], prefixes)).toBe(false)
    })

    it('invalida somente queries de leitura do domínio recebido', async () => {
        const queryClient = new QueryClient()
        queryClient.setQueryData(['finance', 'kpis'], 1)
        queryClient.setQueryData(['postings', { page: 1 }], 1)
        queryClient.setQueryData(['finance-extra'], 1)
        queryClient.setQueryData(['sales', 'dashboard'], 1)

        const processed = processRealtimeEvent({
            event: { company_slug: 'novoon', domain: 'finance' },
            activeCompanySlug: 'novoon',
            queryClient,
        })
        expect(processed).toBe(true)
        await Promise.resolve()
        await Promise.resolve()

        expect(queryClient.getQueryState(['finance', 'kpis'])?.isInvalidated).toBe(true)
        expect(queryClient.getQueryState(['postings', { page: 1 }])?.isInvalidated).toBe(true)
        expect(queryClient.getQueryState(['finance-extra'])?.isInvalidated).toBe(false)
        expect(queryClient.getQueryState(['sales', 'dashboard'])?.isInvalidated).toBe(false)
        queryClient.clear()
    })

    it('isola eventos de outra empresa ou sem empresa ativa', async () => {
        const queryClient = new QueryClient()
        queryClient.setQueryData(['sales', 'dashboard'], 1)

        expect(
            matchesActiveCompany(
                { company_slug: 'outra-empresa', domain: 'sales' },
                'novoon',
            ),
        ).toBe(false)

        expect(
            processRealtimeEvent({
                event: { company_slug: 'outra-empresa', domain: 'sales' },
                activeCompanySlug: 'novoon',
                queryClient,
            }),
        ).toBe(false)

        expect(
            processRealtimeEvent({
                event: { company_slug: 'novoon', domain: 'sales' },
                activeCompanySlug: '',
                queryClient,
            }),
        ).toBe(false)

        await Promise.resolve()
        expect(queryClient.getQueryState(['sales', 'dashboard'])?.isInvalidated).toBe(false)

        expect(
            processRealtimeEvent({
                event: { company_slug: 'novoon', domain: 'sales' },
                activeCompanySlug: 'novoon',
                queryClient,
            }),
        ).toBe(true)
        await Promise.resolve()
        expect(queryClient.getQueryState(['sales', 'dashboard'])?.isInvalidated).toBe(true)
        queryClient.clear()
    })

    it('agenda invalidação com debounce de 250ms e agrupa domínios', async () => {
        vi.useFakeTimers()
        expect(INVALIDATION_DEBOUNCE_MS).toBe(250)

        const queryClient = new QueryClient()
        queryClient.setQueryData(['finance', 'kpis'], 1)
        queryClient.setQueryData(['work', 'tasks'], 1)
        queryClient.setQueryData(['marketing', 'ads'], 1)

        const invalidator = createDebouncedDomainInvalidator(queryClient)
        expect(invalidator.schedule('finance')).toBe(true)
        await vi.advanceTimersByTimeAsync(200)
        expect(invalidator.schedule('work')).toBe(true)
        await vi.advanceTimersByTimeAsync(249)

        expect(queryClient.getQueryState(['finance', 'kpis'])?.isInvalidated).toBe(false)
        expect(queryClient.getQueryState(['work', 'tasks'])?.isInvalidated).toBe(false)

        await vi.advanceTimersByTimeAsync(1)

        expect(queryClient.getQueryState(['finance', 'kpis'])?.isInvalidated).toBe(true)
        expect(queryClient.getQueryState(['work', 'tasks'])?.isInvalidated).toBe(true)
        expect(queryClient.getQueryState(['marketing', 'ads'])?.isInvalidated).toBe(false)

        expect(invalidator.schedule('unknown-domain')).toBe(false)
        invalidator.cancel()
        queryClient.clear()
    })
})
