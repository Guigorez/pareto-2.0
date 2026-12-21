import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    SIDEBAR_EVENT,
    SIDEBAR_STORAGE_KEY,
    getSidebarServerSnapshot,
    getSidebarSnapshot,
    subscribeSidebar,
    toggleSidebarState,
} from '../SidebarProvider'

function createMemoryStorage(): Storage {
    const store = new Map<string, string>()
    return {
        get length() {
            return store.size
        },
        clear() {
            store.clear()
        },
        getItem(key: string) {
            return store.get(key) ?? null
        },
        key(index: number) {
            return Array.from(store.keys())[index] ?? null
        },
        removeItem(key: string) {
            store.delete(key)
        },
        setItem(key: string, value: string) {
            store.set(key, String(value))
        },
    }
}

class MockWindow extends EventTarget {
    localStorage = createMemoryStorage()
    sessionStorage = createMemoryStorage()
}

describe('SidebarProvider storage isolation', () => {
    let mockWindow: MockWindow
    const originalWindow = (globalThis as { window?: unknown }).window

    beforeEach(() => {
        mockWindow = new MockWindow()
        ;(globalThis as { window?: unknown }).window = mockWindow
    })

    afterEach(() => {
        if (originalWindow === undefined) {
            delete (globalThis as { window?: unknown }).window
        } else {
            ;(globalThis as { window?: unknown }).window = originalWindow
        }
    })

    it('falls back to localStorage when sessionStorage is empty', () => {
        expect(getSidebarSnapshot()).toBe(false)

        mockWindow.localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
        expect(getSidebarSnapshot()).toBe(true)

        mockWindow.localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')
        expect(getSidebarSnapshot()).toBe(false)
    })

    it('updates both sessionStorage and localStorage and notifies current window on toggle', () => {
        const onChange = vi.fn()
        const unsubscribe = subscribeSidebar(onChange)

        expect(getSidebarSnapshot()).toBe(false)

        const firstNext = toggleSidebarState()
        expect(firstNext).toBe(true)
        expect(mockWindow.sessionStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true')
        expect(mockWindow.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true')
        expect(getSidebarSnapshot()).toBe(true)
        expect(onChange).toHaveBeenCalledTimes(1)

        const secondNext = toggleSidebarState()
        expect(secondNext).toBe(false)
        expect(mockWindow.sessionStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false')
        expect(mockWindow.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false')
        expect(getSidebarSnapshot()).toBe(false)
        expect(onChange).toHaveBeenCalledTimes(2)

        unsubscribe()
        mockWindow.dispatchEvent(new Event(SIDEBAR_EVENT))
        expect(onChange).toHaveBeenCalledTimes(2)
    })

    it('ignores cross-tab storage events so another pane/tab does not mutate this tab state', () => {
        mockWindow.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')
        const onChange = vi.fn()
        const unsubscribe = subscribeSidebar(onChange)

        mockWindow.localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
        mockWindow.dispatchEvent(new Event('storage'))

        expect(onChange).not.toHaveBeenCalled()
        expect(getSidebarSnapshot()).toBe(false)

        unsubscribe()
    })

    it('uses independent sessionStorage over localStorage when both are set', () => {
        mockWindow.localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
        mockWindow.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')
        expect(getSidebarSnapshot()).toBe(false)

        mockWindow.localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false')
        mockWindow.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
        expect(getSidebarSnapshot()).toBe(true)
    })

    it('remains SSR-safe when window is undefined', () => {
        delete (globalThis as { window?: unknown }).window

        expect(getSidebarServerSnapshot()).toBe(false)
        expect(getSidebarSnapshot()).toBe(false)
        expect(toggleSidebarState()).toBe(false)

        const unsubscribe = subscribeSidebar(() => {})
        expect(() => unsubscribe()).not.toThrow()
    })
})
