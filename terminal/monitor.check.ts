import { parseTerminalValue, searchTerminalTypes } from './dictionary.ts'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition)
    throw new Error(message)
}

function createStorage() {
  const values = new Map<string, string>()
  return {
    get: (key: string) => ({ [key]: values.get(key) }),
    set: (entries: Record<string, string>) => {
      for (const [key, value] of Object.entries(entries))
        values.set(key, value)
    },
    remove: (key: string) => values.delete(key),
  }
}

const tabs = new Map([
  [10, { id: 10, url: 'https://qa.zhuanzhuan.com/' }],
  [20, { id: 20, url: 'https://qa.zhuanzhuan.com/' }],
])
const reloads: number[] = []

Object.assign(globalThis, {
  browser: {
    runtime: { id: 'terminal-monitor-check' },
    tabs: {
      get: (id: number) => tabs.get(id),
      reload: (id: number) => reloads.push(id),
    },
    cookies: {
      getAllCookieStores: () => [
        { id: 'firefox-container-1', tabIds: [10] },
        { id: 'firefox-container-2', tabIds: [20] },
      ],
      get: ({ name, storeId }: { name: string, storeId: string }) => {
        if (name === 't' && storeId === 'firefox-container-1')
          return { name, value: '25' }
        if (name === 'T' && storeId === 'firefox-container-2')
          return { name, value: '16' }
        return null
      },
    },
    storage: { local: createStorage(), session: createStorage() },
  },
})

async function check(): Promise<void> {
  const {
    dismissTerminalNotice,
    getTerminalTab,
    readTerminalExpectation,
    readTerminalStatus,
    reloadTerminalTab,
    setTerminalExpectation,
  } = await import('./monitor.ts')

  assert(searchTerminalTypes('190')[0]?.value === '190', 'Exact T value should appear first')
  assert(searchTerminalTypes('质检 工作台')[0]?.value === '285', 'Search should match business and meaning')
  assert(searchTerminalTypes('ZAI_DOUBAO')[0]?.value === '284', 'Search should ignore case')
  assert(parseTerminalValue(' 999999 ') === '999999', 'Unlisted numeric T should be accepted')
  assert(parseTerminalValue('190.5') === undefined, 'Non-integer T should be rejected')

  const first = await getTerminalTab(10)
  const second = await getTerminalTab(20)
  assert(first && second, 'Both fixture tabs must resolve to a store')
  await setTerminalExpectation(first, '190')
  const firstStatus = await readTerminalStatus(first, await readTerminalExpectation(first))
  const secondStatus = await readTerminalStatus(second, await readTerminalExpectation(second))
  assert(firstStatus.cookies[0]?.value === '25' && firstStatus.mismatch, 'Read the first container and flag the mismatch')
  assert(secondStatus.cookies[0]?.value === '16' && secondStatus.expected === undefined, 'The second container should read its own T and settings')

  await dismissTerminalNotice(first, '190')
  assert((await readTerminalStatus(first, '190')).dismissed, 'A dismissed notice should be hidden on its tab')
  assert(!(await readTerminalStatus(second, '190')).dismissed, 'Dismissing one tab should leave the other alone')
  await setTerminalExpectation(first, '999999')
  assert(!(await readTerminalStatus(first, '999999')).dismissed, 'A new expectation should rearm the notice')
  assert(reloads.at(0) === undefined, 'Monitoring must leave the page loaded')

  await reloadTerminalTab(first)
  assert(reloads.length === 1 && reloads[0] === 10, 'A requested refresh should reload its tab once')
}

void check()
