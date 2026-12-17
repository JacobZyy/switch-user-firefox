import { deepStrictEqual, rejects } from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const storage: Record<string, unknown> = { _migratedFromSync: true }
const effects: string[] = []
let activeUrl: string | undefined
let addPage = new URL('about:blank')
const browser = {
  runtime: { getURL: (path: string) => new URL(path, 'moz-extension://test').href },
  tabs: {
    query: () => [{ id: 1, url: activeUrl }],
    get: (id: number) => ({ id, url: 'https://example.org' }),
    reload: () => effects.push('reload'),
    create: ({ url }: { url: string }) => { addPage = new URL(url) },
  },
  storage: {
    local: {
      get: () => structuredClone(storage),
      set: (values: Record<string, unknown>) => Object.assign(storage, structuredClone(values)),
      remove: (key: string) => {
        effects.push('remove session')
        Reflect.deleteProperty(storage, key)
      },
    },
  },
  cookies: {
    get: () => {
      effects.push('read cookie')
      return { value: 'UID=9001' }
    },
    set: () => effects.push('write cookie'),
    remove: () => effects.push('remove cookie'),
  },
}

// Replace only the extension API so the real adapters run under Node.
Object.assign(globalThis, { browser })
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'wxt/browser')
      return { shortCircuit: true, url: 'data:text/javascript,export const browser = globalThis.browser' }
    return nextResolve(specifier, context)
  },
})

test('login core and domain guards', async () => {
  const {
    addAccounts,
    clearSession,
    deleteAccount,
    importAccounts,
    initializePopup,
    openAddPage,
    restoreExternalSession,
    switchAccount,
    extractSessionCredential,
    isSupportedHostname,
    parseBatchUids,
    parseImportedAccounts,
    parsePpuUid,
    parseResponseCode,
    retentionExpiresAt,
    serializeAccounts,
  } = await import('./login-core.ts')
  hooks.deregister()

  function assert(condition: unknown, message: string): asserts condition {
    if (!condition)
      throw new Error(message)
  }

  function assertThrows(run: () => unknown, expectedMessage: string): void {
    try {
      run()
    }
    catch (error) {
      assert(error instanceof Error, 'Expected an Error instance')
      assert(error.message.includes(expectedMessage), `Expected error containing "${expectedMessage}"`)
      return
    }

    throw new Error(`Expected error containing "${expectedMessage}"`)
  }

  assert(isSupportedHostname('zhuanzhuan.com'), 'Apex domain should be supported')
  assert(isSupportedHostname('qa.zhuanzhuan.com'), 'Subdomain should be supported')
  assert(isSupportedHostname('QA.ZHUANZHUAN.COM.'), 'Hostname comparison should normalize case and trailing dot')
  assert(!isSupportedHostname('evilzhuanzhuan.com'), 'Suffix lookalike must be rejected')
  assert(!isSupportedHostname('zhuanzhuan.com.evil.test'), 'Parent-domain lookalike must be rejected')

  const batch = parseBatchUids(' 1001,1002，1001\n 1003 \n')
  assert(JSON.stringify(batch) === JSON.stringify(['1001', '1002', '1003']), 'Batch parsing should trim and deduplicate')

  assert(parsePpuUid('TOKEN=abc&UID=9001&TYPE=qa') === '9001', 'PPU UID should be parsed by field name')
  assert(parsePpuUid('UID=9001&TYPE=qa') === '9001', 'PPU UID should not depend on field position')
  assert(parsePpuUid('TOKEN=abc') === null, 'Missing UID should return null')
  assert(extractSessionCredential('PPU=TOKEN=abc&UID=9001; Path=/') === 'TOKEN=abc&UID=9001', 'PPU credential extraction failed')
  assertThrows(() => extractSessionCredential('uid=9001; Path=/'), '无效 PPU')

  assert(parseResponseCode(0) === 0, 'Numeric zero response code should be accepted')
  assert(parseResponseCode('0') === 0, 'String zero response code should be accepted')
  assert(parseResponseCode(null) === null, 'Null response code must be rejected')
  assert(parseResponseCode(false) === null, 'Boolean response code must be rejected')
  assert(parseResponseCode('') === null, 'Empty response code must be rejected')

  const now = 1_700_000_000_000
  assert(retentionExpiresAt(false, now) === now + 2 * 24 * 60 * 60 * 1000, 'Normal retention should be two days')
  assert(retentionExpiresAt(true, now) === now + 7 * 24 * 60 * 60 * 1000, 'Resident retention should be seven days')

  const imported = parseImportedAccounts(JSON.stringify({
    9001: {
      uid: '9001',
      nickname: 'QA Guest',
      ppu: 'secret-must-not-survive',
      resident: true,
      expires: now,
    },
  }))
  assert(imported.length === 1, 'One legacy account should be imported')
  assert(imported[0]?.expiresAt === now, 'Legacy expires should normalize to expiresAt')
  assert(imported[0]?.addedAt === 0, 'Missing addedAt should normalize safely')

  const exported = serializeAccounts(imported)
  assert(!exported.includes('secret-must-not-survive'), 'Export must strip credentials')
  assert(!exported.includes('"ppu"'), 'Export must not contain a PPU field')
  assert(exported.includes('"expiresAt"'), 'Export should use the normalized expiry field')

  assertThrows(
    () => parseImportedAccounts('{"9001":{"uid":"different","expires":1700000000000}}'),
    'uid 与键名不匹配',
  )

  const session = {
    uidMarker: '8001',
    sessionCredential: 'private',
    sessionExpiresAt: Date.now() + 60_000,
  }
  storage.otherUser = session
  storage.users = JSON.parse(exported)
  globalThis.fetch = async (input) => {
    effects.push('request')
    const uid = new URL(String(input)).searchParams.get('uid')
    return Response.json({ respCode: 0, respData: { uid, ppu: `PPU=UID=${uid}; Path=/` } })
  }

  const domainError = /zhuanzhuan\.com/
  for (const url of ['https://evilzhuanzhuan.com', 'chrome://settings', 'about:blank', undefined]) {
    activeUrl = url
    const snapshot = await initializePopup()
    assert(!snapshot.supported && snapshot.currentUid === null, 'Unsupported tab must have no current user')
    assert(!snapshot.expiredSessionCleared, 'Unsupported tab must skip expiry cleanup')
    deepStrictEqual(snapshot.accounts.map(account => account.uid), ['9001'])
    deepStrictEqual(snapshot.externalSession, { uid: session.uidMarker, expiresAt: session.sessionExpiresAt })
    await rejects(switchAccount('9001'), domainError)
    await rejects(clearSession(), domainError)
    await rejects(restoreExternalSession(), domainError)
    deepStrictEqual(effects, [])
  }

  storage.otherUser = { ...session, sessionExpiresAt: 0 }
  assert((await initializePopup()).externalSession === null, 'Expired session should be hidden')
  assert(storage.otherUser !== undefined, 'Unsupported tab must preserve expired storage')
  storage.otherUser = session
  await deleteAccount('9001')
  assert(await importAccounts(exported, 2) === 1, 'Import should restore the deleted account')
  deepStrictEqual(effects, [])

  const input = { uidInput: '1001', nickname: '', resident: false }
  await addAccounts(input, 2)
  await addAccounts({ ...input, uidInput: '1002,1003' }, 2)
  deepStrictEqual((await initializePopup()).accounts.map(account => account.uid).sort(), ['1001', '1002', '1003', '9001'])
  assert(effects.every(effect => effect === 'request'), 'Adding accounts must leave cookies untouched')
  effects.length = 0

  await openAddPage()
  assert(addPage.search === '?view=add', 'Absent target should be omitted')
  await openAddPage(2)
  assert(addPage.searchParams.get('targetTabId') === '2', 'Explicit target should be retained')

  activeUrl = 'https://qa.zhuanzhuan.com'
  await rejects(clearSession(2), domainError)
  await rejects(restoreExternalSession(2), domainError)
  deepStrictEqual(effects, [])
  const supported = await initializePopup()
  assert(supported.supported && supported.expiredSessionCleared, 'Supported tab should clear expired login')
  deepStrictEqual(effects, ['read cookie', 'read cookie', 'remove cookie', 'remove cookie', 'remove session', 'reload'])
})
