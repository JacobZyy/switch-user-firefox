import type { Browser } from 'wxt/browser'
import { browser } from 'wxt/browser'

const LOGIN_API_URL = 'https://qaguest.zhuanspirit.com/appdatastructure/getppu'
const METADATA_API_URL = 'http://appqa.zhuaninc.com/api/datastructure/delzzuser/getuidlistByUid'
const COOKIE_DOMAIN = '.zhuanzhuan.com'
const SESSION_COOKIE = 'PPU'
const UID_COOKIE = 'uid'
const USERS_KEY = 'users'
const EXTERNAL_SESSION_KEY = 'otherUser'
const MIGRATION_KEY = '_migratedFromSync'

export interface ActiveTab {
  id: number
  url: string
}

export interface CookieSnapshot {
  value: string
  expirationDate?: number
  storeId?: string
}

export interface LoginCookies {
  session: CookieSnapshot | null
  uid: CookieSnapshot | null
}

function toCookieSnapshot(cookie: Browser.cookies.Cookie | null): CookieSnapshot | null {
  if (!cookie || typeof cookie.value !== 'string')
    return null

  return {
    value: cookie.value,
    expirationDate: typeof cookie.expirationDate === 'number' ? cookie.expirationDate : undefined,
    storeId: typeof cookie.storeId === 'string' ? cookie.storeId : undefined,
  }
}

export async function getActiveTab(): Promise<ActiveTab | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  if (!tab || typeof tab.id !== 'number' || typeof tab.url !== 'string')
    return null

  return { id: tab.id, url: tab.url }
}

export async function getTab(tabId: number): Promise<ActiveTab | null> {
  try {
    const tab = await browser.tabs.get(tabId)
    if (typeof tab.id !== 'number' || typeof tab.url !== 'string')
      return null

    return { id: tab.id, url: tab.url }
  }
  catch {
    return null
  }
}

export async function openAddPage(targetTabId?: number): Promise<void> {
  const url = new URL(browser.runtime.getURL('/popup.html'))
  url.searchParams.set('view', 'add')
  if (targetTabId !== undefined)
    url.searchParams.set('targetTabId', String(targetTabId))
  await browser.tabs.create({ url: url.href })
}

export async function readLoginCookies(url: string): Promise<LoginCookies> {
  const [session, uid] = await Promise.all([
    browser.cookies.get({ url, name: SESSION_COOKIE }),
    browser.cookies.get({ url, name: UID_COOKIE }),
  ])

  return {
    session: toCookieSnapshot(session),
    uid: toCookieSnapshot(uid),
  }
}

async function setCookie(
  url: string,
  name: string,
  value: string,
  expirationDate?: number,
  storeId?: string,
): Promise<void> {
  const cookie = await browser.cookies.set({
    url,
    domain: COOKIE_DOMAIN,
    name,
    value,
    path: '/',
    ...(expirationDate === undefined ? {} : { expirationDate }),
    ...(storeId === undefined ? {} : { storeId }),
  })

  if (!cookie)
    throw new Error(`浏览器未写入 ${name} cookie`)
}

export async function writeLoginCookies(
  url: string,
  sessionCredential: string,
  uid: string,
  sessionExpirationDate: number,
  uidExpirationDate?: number,
): Promise<void> {
  const previous = await readLoginCookies(url)
  await setCookie(url, SESSION_COOKIE, sessionCredential, sessionExpirationDate)
  try {
    await setCookie(url, UID_COOKIE, uid, uidExpirationDate)
  }
  catch (cause) {
    try {
      await restoreLoginCookies(url, previous)
    }
    catch {
      throw new Error('uid cookie 写入失败，且原登录状态未能完整恢复，请清除登录后重试', { cause })
    }
    throw new Error('uid cookie 写入失败，已恢复原登录状态', { cause })
  }
}

async function restoreCookie(url: string, name: string, snapshot: CookieSnapshot | null): Promise<void> {
  if (snapshot) {
    await setCookie(url, name, snapshot.value, snapshot.expirationDate, snapshot.storeId)
    return
  }

  await browser.cookies.remove({ url, name })
}

export async function restoreLoginCookies(url: string, cookies: LoginCookies): Promise<void> {
  await restoreCookie(url, SESSION_COOKIE, cookies.session)
  await restoreCookie(url, UID_COOKIE, cookies.uid)
}

export async function removeLoginCookies(url: string): Promise<void> {
  await browser.cookies.remove({ url, name: SESSION_COOKIE })
  await browser.cookies.remove({ url, name: UID_COOKIE })
}

export async function reloadTab(tabId: number): Promise<void> {
  await browser.tabs.reload(tabId)
}

export async function fetchLoginResponse(query: {
  uid?: string
  nickname?: string
}): Promise<unknown> {
  const url = new URL(LOGIN_API_URL)
  if (query.uid)
    url.searchParams.set('uid', query.uid)
  if (query.nickname)
    url.searchParams.set('nickname', query.nickname)

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!response.ok)
    throw new Error(`登录服务请求失败（HTTP ${response.status}）`)

  try {
    return await response.json() as unknown
  }
  catch {
    throw new Error('登录服务返回了无效 JSON')
  }
}

export async function fetchMetadataResponse(uid: string): Promise<unknown | undefined> {
  const url = new URL(METADATA_API_URL)
  url.searchParams.set('usrid', uid)

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!response.ok)
      return undefined

    return await response.json() as unknown
  }
  catch {
    return undefined
  }
}

export async function readUsersRaw(): Promise<unknown> {
  const result = await browser.storage.local.get(USERS_KEY)
  return result[USERS_KEY]
}

export async function writeUsersRaw(value: unknown): Promise<void> {
  await browser.storage.local.set({ [USERS_KEY]: value })
}

export async function readExternalSessionRaw(): Promise<unknown> {
  const result = await browser.storage.local.get(EXTERNAL_SESSION_KEY)
  return result[EXTERNAL_SESSION_KEY]
}

export async function writeExternalSessionRaw(value: unknown): Promise<void> {
  await browser.storage.local.set({ [EXTERNAL_SESSION_KEY]: value })
}

export async function removeExternalSessionRaw(): Promise<void> {
  await browser.storage.local.remove(EXTERNAL_SESSION_KEY)
}

export async function hasCompletedStorageMigration(): Promise<boolean> {
  const result = await browser.storage.local.get(MIGRATION_KEY)
  return result[MIGRATION_KEY] === true
}

export async function readLegacySyncState(): Promise<{
  users: unknown
  externalSession: unknown
}> {
  const result = await browser.storage.sync.get([USERS_KEY, EXTERNAL_SESSION_KEY])
  return {
    users: result[USERS_KEY],
    externalSession: result[EXTERNAL_SESSION_KEY],
  }
}

export async function markStorageMigrationComplete(): Promise<void> {
  await browser.storage.local.set({ [MIGRATION_KEY]: true })
}
