import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS_TAB,
  SETTINGS_CATEGORIES,
  findSettingsTab,
  normaliseSettingsTabId,
  requiresCompanySettingsPermission,
  visibleSettingsCategories,
  visibleSettingsTabBarItems,
} from '../settings-tabs'

describe('settings tabs', () => {
  it('sempre mantém o perfil pessoal visível', () => {
    const withoutCompanyAccess = visibleSettingsCategories(false)
    const ids = withoutCompanyAccess.flatMap((category) => category.items.map((item) => item.id))
    expect(ids).toEqual(['perfil'])
  })

  it('mostra as abas da empresa somente com permissão de administração', () => {
    const withCompanyAccess = visibleSettingsCategories(true)
    const ids = withCompanyAccess.flatMap((category) => category.items.map((item) => item.id))
    expect(ids).toEqual([
      'perfil',
      'organizacao-acessos',
      'geral',
      'financeiro',
      'importacao',
      'modulos',
    ])
  })

  it('não deixa categorias vazias na navegação', () => {
    const categories = visibleSettingsCategories(false)
    expect(categories).toHaveLength(1)
    expect(categories[0].title).toBe('Minha conta')
  })

  it('distingue o escopo pessoal do escopo da empresa', () => {
    const companyTabs = SETTINGS_CATEGORIES.flatMap((category) => category.items).filter(
      (item) => item.scope === 'company'
    )
    expect(companyTabs.map((item) => item.id)).toEqual([
      'organizacao-acessos',
      'geral',
      'financeiro',
      'importacao',
      'modulos',
    ])
    expect(findSettingsTab('perfil')?.scope).toBe('person')
  })

  it('exige permissão para todas as abas da empresa', () => {
    expect(requiresCompanySettingsPermission('geral')).toBe(true)
    expect(requiresCompanySettingsPermission('organizacao-acessos')).toBe(true)
    expect(requiresCompanySettingsPermission('financeiro')).toBe(true)
    expect(requiresCompanySettingsPermission('importacao')).toBe(true)
    expect(requiresCompanySettingsPermission('modulos')).toBe(true)
    expect(requiresCompanySettingsPermission('perfil')).toBe(false)
  })

  it('exibe somente as quatro abas de configurações da empresa na barra de abas', () => {
    const items = visibleSettingsTabBarItems(true)
    expect(items.map((item) => item.id)).toEqual([
      'geral',
      'financeiro',
      'importacao',
      'modulos',
    ])
    expect(items.map((item) => item.label)).toEqual([
      'Empresa',
      'Taxas e marketplaces',
      'Importação e CBM',
      'Módulos do ERP',
    ])
    expect(items.some((item) => item.id === 'perfil')).toBe(false)
    expect(items.some((item) => item.id === 'organizacao-acessos')).toBe(false)
    expect(visibleSettingsTabBarItems(false)).toEqual([])
  })

  it('resolve o alias legado e cai no perfil para abas desconhecidas', () => {
    expect(normaliseSettingsTabId('profile')).toBe('perfil')
    expect(normaliseSettingsTabId('perfil')).toBe('perfil')
    expect(normaliseSettingsTabId('organizacao')).toBe('organizacao-acessos')
    expect(normaliseSettingsTabId('geral')).toBe('geral')
    expect(normaliseSettingsTabId('nao-existe')).toBe(DEFAULT_SETTINGS_TAB)
    expect(normaliseSettingsTabId(null)).toBe(DEFAULT_SETTINGS_TAB)
    expect(normaliseSettingsTabId('  ')).toBe(DEFAULT_SETTINGS_TAB)
  })
})
