import type { Cookie, CookieChange, CookieScope, SiteSetting, TerminalName, TerminalRequest, TerminalTab } from './monitor.ts'
import { browser } from 'wxt/browser'
import { parseTerminalValue } from './dictionary.ts'
import { bothMatch, getTerminalTab, isTerminalCookieChange, readSettings, readTerminalCookies, settingsKey, terminalNames } from './monitor.ts'

function cookieScope(url: URL, storeId: string, name: TerminalName, cookie?: Cookie): CookieScope {
  const scopeUrl = new URL(url.origin)
  scopeUrl.pathname = cookie?.path ?? '/'
  return {
    url: scopeUrl.href,
    storeId,
    name,
    domain: cookie?.hostOnly ? undefined : cookie?.domain,
    path: cookie?.path ?? '/',
    secure: cookie?.secure ?? (url.protocol === 'https:'),
    httpOnly: cookie?.httpOnly,
    sameSite: cookie?.sameSite,
    expirationDate: cookie?.expirationDate,
  }
}

function scopeApplies(scope: CookieScope, url: URL): boolean {
  const domain = scope.domain?.replace(/^\./, '') ?? new URL(scope.url).hostname
  const hostMatches = url.hostname === domain || (scope.domain !== undefined && url.hostname.endsWith(`.${domain}`))
  return hostMatches && (!scope.secure || url.protocol === 'https:')
}

function pathMatches(path: string, url: URL): boolean {
  return url.pathname === path || url.pathname.startsWith(path.endsWith('/') ? path : `${path}/`)
}

function scopeId(scope: CookieScope): string {
  return JSON.stringify([scope.name, scope.domain ?? new URL(scope.url).hostname, scope.domain === undefined, scope.path])
}

function sameCookie(scope: CookieScope, cookie: Cookie): boolean {
  return cookie.name === scope.name && cookie.path === scope.path
    && cookie.hostOnly === (scope.domain === undefined)
    && cookie.domain === (scope.domain ?? new URL(scope.url).hostname)
}

function planCookies(tab: TerminalTab, cookies: Cookie[], saved: CookieScope[] = []) {
  const slots = new Map<string, { scope: CookieScope, before?: Cookie }>()
  for (const name of terminalNames) {
    for (const cookie of cookies.filter(item => item.name === name)) {
      const scope = cookieScope(tab.url, tab.storeId, name, cookie)
      slots.set(scopeId(scope), { scope, before: cookie })
    }
    for (const scope of saved.filter(item => item.name === name && scopeApplies(item, tab.url) && pathMatches(item.path ?? '/', tab.url))) {
      if (!slots.has(scopeId(scope)))
        slots.set(scopeId(scope), { scope })
    }
    if (![...slots.values()].some(slot => slot.scope.name === name)) {
      for (const sibling of cookies.length ? cookies : [undefined]) {
        const scope = cookieScope(tab.url, tab.storeId, name, sibling)
        slots.set(scopeId(scope), { scope })
      }
    }
  }
  return [...slots.values()]
}

async function writeValue(scope: CookieScope, value: string): Promise<void> {
  const expirationDate = scope.expirationDate && scope.expirationDate > Date.now() / 1000 ? scope.expirationDate : undefined
  const cookie = await browser.cookies.set({ ...scope, value, expirationDate })
  if (!cookie || cookie.value !== value)
    throw new Error(`写入 ${scope.name} 失败，请重试`)
}

async function saveSettings(storeId: string, settings: SiteSetting[]): Promise<void> {
  await browser.storage.local.set({ [settingsKey(storeId)]: settings })
}

function overlaps(setting: SiteSetting, scopes: CookieScope[]): boolean {
  return Boolean(setting.scopes && scopes.some(scope => scopeApplies(scope, new URL(setting.origin))))
}

function release(setting: SiteSetting): SiteSetting {
  return { origin: setting.origin, value: setting.value }
}

async function apply(tab: TerminalTab, value: string, hold: boolean, settings: SiteSetting[]): Promise<void> {
  const slots = planCookies(tab, await readTerminalCookies(tab.url, tab.storeId))
  const changed: typeof slots = []
  try {
    for (const slot of slots) {
      if (slot.before?.value !== value) {
        changed.push(slot)
        await writeValue(slot.scope, value)
      }
    }
    if (!bothMatch(await readTerminalCookies(tab.url, tab.storeId), value))
      throw new Error('t 和 zz_t 未同时生效，请重试')

    const scopes = slots.map(slot => slot.scope)
    // A domain cookie shared by two origins can only hold one value.
    const others = settings.filter(site => site.origin !== tab.url.origin)
      .map(site => site.value !== value && overlaps(site, scopes) ? release(site) : site)
    await saveSettings(tab.storeId, [{ origin: tab.url.origin, value, scopes: hold ? scopes : undefined }, ...others])
  }
  catch (error) {
    const liveCookies = await readTerminalCookies(tab.url, tab.storeId)
    const restorations = await Promise.allSettled(changed.map(async ({ scope, before }) => {
      const ours = liveCookies.find(cookie => sameCookie(scope, cookie))
      if (ours?.value !== value)
        return
      if (before)
        await writeValue(scope, before.value)
      else
        await browser.cookies.set({ ...scope, value: '', expirationDate: 1 })
    }))
    if (restorations.some(result => result.status === 'rejected'))
      throw new Error('写入未完成，部分 Cookie 未能恢复，请核对当前值后重试', { cause: error })
    throw error
  }
}

export async function handleTerminalCommand({ tabId, origin, storeId, command }: TerminalRequest): Promise<void> {
  const tab = await getTerminalTab(tabId)
  if (!tab || tab.url.origin !== origin || tab.storeId !== storeId)
    throw new Error('页面或容器已变更，请重新打开扩展')

  const settings = await readSettings(storeId)
  if (command.action === 'release') {
    await saveSettings(storeId, settings.map(site => site.origin === origin ? release(site) : site))
    return
  }
  const value = parseTerminalValue(command.value)
  if (value === undefined)
    throw new Error('请输入数字 T 值')

  if (command.action === 'reload') {
    if (settings.find(site => site.origin === origin)?.value !== value || !bothMatch(await readTerminalCookies(tab.url, storeId), value))
      throw new Error('当前 Cookie 已变化，请重新应用后刷新')
    await browser.tabs.reload(tabId)
    return
  }
  await apply(tab, value, command.hold, settings)
}

export async function repairChangedCookie(change: CookieChange): Promise<void> {
  if (!isTerminalCookieChange(change))
    return

  const { cookie } = change
  const { name, storeId } = cookie
  const settings = await readSettings(storeId)
  const url = new URL(`${cookie.secure ? 'https' : 'http'}://${cookie.domain.replace(/^\./, '')}`)
  const scope = cookieScope(url, storeId, name, cookie)
  const owners = settings.filter(site => overlaps(site, [scope]))
  const owner = owners[0]
  if (!owner)
    return
  if (owners.some(site => site.value !== owner.value))
    await saveSettings(storeId, settings.map(site => site.value !== owner.value && owners.includes(site) ? release(site) : site))
  if (!change.removed && cookie.value === owner.value)
    return

  const ownerUrl = new URL(owner.origin)
  ownerUrl.pathname = cookie.path
  const current = (await readTerminalCookies(ownerUrl, storeId)).find(item => sameCookie(scope, item))
  if (current?.value !== owner.value)
    await writeValue(cookieScope(ownerUrl, storeId, name, current ?? cookie), owner.value)
}

export async function restoreTerminalTab(tabId: number): Promise<void> {
  const tab = await getTerminalTab(tabId)
  if (!tab)
    return
  const settings = await readSettings(tab.storeId)
  const index = settings.findIndex(site => site.origin === tab.url.origin && site.scopes)
  if (index < 0)
    return
  const site = settings[index]!
  const slots = planCookies(tab, await readTerminalCookies(tab.url, tab.storeId), site.scopes)
  const scopes = slots.map(slot => slot.scope)
  if (settings.slice(0, index).some(other => other.value !== site.value && overlaps(other, scopes))) {
    await saveSettings(tab.storeId, settings.map(other => other === site ? release(site) : other))
    return
  }
  for (const { scope, before } of slots) {
    if (before?.value !== site.value)
      await writeValue(scope, site.value)
  }
}
