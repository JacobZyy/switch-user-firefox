import type { TerminalStatus } from '../../terminal/monitor'
import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { browser } from 'wxt/browser'
import { findTerminalType, parseTerminalValue, searchTerminalTypes } from '../../terminal/dictionary'
import {
  clearTerminalNotice,
  dismissTerminalNotice,
  getTerminalTab,
  isTerminalCookieChange,
  NOTICE_KEY_PREFIX,
  readTerminalExpectation,
  readTerminalStatus,
  reloadTerminalTab,
  setTerminalExpectation,
} from '../../terminal/monitor'

interface TerminalMonitorProps {
  tabId: number
  disabled: boolean
}

export default function TerminalMonitor(props: TerminalMonitorProps) {
  const [status, setStatus] = createSignal<TerminalStatus>()
  const [draft, setDraft] = createSignal('')
  const [searching, setSearching] = createSignal(false)
  const [pending, setPending] = createSignal(false)
  const [readError, setReadError] = createSignal<string>()
  const [actionError, setActionError] = createSignal<string>()
  let monitorDetails!: HTMLDetailsElement
  let valueInput!: HTMLInputElement
  let readVersion = 0

  const expectedDraft = createMemo(() => parseTerminalValue(draft()))
  const matches = createMemo(() => searchTerminalTypes(draft()))
  const warning = createMemo(() => status()?.mismatch === true && !status()?.dismissed)
  const actualText = createMemo(() => {
    const current = status()
    if (!current)
      return readError() ? '读取失败' : '读取中…'
    if (current.cookies.length === 0)
      return '未找到 T Cookie'

    return current.cookies.map(cookie => `${cookie.name}=${cookie.value}`).join(' / ')
  })
  const disabled = () => props.disabled || pending()

  async function refreshStatus(): Promise<void> {
    const version = ++readVersion
    try {
      const tab = await getTerminalTab(props.tabId)
      if (!tab)
        throw new Error('无法定位当前标签页的 Cookie 容器')

      const next = await readTerminalStatus(tab, await readTerminalExpectation(tab))
      if (version === readVersion) {
        if (next.mismatch && !next.dismissed && !warning())
          monitorDetails.open = true

        setStatus(next)
        setReadError()
      }
    }
    catch (error) {
      if (version === readVersion) {
        setStatus()
        setReadError(error instanceof Error ? error.message : '读取 T 值失败')
      }
    }
  }

  async function perform(action: (current: TerminalStatus) => Promise<void>): Promise<void> {
    const current = status()
    if (!current || disabled())
      return

    setPending(true)
    setActionError()
    try {
      await action(current)
      await refreshStatus()
    }
    catch (error) {
      setActionError(error instanceof Error ? error.message : 'T 值操作失败')
    }
    finally {
      setPending(false)
    }
  }

  function selectValue(value: string): void {
    valueInput.value = value
    setDraft(value)
    setSearching(false)
  }

  onMount(() => {
    const onCookieChange: Parameters<typeof browser.cookies.onChanged.addListener>[0] = (change) => {
      if (status()?.tab.storeId === change.cookie.storeId && isTerminalCookieChange(change))
        void refreshStatus()
    }
    const onStorageChange: Parameters<typeof browser.storage.onChanged.addListener>[0] = (changes, area) => {
      const tab = status()?.tab
      if (
        tab && (
          (area === 'local' && tab.monitorKey in changes)
          || (area === 'session' && `${NOTICE_KEY_PREFIX}${tab.id}` in changes)
        )
      ) {
        void refreshStatus()
      }
    }
    const onTabUpdate: Parameters<typeof browser.tabs.onUpdated.addListener>[0] = (tabId, change) => {
      if (tabId === props.tabId && change.status === 'complete')
        void refreshStatus()
    }
    browser.cookies.onChanged.addListener(onCookieChange)
    browser.storage.onChanged.addListener(onStorageChange)
    browser.tabs.onUpdated.addListener(onTabUpdate)
    void refreshStatus()

    onCleanup(() => {
      readVersion++
      browser.cookies.onChanged.removeListener(onCookieChange)
      browser.storage.onChanged.removeListener(onStorageChange)
      browser.tabs.onUpdated.removeListener(onTabUpdate)
    })
  })

  return (
    <details ref={monitorDetails} class="collapse collapse-arrow shrink-0 rounded-none border-b border-base-300 bg-base-100">
      <summary class="collapse-title flex min-h-0 items-center gap-2 py-2 pr-9 pl-3 text-sm">
        <span class="shrink-0 font-medium">T 值</span>
        <span class="truncate text-xs text-base-content/65" aria-live="polite">{actualText()}</span>
        <Show when={warning()}>
          <span class="shrink-0 text-xs text-warning">与预期不符</span>
        </Show>
      </summary>
      <div class="collapse-content max-h-72 overflow-y-auto px-3 text-sm">
        <Show when={readError()}>
          <div class="flex items-center gap-2 py-2">
            <p class="text-error" role="alert">{readError()}</p>
            <button type="button" class="btn btn-ghost btn-xs" onClick={() => void refreshStatus()}>重试</button>
          </div>
        </Show>

        <Show when={status()?.expected}>
          {expected => (
            <div class="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="font-medium">{`监控预期 ${expected()}`}</span>
              <span class="text-xs text-base-content/65">{findTerminalType(expected())?.meaning}</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs ml-auto"
                disabled={disabled()}
                onClick={() => void perform(current => setTerminalExpectation(current.tab))}
              >
                停止监控
              </button>
            </div>
          )}
        </Show>

        <Show when={status()?.mismatch && status()} keyed>
          {current => (
            <div class="mb-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="btn btn-sm"
                disabled={disabled()}
                onClick={() => void perform(async ({ tab }) => {
                  await reloadTerminalTab(tab)
                  window.close()
                })}
              >
                刷新当前页
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                disabled={disabled()}
                onClick={() => void perform(async ({ tab, expected }) => {
                  if (current.dismissed) {
                    await clearTerminalNotice(tab.id)
                  }
                  else if (expected !== undefined) {
                    await dismissTerminalNotice(tab, expected)
                  }
                })}
              >
                {current.dismissed ? '恢复提醒' : '暂不提醒'}
              </button>
            </div>
          )}
        </Show>

        <form
          class="space-y-2 pt-1"
          onSubmit={(event) => {
            event.preventDefault()
            const value = expectedDraft()
            if (value !== undefined) {
              setSearching(false)
              void perform(current => setTerminalExpectation(current.tab, value))
            }
          }}
        >
          <label class="block text-xs font-medium" for="terminal-value">预期 T 值</label>
          <input
            ref={valueInput}
            id="terminal-value"
            type="search"
            class="input input-sm w-full"
            autocomplete="off"
            placeholder="输入数值，或搜索业务和含义"
            disabled={disabled()}
            onInput={(event) => {
              setDraft(event.currentTarget.value)
              setSearching(true)
            }}
          />
          <Show when={searching() && matches().length > 0}>
            <ul class="list max-h-32 overflow-y-auto rounded-box border border-base-300" aria-label="终端字典搜索结果">
              <For each={matches()}>
                {match => (
                  <li class="list-row block p-0">
                    <button
                      type="button"
                      class="flex w-full items-start gap-2 rounded-box px-2 py-1.5 text-left hover:bg-base-200 focus-visible:bg-base-200"
                      disabled={disabled()}
                      onClick={() => selectValue(match.value)}
                    >
                      <span class="data-type shrink-0 text-xs">{match.value}</span>
                      <span class="min-w-0">
                        <span class="block text-xs">{match.meaning}</span>
                        <span class="block text-xs text-base-content/65">{match.businessType}</span>
                      </span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <Show when={searching() && draft().trim() && expectedDraft() === undefined && matches().length === 0}>
            <p class="text-xs text-base-content/65">没有匹配的终端</p>
          </Show>
          <Show when={!searching() && findTerminalType(draft())}>
            {terminal => (
              <p class="text-xs text-base-content/65">
                {terminal().meaning}
                {' '}
                ·
                {' '}
                {terminal().businessType}
              </p>
            )}
          </Show>
          <button type="submit" class="btn btn-primary btn-sm" disabled={!status() || disabled() || expectedDraft() === undefined}>
            {status()?.expected === undefined ? '开始监控' : '更新监控'}
          </button>
        </form>

        <Show when={actionError()}>
          <p class="mt-2 text-error" role="alert">{actionError()}</p>
        </Show>
      </div>
    </details>
  )
}
