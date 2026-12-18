import type { Browser } from 'wxt/browser'
import { browser } from 'wxt/browser'
import { getTab } from '../entrypoints/popup/adapters.ts'
import { getSupportedUrl, isSupportedHostname } from '../shared/site.ts'

export const terminalNames = ['t', 'zz_t'] as const
export type TerminalName = typeof terminalNames[number]
export type CookieChange = Parameters<Parameters<typeof browser.cookies.onChanged.addListener>[0]>[0]
export type Cookie = Browser.cookies.Cookie
export type CookieScope = Omit<Browser.cookies.SetDetails, 'value' | 'name'> & { name: TerminalName }

export interface TerminalTab {
  id: number
  url: URL
  storeId: string
}

export interface SiteSetting {
  origin: string
  value: string
  // Only an explicitly enabled hold owns cookie scopes.
  scopes?: CookieScope[]
}

export interface TerminalStatus {
  tab: TerminalTab
  cookies: Cookie[]
  setting?: SiteSetting
  hold?: SiteSetting
  suggested?: string
}

export type TerminalCommand = { action: 'apply', value: string, hold: boolean } | { action: 'release' } | { action: 'reload', value?: string }

export interface TerminalRequest {
  type: 'terminal-control'
  tabId: number
  origin: string
  storeId: string
  command: TerminalCommand
}

export function settingsKey(storeId: string): string {
  return `terminal-sites:${storeId}`
}

export function isTerminalCookieChange(change: CookieChange): change is CookieChange & { cookie: Cookie & { name: TerminalName } } {
  const { cookie, removed, cause } = change
  return (terminalNames as readonly string[]).includes(cookie.name)
    && isSupportedHostname(cookie.domain.replace(/^\./, ''))
    && !cookie.partitionKey?.topLevelSite
    && !(removed && cause === 'overwrite')
}

export async function getTerminalTab(tabId: number): Promise<TerminalTab | undefined> {
  const tab = await getTab(tabId)
  const url = tab && getSupportedUrl(tab.url)
  if (!url)
    return

  const store = (await browser.cookies.getAllCookieStores()).find(store => store.tabIds.includes(tabId))
  if (store)
    return { id: tabId, url, storeId: store.id }
}

export async function readSettings(storeId: string): Promise<SiteSetting[]> {
  const key = settingsKey(storeId)
  const { [key]: settings } = await browser.storage.local.get(key)
  return Array.isArray(settings) ? settings : []
}

export async function readTerminalCookies(url: URL, storeId: string): Promise<Cookie[]> {
  const groups = await Promise.all(terminalNames.map(name => browser.cookies.getAll({ url: url.href, storeId, name })))
  return groups.flat().filter(cookie => !cookie.partitionKey?.topLevelSite)
}

export function bothMatch(cookies: Cookie[], value: string): boolean {
  return terminalNames.every(name => cookies.some(cookie => cookie.name === name))
    && cookies.every(cookie => cookie.value === value)
}

export function scopeApplies(scope: CookieScope, url: URL): boolean {
  const domain = scope.domain?.replace(/^\./, '') ?? new URL(scope.url).hostname
  const hostMatches = url.hostname === domain || (scope.domain !== undefined && url.hostname.endsWith(`.${domain}`))
  return hostMatches && (!scope.secure || url.protocol === 'https:')
}

export function pathMatches(path: string, url: URL): boolean {
  return url.pathname === path || url.pathname.startsWith(path.endsWith('/') ? path : `${path}/`)
}

// A saved scope can be restored even while its cookie is absent.
export function holdsTerminalTab(site: SiteSetting, tab: TerminalTab): boolean {
  return Boolean(site.scopes?.some(scope => scope.storeId === tab.storeId
    && (site.origin === tab.url.origin || (scopeApplies(scope, tab.url) && pathMatches(scope.path ?? '/', tab.url)))))
}

export async function readTerminalStatus(tab: TerminalTab): Promise<TerminalStatus> {
  const legacyKey = `terminal-monitor:${tab.storeId}:${tab.url.origin}`
  const [cookies, settings, legacy] = await Promise.all([
    readTerminalCookies(tab.url, tab.storeId),
    readSettings(tab.storeId),
    browser.storage.local.get(legacyKey),
  ])
  const setting = settings.find(item => item.origin === tab.url.origin)
  const hold = settings.find(site => holdsTerminalTab(site, tab))
  return { tab, cookies, setting, hold, suggested: setting?.value ?? (typeof legacy[legacyKey] === 'string' ? legacy[legacyKey] : undefined) }
}

export async function sendTerminalCommand(tab: TerminalTab, command: TerminalCommand): Promise<void> {
  const request: TerminalRequest = { type: 'terminal-control', tabId: tab.id, origin: tab.url.origin, storeId: tab.storeId, command }
  const reply = await browser.runtime.sendMessage(request)
  if (!reply?.ok)
    throw new Error(reply?.error ?? 'T 值操作未完成，请重试')
}
