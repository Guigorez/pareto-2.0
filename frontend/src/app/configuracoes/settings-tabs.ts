export type SettingsScope = 'person' | 'company'

export interface SettingsTabDefinition {
  id: string
  label: string
  scope: SettingsScope
}

export interface SettingsCategoryDefinition {
  title: string
  items: SettingsTabDefinition[]
}

export const DEFAULT_SETTINGS_TAB = 'perfil'

/**
 * Single source of truth for the settings tabs.
 *
 * `scope` is shown to the user and decides which tabs require the company
 * administration permission (`Sistema / Configuração`). Personal preferences
 * must never be hidden behind company permissions.
 */
export const SETTINGS_CATEGORIES: SettingsCategoryDefinition[] = [
  {
    title: 'Minha conta',
    items: [{ id: 'perfil', label: 'Meu perfil', scope: 'person' }],
  },
  {
    title: 'Empresa',
    items: [
      { id: 'organizacao-acessos', label: 'Pessoas e acessos', scope: 'company' },
      { id: 'geral', label: 'Empresa', scope: 'company' },
      { id: 'financeiro', label: 'Taxas e marketplaces', scope: 'company' },
      { id: 'importacao', label: 'Importação e CBM', scope: 'company' },
      { id: 'modulos', label: 'Módulos do ERP', scope: 'company' },
    ],
  },
]

const SETTINGS_TABS = SETTINGS_CATEGORIES.flatMap((category) => category.items)

const SETTINGS_TAB_ALIASES: Record<string, string> = {
  profile: 'perfil',
  organizacao: 'organizacao-acessos',
  pessoas: 'organizacao-acessos',
  equipes: 'organizacao-acessos',
}

const ISOLATED_SETTINGS_TAB_IDS = new Set<string>(['perfil', 'organizacao-acessos'])

export function findSettingsTab(id: string | null | undefined): SettingsTabDefinition | undefined {
  if (!id) return undefined
  return SETTINGS_TABS.find((tab) => tab.id === id)
}

/** Accepts legacy aliases and falls back to the personal tab. */
export function normaliseSettingsTabId(raw: string | null | undefined): string {
  const value = (raw || '').trim()
  const candidate = SETTINGS_TAB_ALIASES[value] ?? value
  return findSettingsTab(candidate) ? candidate : DEFAULT_SETTINGS_TAB
}

export function requiresCompanySettingsPermission(tabId: string | null | undefined): boolean {
  return findSettingsTab(normaliseSettingsTabId(tabId))?.scope === 'company'
}

/**
 * Hides company tabs from users who cannot administer the workspace.
 * The personal tab is always visible because it only edits the signed-in user.
 */
export function visibleSettingsCategories(
  canManageCompanySettings: boolean
): SettingsCategoryDefinition[] {
  return SETTINGS_CATEGORIES.map((category) => ({
    ...category,
    items: category.items.filter(
      (item) => item.scope === 'person' || canManageCompanySettings
    ),
  })).filter((category) => category.items.length > 0)
}

/**
 * Tabs rendered in the settings tab bar. "Meu perfil" and "Pessoas e acessos"
 * are isolated pages reached from the sidebar and banner shortcuts, so they
 * never appear alongside the four company settings tabs.
 */
export function visibleSettingsTabBarItems(
  canManageCompanySettings: boolean
): SettingsTabDefinition[] {
  return visibleSettingsCategories(canManageCompanySettings)
    .flatMap((category) => category.items)
    .filter((item) => !ISOLATED_SETTINGS_TAB_IDS.has(item.id))
}
