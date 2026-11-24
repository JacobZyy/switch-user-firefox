import type { Browser } from 'wxt/browser'
import { browser } from 'wxt/browser'
import { getTab, reloadTab } from '../entrypoints/popup/adapters.ts'
import { getSupportedUrl, isSupportedHostname } from '../shared/site.ts'
import { parseTerminalValue } from './dictionary.ts'

const COOKIE_NAMES = ['t', 'T']
export const MONITOR_KEY_PREFIX = 'terminal-monitor:'
export const NOTICE_KEY_PREFIX = 'terminal-notice:'

type CookieChange = Parameters<Parameters<typeof browser.cookies.onChanged.addListener>[0]>[0]
type TerminalCookie = Pick<Browser.cookies.Cookie, 'name' | 'value'>

interface TerminalTab {
  id: number
  url: URL
  storeId: string
  monitorKey: string
}

export interface TerminalStatus {
  tab: TerminalTab
  cookies: TerminalCookie[]
  expected: string | undefined
  mismatch: boolean
  dismissed: boolean
}

export function isTerminalCookieChange({ removed, cause, cookie }: CookieChange): boolean {
  return (
    COOKIE_NAMES.includes(cookie.name)
    && isSupportedHostname(cookie.domain.replace(/^\./, ''))
    && !(removed && cause === 'overwrite')
  )
}

export async function getTerminalTab(tabId: number, knownStoreId?: string): Promise<TerminalTab | undefined> {
  const tab = await getTab(tabId)
  const url = tab && getSupportedUrl(tab.url)
  if (!url)
    return

  const storeId = knownStoreId ?? (await browser.cookies.getAllCookieStores()).find(store => store.tabIds.includes(tabId))?.id
  if (storeId === undefined)
    return

  return { id: tabId, url, storeId, monitorKey: `${MONITOR_KEY_PREFIX}${storeId}:${url.origin}` }
}

export async function readTerminalExpectation(tab: TerminalTab): Promise<string | undefined> {
  const { [tab.monitorKey]: expected } = await browser.storage.local.get(tab.monitorKey)
  if (typeof expected === 'string')
    return expected
}

function noticeKey(tabId: number): string {
  return `${NOTICE_KEY_PREFIX}${tabId}`
}

function noticeValue(tab: TerminalTab, expected: string): string {
  return JSON.stringify([tab.monitorKey, expected])
}

export async function readTerminalStatus(tab: TerminalTab, expected: string | undefined): Promise<TerminalStatus> {
  const key = noticeKey(tab.id)
  const [readings, dismissedNotice] = await Promise.all([
    Promise.all(COOKIE_NAMES.map(name => browser.cookies.get({ name, url: tab.url.href, storeId: tab.storeId }))),
    expected === undefined ? undefined : browser.storage.session.get(key),
  ])
  const cookies = readings.flatMap(cookie => cookie ? [{ name: cookie.name, value: cookie.value }] : [])
  const mismatch = expected !== undefined && (cookies.length === 0 || cookies.some(cookie => cookie.value !== expected))
  const dismissed = expected !== undefined && dismissedNotice?.[key] === noticeValue(tab, expected)
  return { tab, cookies, expected, mismatch, dismissed }
}

async function requireCurrentTerminalTab(previous: TerminalTab): Promise<TerminalTab> {
  const tab = await getTerminalTab(previous.id)
  if (tab?.monitorKey !== previous.monitorKey)
    throw new Error('页面或容器已变更，请重新打开扩展')
  return tab
}

export async function setTerminalExpectation(previous: TerminalTab, input?: string): Promise<void> {
  const tab = await requireCurrentTerminalTab(previous)
  if (input === undefined) {
    await browser.storage.local.remove(tab.monitorKey)
  }
  else {
    const expected = parseTerminalValue(input)
    if (expected === undefined)
      throw new Error('请输入数字 T 值')

    await browser.storage.local.set({ [tab.monitorKey]: expected })
  }
  await clearTerminalNotice(tab.id)
}

export async function dismissTerminalNotice(previous: TerminalTab, expected: string): Promise<void> {
  const tab = await requireCurrentTerminalTab(previous)
  if (await readTerminalExpectation(tab) !== expected)
    throw new Error('预期 T 值已更新，请重试')

  await browser.storage.session.set({ [noticeKey(tab.id)]: noticeValue(tab, expected) })
}

export async function clearTerminalNotice(tabId: number): Promise<void> {
  return browser.storage.session.remove(noticeKey(tabId))
}

export async function reloadTerminalTab(previous: TerminalTab): Promise<void> {
  const tab = await requireCurrentTerminalTab(previous)
  if (tab.url.href !== previous.url.href)
    throw new Error('页面已变更，请确认后刷新')

  return reloadTab(tab.id)
}
