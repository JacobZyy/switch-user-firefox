import type { TerminalCommand, TerminalStatus } from '../../terminal/monitor'
import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { browser } from 'wxt/browser'
import { findTerminalType, parseTerminalValue, searchTerminalTypes } from '../../terminal/dictionary'
import { getTerminalTab, isTerminalCookieChange, readTerminalStatus, sendTerminalCommand, settingsKey, terminalNames } from '../../terminal/monitor'

interface TerminalMonitorProps {
  tabId?: number
  disabled: boolean
}

function TerminalDictionary(props: { selected: string, onPick: (value: string) => void, onClose: () => void }) {
  const [query, setQuery] = createSignal('')
  const matches = createMemo(() => searchTerminalTypes(query()))
  let search!: HTMLInputElement
  let list!: HTMLUListElement
  onMount(() => search.focus())

  return (
    <div
      id="terminal-dictionary"
      class="space-y-1 rounded-box border border-base-300 bg-base-200 p-2"
      onKeyDown={(event) => {
        if (event.isComposing)
          return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          props.onClose()
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const buttons = Array.from(list.querySelectorAll('button'))
          const index = buttons.findIndex(button => button === document.activeElement)
          if (event.key === 'ArrowUp' && index <= 0)
            search.focus()
          else
            buttons[Math.min(buttons.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))]?.focus()
        }
      }}
    >
      <input
        ref={search}
        class="input input-sm w-full"
        type="search"
        aria-label="搜索终端字典"
        placeholder="搜索编号、业务或终端名称"
        autocomplete="off"
        onInput={event => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (!event.isComposing && event.key === 'Enter' && matches()[0]) {
            event.preventDefault()
            props.onPick(matches()[0]!.value)
          }
        }}
      />
      <ul ref={list} class="max-h-24 overflow-y-auto" aria-label="终端字典">
        <For each={matches()} fallback={<li class="px-2 py-1.5 text-xs text-base-content/65">没有匹配的终端</li>}>
          {item => (
            <li>
              <button
                type="button"
                class="flex w-full items-baseline gap-2 rounded-field px-1.5 py-1 text-left text-xs hover:bg-base-300 focus-visible:bg-base-300"
                aria-pressed={props.selected === item.value}
                onClick={() => props.onPick(item.value)}
              >
                <span class="data-type w-9 shrink-0 font-semibold text-primary">{item.value}</span>
                <span class="min-w-0 flex-1">
                  {item.meaning}
                  <Show when={item.businessType !== '无' && item.businessType !== item.meaning}>
                    <span class="ml-1.5 text-base-content/60">{item.businessType}</span>
                  </Show>
                </span>
                <Show when={props.selected === item.value}><span aria-hidden="true" class="icon-[lucide--check] shrink-0 text-primary" /></Show>
              </button>
            </li>
          )}
        </For>
      </ul>
    </div>
  )
}

export default function TerminalMonitor(props: TerminalMonitorProps) {
  const [status, setStatus] = createSignal<TerminalStatus>()
  const [unsupportedTab, setUnsupportedTab] = createSignal(false)
  const unavailable = () => props.tabId === undefined || unsupportedTab()
  const [draft, setDraft] = createSignal('')
  const [dictionaryOpen, setDictionaryOpen] = createSignal(false)
  const [pending, setPending] = createSignal(false)
  const [readError, setReadError] = createSignal('')
  const [actionError, setActionError] = createSignal('')
  const [notice, setNotice] = createSignal('')
  let valueInput!: HTMLInputElement
  let dictionaryButton!: HTMLButtonElement
  let readVersion = 0
  const value = createMemo(() => parseTerminalValue(draft()))
  const disabled = () => props.disabled || pending() || (!unavailable() && !status())
  const holding = () => Boolean(status()?.hold)
  const sharedOrigin = () => {
    const current = status()
    return current?.hold && current.hold.origin !== current.tab.url.origin ? current.hold.origin : undefined
  }
  const readings = createMemo(() => {
    if (unavailable())
      return '仅转转页可用'
    const current = status()
    if (!current)
      return readError() ? '读取失败' : '读取中…'
    return terminalNames.map((name) => {
      const values = new Set(current.cookies.filter(cookie => cookie.name === name).map(cookie => cookie.value))
      return `${name}=${[...values].join('/') || '未设置'}`
    }).join(' · ')
  })

  async function refreshStatus(): Promise<void> {
    if (props.tabId === undefined)
      return
    const version = ++readVersion
    try {
      const tab = await getTerminalTab(props.tabId)
      if (version !== readVersion)
        return
      setUnsupportedTab(!tab)
      if (!tab) {
        setStatus()
        setReadError('')
        setNotice('')
        return
      }
      const next = await readTerminalStatus(tab)
      if (version !== readVersion)
        return
      const old = status()
      if (old?.tab.url.origin !== tab.url.origin || old.tab.storeId !== tab.storeId) {
        setDraft(next.suggested ?? next.cookies[0]?.value ?? '')
        setNotice('')
        setActionError('')
        setDictionaryOpen(false)
      }
      else if (old.suggested !== next.suggested && draft() === old.suggested) {
        setDraft(next.suggested ?? '')
      }
      setStatus(next)
      setReadError('')
    }
    catch (error) {
      if (version === readVersion) {
        setUnsupportedTab(false)
        setStatus()
        setReadError(error instanceof Error ? error.message : '读取 T 值失败')
      }
    }
  }

  function requireTerminalPage(): boolean {
    if (!unavailable())
      return true
    setActionError('请在 zhuanzhuan.com 页面操作 T 值')
    return false
  }

  async function perform(command: TerminalCommand): Promise<void> {
    const current = status()
    if (!current || disabled())
      return
    setPending(true)
    setDictionaryOpen(false)
    setActionError('')
    try {
      await sendTerminalCommand(current.tab, command)
      if (command.action === 'apply')
        setNotice(`已应用 ${command.value}`)
      else if (command.action === 'release')
        setNotice('已停止保持，后续 T 值由网页决定')
      else
        setNotice('')
    }
    catch (error) {
      setActionError(error instanceof Error ? error.message : 'T 值操作失败')
    }
    finally {
      await refreshStatus()
      setPending(false)
    }
  }

  const applyDisabled = () => disabled() || (!unavailable() && !value())

  function apply(hold: boolean): void {
    const target = value()
    if (requireTerminalPage() && target)
      void perform({ action: 'apply', value: target, hold })
  }

  onMount(() => {
    if (props.tabId === undefined)
      return
    const onCookieChange: Parameters<typeof browser.cookies.onChanged.addListener>[0] = (change) => {
      if (status()?.tab.storeId === change.cookie.storeId && isTerminalCookieChange(change))
        void refreshStatus()
    }
    const onStorageChange: Parameters<typeof browser.storage.onChanged.addListener>[0] = (changes, area) => {
      const tab = status()?.tab
      if (tab && area === 'local' && settingsKey(tab.storeId) in changes)
        void refreshStatus()
    }
    const onTabUpdate: Parameters<typeof browser.tabs.onUpdated.addListener>[0] = (tabId, change) => {
      if (tabId === props.tabId && (change.url || change.status === 'complete'))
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
    <details class="collapse collapse-arrow shrink-0 rounded-none border-b border-base-300 bg-base-100">
      <summary class="collapse-title flex min-h-0 items-center gap-2 py-2 pr-9 pl-3 text-sm">
        <span class="shrink-0 font-medium">页面 Cookie T 值</span>
        <span class="data-type truncate text-xs text-base-content/65" title={readings()}>{readings()}</span>
        <Show when={holding()}>
          <span class="ml-auto shrink-0 text-xs text-primary">{`正在保持 ${status()?.hold?.value}`}</span>
        </Show>
      </summary>
      <div class="collapse-content max-h-80 space-y-2 overflow-y-auto px-3 text-sm">
        <Show when={readError()}>
          <div class="flex items-center gap-2">
            <span role="alert" class="text-error">{readError()}</span>
            <button type="button" class="btn btn-ghost btn-xs" onClick={() => void refreshStatus()}>重试</button>
          </div>
        </Show>
        <div class="space-y-1">
          <label for="terminal-value" class="text-xs font-medium">待应用 T 值</label>
          <Show when={status()?.suggested}>
            <span class="ml-2 text-xs text-base-content/65">{`上次保存的建议值 ${status()?.suggested}`}</span>
          </Show>
          <div class="flex gap-2">
            <input
              ref={valueInput}
              id="terminal-value"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              class="input input-sm data-type min-w-0 flex-1"
              placeholder="输入数字"
              value={draft()}
              disabled={disabled()}
              onInput={(event) => {
                setDraft(event.currentTarget.value)
                setActionError('')
              }}
            />
            <button
              type="button"
              ref={dictionaryButton}
              class="btn btn-soft btn-sm"
              aria-expanded={dictionaryOpen()}
              aria-controls="terminal-dictionary"
              disabled={disabled()}
              onClick={() => setDictionaryOpen(!dictionaryOpen())}
            >
              <span class="icon-[lucide--search]" aria-hidden="true" />
              查字典
            </button>
          </div>
          <Show when={draft().trim()}>
            <div class="text-xs text-base-content/65">{value() ? findTerminalType(value()!)?.meaning ?? '自定义 T 值' : '请输入数字 T 值'}</div>
          </Show>
        </div>
        <Show when={dictionaryOpen()}>
          <TerminalDictionary
            selected={draft()}
            onClose={() => {
              setDictionaryOpen(false)
              dictionaryButton.focus()
            }}
            onPick={(picked) => {
              setDraft(picked)
              setActionError('')
              setDictionaryOpen(false)
              valueInput.focus()
            }}
          />
        </Show>
        <Show when={sharedOrigin()}>
          {origin => (
            <p class="text-xs break-all text-base-content/65">
              {`共享保持来自 ${origin()}。在此停止也会停止来源页及其他共享页面的这项保持。`}
            </p>
          )}
        </Show>
        <div class="flex items-center justify-between gap-2">
          <Show
            when={holding()}
            fallback={(
              <>
                <button type="button" class="btn btn-soft btn-sm" disabled={applyDisabled()} onClick={() => apply(false)}>应用一次</button>
                <button type="button" class="btn btn-primary btn-sm" disabled={applyDisabled()} onClick={() => apply(true)}>应用并保持</button>
              </>
            )}
          >
            <span class="text-xs text-base-content/65">更换 T 值前请先停止保持</span>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              disabled={disabled()}
              onClick={() => {
                if (requireTerminalPage())
                  void perform({ action: 'release' })
              }}
            >
              停止保持
            </button>
          </Show>
        </div>
        <div class="flex items-center justify-end gap-2 text-xs">
          <Show when={notice()}>
            <span role="status" class="text-success">{notice()}</span>
          </Show>
          <button
            type="button"
            class="btn btn-ghost btn-xs ml-auto"
            disabled={disabled()}
            onClick={() => {
              if (requireTerminalPage())
                void perform({ action: 'reload' })
            }}
          >
            刷新当前页
          </button>
        </div>
        <Show when={actionError()}><p role="alert" class="text-xs text-error">{actionError()}</p></Show>
      </div>
    </details>
  )
}
