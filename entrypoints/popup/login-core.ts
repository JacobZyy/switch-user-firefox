import type { ActiveTab } from './adapters.ts'
import {
  fetchLoginResponse,
  fetchMetadataResponse,
  getActiveTab,
  getTab,
  hasCompletedStorageMigration,
  markStorageMigrationComplete,
  readExternalSessionRaw,
  readLegacySyncState,
  readLoginCookies,
  readUsersRaw,
  reloadTab,
  removeExternalSessionRaw,
  removeLoginCookies,
  restoreLoginCookies,
  writeExternalSessionRaw,
  writeLoginCookies,
  writeUsersRaw,
} from './adapters.ts'

export { openAddPage } from './adapters.ts'

const TARGET_HOST = 'zhuanzhuan.com'
const DAY_MS = 24 * 60 * 60 * 1000
const FRESH_COOKIE_LIFETIME_SECONDS = 7 * 24 * 60 * 60

export interface Account {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  resident: boolean
  expiresAt: number
  addedAt: number
}

export interface ExternalSessionSummary {
  uid: string
  expiresAt: number
}

interface StoredExternalSession {
  sessionCredential: string
  uidMarker: string
  sessionExpiresAt: number
  uidExpiresAt?: number
}

interface LoginIdentity {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  sessionCredential: string
}

export type PopupSnapshot
  = | {
    supported: false
    reason: string
  }
  | {
    supported: true
    targetTabId: number
    hostname: string
    accounts: Account[]
    currentUid: string | null
    externalSession: ExternalSessionSummary | null
    expiredSessionCleared: boolean
  }

export interface AddAccountsInput {
  uidInput: string
  nickname: string
  resident: boolean
}

export interface AddAccountsResult {
  added: Account[]
  failed: number
}

interface SupportedTab {
  tab: ActiveTab
  hostname: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function optionalString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function accountExpiry(record: Record<string, unknown>): number | undefined {
  return finiteNumber(record.expiresAt) ?? finiteNumber(record.expires)
}

export function isSupportedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, '')
  return normalized === TARGET_HOST || normalized.endsWith(`.${TARGET_HOST}`)
}

export function parseBatchUids(value: string): string[] {
  const seen = new Set<string>()
  return value
    .split(/[,，\n]/)
    .map(uid => uid.trim())
    .filter((uid) => {
      if (!uid || seen.has(uid))
        return false
      seen.add(uid)
      return true
    })
}

function parsePpuFields(value: string): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const segment of value.split('&')) {
    const separator = segment.indexOf('=')
    if (separator <= 0)
      continue
    fields[segment.slice(0, separator)] = segment.slice(separator + 1)
  }
  return fields
}

export function parsePpuUid(value: string): string | null {
  return parsePpuFields(value).UID || null
}

export function extractSessionCredential(ppuHeader: string): string {
  const firstSegment = ppuHeader.split(';', 1)[0]?.trim()
  const separator = firstSegment?.indexOf('=') ?? -1
  if (!firstSegment || separator <= 0 || firstSegment.slice(0, separator) !== 'PPU')
    throw new Error('登录服务返回了无效 PPU')

  const credential = firstSegment.slice(separator + 1)
  if (!credential)
    throw new Error('登录服务返回了空 PPU')
  return credential
}

export function retentionExpiresAt(resident: boolean, now = Date.now()): number {
  return now + (resident ? 7 : 2) * DAY_MS
}

export function parseResponseCode(value: unknown): number | null {
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim().length === 0)
    return null

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeAccount(value: unknown, fallbackUid?: string): Account | null {
  if (!isRecord(value))
    return null

  const uid = optionalString(value, 'uid') ?? fallbackUid
  const expiresAt = accountExpiry(value)
  if (!uid || expiresAt === undefined)
    return null

  return {
    uid,
    nickname: optionalString(value, 'nickname'),
    portrait: optionalString(value, 'portrait'),
    uidEnv: optionalString(value, 'uidEnv'),
    resident: value.resident === true,
    expiresAt,
    addedAt: finiteNumber(value.addedAt) ?? 0,
  }
}

function normalizeAccountMap(value: unknown): {
  accounts: Record<string, Account>
  needsRewrite: boolean
} {
  if (!isRecord(value))
    return { accounts: {}, needsRewrite: value !== undefined }

  const accounts: Record<string, Account> = {}
  let needsRewrite = false
  const safeKeys = new Set([
    'uid',
    'nickname',
    'portrait',
    'uidEnv',
    'resident',
    'expiresAt',
    'addedAt',
  ])

  for (const [key, rawAccount] of Object.entries(value)) {
    const account = normalizeAccount(rawAccount, key)
    if (!account) {
      needsRewrite = true
      continue
    }

    accounts[account.uid] = account
    if (
      account.uid !== key
      || !isRecord(rawAccount)
      || Object.keys(rawAccount).some(field => !safeKeys.has(field))
      || 'expires' in rawAccount
    ) {
      needsRewrite = true
    }
  }

  return { accounts, needsRewrite }
}

function normalizeExternalSession(value: unknown): StoredExternalSession | null {
  if (!isRecord(value))
    return null

  const sessionCredential = optionalString(value, 'sessionCredential')
  const uidMarker = optionalString(value, 'uidMarker')
  const legacySessionExpiresAt = finiteNumber(value.expiresAt)
  const sessionExpiresAt = finiteNumber(value.sessionExpiresAt) ?? legacySessionExpiresAt
  const uidExpiresAt = value.uidExpiresAt === undefined
    ? legacySessionExpiresAt
    : finiteNumber(value.uidExpiresAt)
  if (value.uidExpiresAt !== undefined && uidExpiresAt === undefined)
    return null
  if (sessionCredential && uidMarker && sessionExpiresAt !== undefined) {
    return {
      sessionCredential,
      uidMarker,
      sessionExpiresAt,
      ...(uidExpiresAt === undefined ? {} : { uidExpiresAt }),
    }
  }

  const legacyPpu = value.ppu
  const legacyUid = value.uid
  const legacyExpires = finiteNumber(value.expires)
  if (!isRecord(legacyPpu) || !isRecord(legacyUid) || legacyExpires === undefined)
    return null

  const legacyCredential = optionalString(legacyPpu, 'value')
  const legacyUidMarker = optionalString(legacyUid, 'value')
  if (!legacyCredential || !legacyUidMarker)
    return null

  const legacyPpuExpiration = finiteNumber(legacyPpu.expirationDate)
  const legacyUidExpiration = finiteNumber(legacyUid.expirationDate)
  return {
    sessionCredential: legacyCredential,
    uidMarker: legacyUidMarker,
    sessionExpiresAt: (legacyPpuExpiration ?? legacyExpires / 1000) * 1000,
    ...(legacyUidExpiration === undefined ? {} : { uidExpiresAt: legacyUidExpiration * 1000 }),
  }
}

function sortedAccounts(accounts: Record<string, Account>): Account[] {
  return Object.values(accounts).sort((left, right) => right.addedAt - left.addedAt)
}

async function loadAccounts(): Promise<Record<string, Account>> {
  const { accounts, needsRewrite } = normalizeAccountMap(await readUsersRaw())
  if (needsRewrite)
    await writeUsersRaw(accounts)
  return accounts
}

async function saveAccounts(accounts: Record<string, Account>): Promise<void> {
  await writeUsersRaw(accounts)
}

async function loadExternalSession(now = Date.now()): Promise<StoredExternalSession | null> {
  const session = normalizeExternalSession(await readExternalSessionRaw())
  if (
    !session
    || session.sessionExpiresAt <= now
    || (session.uidExpiresAt !== undefined && session.uidExpiresAt <= now)
  ) {
    await removeExternalSessionRaw()
    return null
  }

  return session
}

async function migrateLegacyStorage(): Promise<void> {
  if (await hasCompletedStorageMigration())
    return

  try {
    const legacy = await readLegacySyncState()
    const { accounts } = normalizeAccountMap(legacy.users)
    if (Object.keys(accounts).length > 0)
      await saveAccounts(accounts)

    const externalSession = normalizeExternalSession(legacy.externalSession)
    if (externalSession && externalSession.sessionExpiresAt > Date.now())
      await writeExternalSessionRaw(externalSession)
  }
  catch {
    // Preserve source behavior: migration is best-effort and never retried.
  }
  finally {
    await markStorageMigrationComplete()
  }
}

async function getSupportedTab(targetTabId?: number): Promise<SupportedTab | null> {
  const tab = targetTabId === undefined
    ? await getActiveTab()
    : await getTab(targetTabId)
  if (!tab)
    return null

  try {
    const url = new URL(tab.url)
    if (!['http:', 'https:'].includes(url.protocol) || !isSupportedHostname(url.hostname))
      return null
    return { tab, hostname: url.hostname }
  }
  catch {
    return null
  }
}

async function requireSupportedTab(targetTabId?: number): Promise<SupportedTab> {
  const supportedTab = await getSupportedTab(targetTabId)
  if (!supportedTab)
    throw new Error('请在转转页面使用此插件')
  return supportedTab
}

async function revalidateExplicitTarget(targetTabId?: number): Promise<void> {
  if (targetTabId !== undefined)
    await requireSupportedTab(targetTabId)
}

async function lookupIdentity(query: {
  uid?: string
  nickname?: string
}): Promise<LoginIdentity> {
  const response = await fetchLoginResponse(query)
  if (!isRecord(response))
    throw new Error('登录服务返回格式错误')

  const responseCode = parseResponseCode(response.respCode)
  if (responseCode === null)
    throw new Error('登录服务返回格式错误')
  if (responseCode !== 0) {
    throw new Error(optionalString(response, 'errMsg') ?? '登录服务未返回用户')
  }

  const data = response.respData
  if (!isRecord(data))
    throw new Error('登录服务缺少用户数据')

  const uid = optionalString(data, 'uid')
  const ppu = optionalString(data, 'ppu')
  if (!uid || !ppu)
    throw new Error('登录服务缺少 UID 或 PPU')

  let nickname = optionalString(data, 'nickname')
  let uidEnv = optionalString(data, 'uidEnv')
  const metadata = await fetchMetadataResponse(uid)
  if (isRecord(metadata) && isRecord(metadata.userList)) {
    nickname = optionalString(metadata.userList, 'nickname') ?? nickname
    uidEnv = optionalString(metadata.userList, 'uidEnv') ?? uidEnv
  }

  return {
    uid,
    nickname,
    portrait: optionalString(data, 'portrait'),
    uidEnv,
    sessionCredential: extractSessionCredential(ppu),
  }
}

async function clearSessionForTab(tab: ActiveTab): Promise<void> {
  await removeLoginCookies(tab.url)
  await removeExternalSessionRaw()
  await reloadTab(tab.id)
}

export async function initializePopup(targetTabId?: number): Promise<PopupSnapshot> {
  const supportedTab = await getSupportedTab(targetTabId)
  if (!supportedTab) {
    return {
      supported: false,
      reason: '请先打开 zhuanzhuan.com 页面，再使用用户切换。',
    }
  }

  await migrateLegacyStorage()
  const accounts = await loadAccounts()
  const cookies = await readLoginCookies(supportedTab.tab.url)
  let currentUid = cookies.session ? parsePpuUid(cookies.session.value) : null
  let externalSession = await loadExternalSession()
  let expiredSessionCleared = false

  const currentAccount = currentUid ? accounts[currentUid] : undefined
  if (currentAccount && currentAccount.expiresAt < Date.now()) {
    const tab = targetTabId === undefined
      ? supportedTab.tab
      : (await requireSupportedTab(targetTabId)).tab
    await clearSessionForTab(tab)
    currentUid = null
    externalSession = null
    expiredSessionCleared = true
  }

  return {
    supported: true,
    targetTabId: supportedTab.tab.id,
    hostname: supportedTab.hostname,
    accounts: sortedAccounts(accounts),
    currentUid,
    externalSession: externalSession
      ? { uid: externalSession.uidMarker, expiresAt: externalSession.sessionExpiresAt }
      : null,
    expiredSessionCleared,
  }
}

function accountFromIdentity(
  identity: LoginIdentity,
  resident: boolean,
  addedAt: number,
  now = Date.now(),
): Account {
  return {
    uid: identity.uid,
    nickname: identity.nickname,
    portrait: identity.portrait,
    uidEnv: identity.uidEnv,
    resident,
    expiresAt: retentionExpiresAt(resident, now),
    addedAt,
  }
}

export async function addAccounts(
  input: AddAccountsInput,
  targetTabId?: number,
): Promise<AddAccountsResult> {
  await requireSupportedTab(targetTabId)
  const uidInput = input.uidInput.trim()
  const nickname = input.nickname.trim()
  if (!uidInput && !nickname)
    throw new Error('请输入 UID 或 nickname')

  let accounts = await loadAccounts()
  const isBatch = /[,，\n]/.test(uidInput)
  const added: Account[] = []
  let failed = 0

  if (isBatch) {
    const uids = parseBatchUids(uidInput)
    if (uids.length === 0)
      throw new Error('请输入有效 UID')

    for (const uid of uids) {
      try {
        await revalidateExplicitTarget(targetTabId)
        const identity = await lookupIdentity({ uid })
        const account = accountFromIdentity(identity, false, Date.now())
        const nextAccounts = { ...accounts, [account.uid]: account }
        await revalidateExplicitTarget(targetTabId)
        await saveAccounts(nextAccounts)
        accounts = nextAccounts
        added.push(account)
      }
      catch {
        await revalidateExplicitTarget(targetTabId)
        failed += 1
      }
    }

    return { added, failed }
  }

  await revalidateExplicitTarget(targetTabId)
  const identity = await lookupIdentity({
    uid: uidInput || undefined,
    nickname: nickname || undefined,
  })
  const account = accountFromIdentity(identity, input.resident, Date.now())
  accounts[account.uid] = account
  await revalidateExplicitTarget(targetTabId)
  await saveAccounts(accounts)
  return { added: [account], failed: 0 }
}

export async function switchAccount(uid: string): Promise<Account> {
  const supportedTab = await requireSupportedTab()
  const accounts = await loadAccounts()
  const selected = accounts[uid]
  if (!selected)
    throw new Error('该用户已不在列表中')

  const identity = await lookupIdentity({ uid: selected.uid })
  if (identity.uid !== selected.uid)
    throw new Error('登录服务返回了不同 UID')

  const cookies = await readLoginCookies(supportedTab.tab.url)
  const currentUid = cookies.session ? parsePpuUid(cookies.session.value) : null
  if (
    currentUid
    && !accounts[currentUid]
    && cookies.session
    && cookies.uid
    && typeof cookies.session.expirationDate === 'number'
  ) {
    await writeExternalSessionRaw({
      sessionCredential: cookies.session.value,
      uidMarker: cookies.uid.value,
      sessionExpiresAt: cookies.session.expirationDate * 1000,
      ...(cookies.uid.expirationDate === undefined
        ? {}
        : { uidExpiresAt: cookies.uid.expirationDate * 1000 }),
    } satisfies StoredExternalSession)
  }

  const cookieExpiresAt = Date.now() / 1000 + FRESH_COOKIE_LIFETIME_SECONDS
  await writeLoginCookies(
    supportedTab.tab.url,
    identity.sessionCredential,
    identity.uid,
    cookieExpiresAt,
    cookieExpiresAt,
  )

  const renewed = accountFromIdentity(
    identity,
    selected.resident,
    selected.addedAt,
  )
  accounts[renewed.uid] = renewed
  try {
    await saveAccounts(accounts)
  }
  catch (cause) {
    try {
      await restoreLoginCookies(supportedTab.tab.url, cookies)
    }
    catch {
      throw new Error('账号续期保存失败，且原登录状态未能完整恢复，请清除登录后重试', { cause })
    }
    throw new Error('账号续期保存失败，已恢复原登录状态', { cause })
  }
  await reloadTab(supportedTab.tab.id)
  return renewed
}

export async function clearSession(targetTabId?: number): Promise<void> {
  const { tab } = await requireSupportedTab(targetTabId)
  await clearSessionForTab(tab)
}

export async function restoreExternalSession(targetTabId?: number): Promise<void> {
  const supportedTab = await requireSupportedTab(targetTabId)
  const externalSession = await loadExternalSession()
  if (!externalSession)
    throw new Error('没有可恢复的用户')

  const tab = targetTabId === undefined
    ? supportedTab.tab
    : (await requireSupportedTab(targetTabId)).tab
  await writeLoginCookies(
    tab.url,
    externalSession.sessionCredential,
    externalSession.uidMarker,
    externalSession.sessionExpiresAt / 1000,
    externalSession.uidExpiresAt === undefined ? undefined : externalSession.uidExpiresAt / 1000,
  )
  await reloadTab(tab.id)
}

export async function deleteAccount(uid: string): Promise<void> {
  await requireSupportedTab()
  const accounts = await loadAccounts()
  delete accounts[uid]
  await saveAccounts(accounts)
}

export function parseImportedAccounts(text: string): Account[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  }
  catch {
    throw new Error('文件格式错误：不是有效的 JSON')
  }

  if (!isRecord(parsed))
    throw new Error('文件格式错误：内容不是用户列表')

  const entries = Object.entries(parsed)
  if (entries.length === 0)
    throw new Error('文件中没有用户数据')

  return entries.map(([key, value]) => {
    if (!isRecord(value))
      throw new Error(`格式错误：用户 "${key}" 数据无效`)

    const uid = optionalString(value, 'uid')
    if (!uid)
      throw new Error(`格式错误：用户 "${key}" 缺少 uid 字段`)
    if (uid !== key)
      throw new Error(`格式错误：用户 "${key}" 的 uid 与键名不匹配`)
    if (accountExpiry(value) === undefined)
      throw new Error(`格式错误：用户 "${key}" 缺少 expires 字段`)

    const account = normalizeAccount(value)
    if (!account)
      throw new Error(`格式错误：用户 "${key}" 数据无效`)
    return account
  })
}

export async function importAccounts(text: string, targetTabId?: number): Promise<number> {
  await requireSupportedTab(targetTabId)
  const imported = parseImportedAccounts(text)
  const accounts = await loadAccounts()
  let importedCount = 0

  for (const account of imported) {
    if (accounts[account.uid])
      continue
    accounts[account.uid] = account
    importedCount += 1
  }

  await revalidateExplicitTarget(targetTabId)
  await saveAccounts(accounts)
  return importedCount
}

export function serializeAccounts(accounts: Account[]): string {
  const record = Object.fromEntries(accounts.map(account => [account.uid, account]))
  return JSON.stringify(record, null, 2)
}

export async function exportAccounts(): Promise<string> {
  return serializeAccounts(sortedAccounts(await loadAccounts()))
}
