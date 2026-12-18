import type { Browser } from 'wxt/browser'
import type { Cookie, TerminalCommand, TerminalRequest } from './monitor.ts'
import assert from 'node:assert/strict'
import { parseTerminalValue, searchTerminalTypes } from './dictionary.ts'

const firstStore = 'firefox-container-1'
const secondStore = 'firefox-container-2'
const origin = 'https://qa.zhuanzhuan.com'
const sibling = 'https://other.zhuanzhuan.com'
const tabs = new Map([[10, origin], [20, origin], [30, sibling], [40, 'https://local.zhuanzhuan.com'], [50, 'https://path.zhuanzhuan.com']])
const settings = new Map<string, unknown>()
const jar = new Map<string, Cookie>()
const writes: string[] = []
const reloads: number[] = []
let rejectNextName: string | undefined

function put(details: Browser.cookies.SetDetails): Cookie {
  const { name = '', value = '', storeId = firstStore, path = '/' } = details
  const domain = details.domain ?? new URL(details.url).hostname
  const cookie: Cookie = {
    name,
    value,
    storeId,
    path,
    domain,
    hostOnly: details.domain === undefined,
    secure: details.secure ?? false,
    httpOnly: details.httpOnly ?? false,
    sameSite: details.sameSite ?? 'unspecified',
    expirationDate: details.expirationDate,
    session: details.expirationDate === undefined,
  }
  const key = JSON.stringify([storeId, name, domain, path, cookie.hostOnly])
  if (cookie.expirationDate !== undefined && cookie.expirationDate <= Date.now() / 1000)
    jar.delete(key)
  else
    jar.set(key, cookie)
  return cookie
}

function visible({ url, storeId, name }: Browser.cookies.GetAllDetails): Cookie[] {
  const page = new URL(url!)
  return [...jar.values()].filter(cookie =>
    cookie.storeId === storeId && cookie.name === name && (!cookie.secure || page.protocol === 'https:')
    && (cookie.domain === page.hostname || (!cookie.hostOnly && (page.hostname === cookie.domain.slice(1) || page.hostname.endsWith(cookie.domain))))
    && (cookie.path === page.pathname || page.pathname.startsWith(cookie.path.endsWith('/') ? cookie.path : `${cookie.path}/`)),
  )
}

Object.assign(globalThis, {
  browser: {
    runtime: { id: 'terminal-control-check' },
    tabs: {
      get: (id: number) => ({ id, url: tabs.get(id) + (id === 50 ? '/application/page' : '/app/page') }),
      reload: (id: number) => reloads.push(id),
    },
    cookies: {
      getAllCookieStores: () => [{ id: firstStore, tabIds: [10, 30, 40, 50] }, { id: secondStore, tabIds: [20] }],
      getAll: visible,
      set: (details: Browser.cookies.SetDetails) => {
        writes.push(details.name!)
        if (rejectNextName === details.name) {
          rejectNextName = undefined
          throw new Error('cookie write failed')
        }
        return put(details)
      },
    },
    storage: { local: {
      get: (key: string) => ({ [key]: settings.get(key) }),
      set: (record: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(record))
          settings.set(key, structuredClone(value))
      },
    } },
  },
})

async function check(): Promise<void> {
  const { bothMatch, getTerminalTab, readTerminalCookies, readTerminalStatus } = await import('./monitor.ts')
  const { handleTerminalCommand, repairChangedCookie, restoreTerminalTab } = await import('./control.ts')
  const tab = (await getTerminalTab(10))!
  const other = (await getTerminalTab(20))!
  async function command(command: TerminalCommand, tabId = 10) {
    const request: TerminalRequest = { type: 'terminal-control', tabId, storeId: tabId === 20 ? secondStore : firstStore, origin: tabs.get(tabId)!, command }
    await handleTerminalCommand(request)
  }
  async function assertPair(value: string, page = tab) {
    assert(bothMatch(await readTerminalCookies(page.url, page.storeId), value), `Expected both cookies to equal ${value}`)
  }
  function changed(cookie: Cookie, removed = false) {
    return repairChangedCookie({ cookie, removed, cause: 'explicit' })
  }

  assert.equal(searchTerminalTypes('190')[0]?.value, '190')
  assert.equal(searchTerminalTypes('质检 工作台')[0]?.value, '285')
  assert.equal(searchTerminalTypes('ZAI_DOUBAO')[0]?.value, '284')
  assert(searchTerminalTypes('').length > 200)
  assert.equal(parseTerminalValue(' 999999 '), '999999')
  assert.equal(parseTerminalValue('190.5'), undefined)

  const existing = { url: origin, domain: '.zhuanzhuan.com', path: '/app', secure: true, httpOnly: true, sameSite: 'strict', expirationDate: Math.floor(Date.now() / 1000) + 3000 } as const
  const original = put({ ...existing, name: 't', value: '25' })
  put({ url: origin, name: 't', storeId: secondStore, value: '16' })
  for (const name of ['PPU', 'uid', 'T'])
    put({ url: origin, name, value: 'untouched' })

  settings.set(`terminal-monitor:${firstStore}:${origin}`, '190')
  await restoreTerminalTab(10)
  assert.equal((await readTerminalStatus(tab)).suggested, '190')
  assert.equal(writes.length, 0, 'A legacy read-only expectation must not enable writes')

  rejectNextName = 'zz_t'
  await assert.rejects(command({ action: 'apply', value: '190', hold: true }), /write failed/)
  assert.deepEqual(await readTerminalCookies(tab.url, firstStore), [original], 'Roll back the first write if its companion fails')
  await command({ action: 'apply', value: '190', hold: false })
  await assertPair('190')
  const pair = await readTerminalCookies(tab.url, firstStore)
  for (const cookie of pair)
    assert.deepEqual(cookie, { ...original, name: cookie.name, value: '190' }, 'Preserve scope and attributes, including for the missing companion')
  await changed(put({ ...existing, name: 't', value: '25' }))
  await restoreTerminalTab(10)
  assert.equal((await readTerminalCookies(tab.url, firstStore))[0]?.value, '25', 'A one-time apply stops after writing')
  await command({ action: 'reload', value: '190' })
  assert.deepEqual(reloads.splice(0), [10], 'Reload after the page rewrites t')
  assert.equal((await readTerminalCookies(tab.url, firstStore))[0]?.value, '25')

  await command({ action: 'apply', value: '190', hold: true })
  const shadow = { url: origin, path: '/app', name: 't', value: '25' }
  for (const name of ['t', 'zz_t'])
    await changed(put({ ...existing, name, value: '25' }))
  await changed(put(shadow))
  await assertPair('190')
  await changed(put({ ...existing, name: 'zz_t', expirationDate: 1 }), true)
  await assertPair('190')
  const beforeOwnEvent = writes.length
  await changed((await readTerminalCookies(tab.url, firstStore))[0]!)
  assert.equal(writes.length, beforeOwnEvent, 'A correction must not re-trigger writes')
  assert.equal((await readTerminalCookies(other.url, secondStore))[0]?.value, '16')
  assert.equal((await readTerminalStatus(other)).setting, undefined)
  assert.deepEqual(reloads, [], 'Applying and repairing never reloads')

  await command({ action: 'apply', value: '999999', hold: true })
  await changed(put({ ...existing, name: 'zz_t', value: '190' }))
  await assertPair('999999')
  await command({ action: 'reload', value: '999999' })
  assert.deepEqual(reloads, [10], 'Only an explicit request should reload')
  await command({ action: 'release' })
  await assertPair('999999')
  assert.equal((await readTerminalStatus(tab)).setting?.scopes, undefined)
  await command({ action: 'reload' })
  assert.deepEqual(reloads, [10, 10], 'Reload after stopping hold')
  await changed(put({ ...existing, name: 'zz_t', value: '25' }))
  assert.equal((await readTerminalCookies(tab.url, firstStore)).find(cookie => cookie.name === 'zz_t')?.value, '25')

  await command({ action: 'apply', value: '190', hold: true })
  await command({ action: 'apply', value: '15', hold: true }, 30)
  assert.equal((await readTerminalStatus(tab)).setting?.scopes, undefined, 'The latest target owns a shared domain cookie')
  await restoreTerminalTab(10)
  assert.equal((await readTerminalCookies(tab.url, firstStore)).find(cookie => cookie.name === 'zz_t')?.value, '15')
  await command({ action: 'apply', value: '16', hold: true }, 20)
  await assertPair('16', other)
  assert.equal((await readTerminalCookies(other.url, secondStore)).every(cookie => cookie.hostOnly && cookie.path === '/'), true)
  await command({ action: 'release' }, 20)
  for (const name of ['t', 'zz_t'])
    put({ url: origin, storeId: secondStore, name, expirationDate: 1 })
  await command({ action: 'reload' }, 20)
  assert.deepEqual(reloads, [10, 10, 20])
  assert.deepEqual(await readTerminalCookies(other.url, secondStore), [])
  await command({ action: 'apply', value: '190', hold: false }, 20)
  await assertPair('190', other)
  put({ url: origin, storeId: secondStore, name: 't', expirationDate: 1 })
  await command({ action: 'apply', value: '15', hold: false }, 20)
  await assertPair('15', other)
  assert(writes.every(name => name === 't' || name === 'zz_t'))
  assert([...jar.values()].filter(cookie => ['PPU', 'uid', 'T'].includes(cookie.name)).every(cookie => cookie.value === 'untouched'))
  await assert.rejects(handleTerminalCommand({ type: 'terminal-control', tabId: 30, origin, storeId: firstStore, command: { action: 'apply', hold: true, value: '15' } }), /页面或容器/)
  const reload: TerminalRequest = { type: 'terminal-control', tabId: 10, origin, storeId: firstStore, command: { action: 'reload' } }
  await assert.rejects(handleTerminalCommand({ ...reload, origin: sibling }), /页面或容器/)
  await assert.rejects(handleTerminalCommand({ ...reload, storeId: secondStore }), /页面或容器/)
  jar.clear()
  settings.clear()
  const peer = (await getTerminalTab(30))!
  const local = (await getTerminalTab(40))!
  const differentPath = (await getTerminalTab(50))!
  const hold = { action: 'apply', value: '190', hold: true } as const
  await command(hold, 40)
  put({ ...existing, path: '/application', name: 't', value: '190' })
  await command(hold, 50)
  put({ ...existing, storeId: secondStore, name: 't', value: '190' })
  await command(hold, 20)
  put({ ...existing, name: 't', value: '190' })
  await command({ ...hold, hold: false })
  assert.equal((await readTerminalStatus(tab)).hold, undefined, 'Equal values and unrelated holds do not enable holding')

  await command({ ...hold, value: '15' }, 30)
  const shared = await readTerminalStatus(tab)
  assert.equal(shared.hold?.origin, sibling)
  assert.equal(shared.hold?.value, '15')
  assert.equal(shared.suggested, '190')
  const deleted = ['t', 'zz_t'].map(name => put({ ...existing, name, expirationDate: 1 }))
  assert.deepEqual(await readTerminalCookies(tab.url, firstStore), [])
  assert.equal((await readTerminalStatus(tab)).hold?.origin, sibling, 'Saved shared scopes survive temporary deletion')
  writes.length = 0
  await command({ action: 'release' })
  for (const cookie of deleted)
    await changed(cookie, true)
  await restoreTerminalTab(30)
  assert.deepEqual(writes, [])
  assert.equal((await readTerminalStatus(peer)).hold, undefined)
  assert.equal((await readTerminalStatus(peer)).suggested, '15')
  assert.equal((await readTerminalStatus(tab)).suggested, '190')

  put({ ...existing, name: 't', value: '25' })
  await command(hold)
  await command(hold, 30)
  assert((await readTerminalStatus(tab)).setting?.scopes)
  assert((await readTerminalStatus(peer)).setting?.scopes)
  const beforeRelease = structuredClone(jar)
  writes.length = 0
  await command({ action: 'release' })
  assert.deepEqual(jar, beforeRelease)
  for (const page of [tab, peer]) {
    const status = await readTerminalStatus(page)
    assert.equal(status.hold, undefined)
    assert.equal(status.suggested, '190')
  }
  await changed(put({ ...existing, name: 't', value: '25' }))
  await changed(put({ ...existing, name: 'zz_t', expirationDate: 1 }), true)
  for (const id of [10, 30, 40, 50])
    await restoreTerminalTab(id)
  assert.deepEqual(writes, [], 'Neither repairs nor page loads may reclaim released cookies')
  for (const page of [local, differentPath, other])
    assert.equal((await readTerminalStatus(page)).hold?.origin, page.url.origin)
  await changed(put({ url: local.url.href, name: 't', value: '25' }))
  await changed(put({ ...existing, path: '/application', name: 'zz_t', value: '25' }))
  await changed(put({ ...existing, storeId: secondStore, name: 't', value: '25' }))
  assert.deepEqual(writes, ['t', 'zz_t', 't'], 'Unrelated holds still repair their own cookies')

  tabs.set(10, 'https://fakezhuanzhuan.com')
  await assert.rejects(command({ action: 'reload' }), /页面或容器/)
  assert.deepEqual(reloads, [10, 10, 20], 'Reject mismatched origins, containers and unsupported domains')
}

void check()
