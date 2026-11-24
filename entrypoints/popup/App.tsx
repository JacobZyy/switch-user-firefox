import type { Account, PopupSnapshot } from './login-core'

import { createMemo, createSignal, For, onMount, Show } from 'solid-js'
import {
  addAccounts,
  clearSession,
  deleteAccount,
  exportAccounts,
  importAccounts,
  initializePopup,
  openAddPage,
  restoreExternalSession,
  switchAccount,
} from './login-core'
import TerminalMonitor from './TerminalMonitor'

export type AppSurface = 'add' | 'popup'

interface AppProps {
  surface: AppSurface
  targetTabId?: number
}

type SupportedSnapshot = Extract<PopupSnapshot, { supported: true }>

interface Notice {
  kind: 'success' | 'warning'
  message: string
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试'
}

function nicknameOf(account: Account): string | undefined {
  return account.nickname?.trim() || undefined
}

function accountName(account: Account): string {
  return nicknameOf(account) ?? account.uid
}

export default function App(props: AppProps) {
  const [loading, setLoading] = createSignal(true)
  const [snapshot, setSnapshot] = createSignal<SupportedSnapshot>()
  const [unsupportedReason, setUnsupportedReason] = createSignal<string>()
  const [error, setError] = createSignal<string>()
  const [notice, setNotice] = createSignal<Notice>()
  const [pending, setPending] = createSignal<string>()
  const [query, setQuery] = createSignal('')
  const [uidInput, setUidInput] = createSignal('')
  const [nickname, setNickname] = createSignal('')
  const [resident, setResident] = createSignal(false)
  let filterInputElement!: HTMLInputElement
  let uidInputElement!: HTMLTextAreaElement
  let nicknameInputElement!: HTMLInputElement
  let importInputElement!: HTMLInputElement
  let noticeTimer: number | undefined

  const targetTabId = () => props.surface === 'add' ? props.targetTabId : undefined
  const hasResident = createMemo(() => snapshot()?.accounts.some(account => account.resident) ?? false)
  const isBatchInput = createMemo(() => /[,，\n]/.test(uidInput()))
  const controlsLocked = createMemo(() => pending() !== undefined)
  const filteredAccounts = createMemo(() => {
    const accounts = snapshot()?.accounts ?? []
    const normalizedQuery = query().trim().toLocaleLowerCase()
    if (!normalizedQuery)
      return accounts

    return accounts.filter((account) => {
      return account.uid.toLocaleLowerCase().includes(normalizedQuery)
        || nicknameOf(account)?.toLocaleLowerCase().includes(normalizedQuery)
    })
  })

  function showNotice(nextNotice: Notice): void {
    if (noticeTimer !== undefined)
      window.clearTimeout(noticeTimer)
    setNotice(nextNotice)
    noticeTimer = window.setTimeout(setNotice, 2600)
  }

  async function refreshSnapshot(currentTargetTabId: number | undefined): Promise<void> {
    const next = await initializePopup(currentTargetTabId)
    if (next.supported) {
      setSnapshot(next)
      setUnsupportedReason()
      if (next.expiredSessionCleared) {
        showNotice({
          kind: 'warning',
          message: '过期登录已清除',
        })
      }
      return
    }

    setSnapshot()
    setUnsupportedReason(next.reason)
  }

  async function initialize(): Promise<void> {
    const currentTargetTabId = targetTabId()
    setLoading(true)
    setError()
    if (props.surface === 'add' && currentTargetTabId === undefined) {
      setSnapshot()
      setUnsupportedReason('目标转转页面无效，请从 popup 重新打开添加账号。')
      setLoading(false)
      return
    }

    try {
      await refreshSnapshot(currentTargetTabId)
    }
    catch (caught) {
      setError(messageFrom(caught))
    }
    finally {
      setLoading(false)
      if (props.surface === 'add' && snapshot())
        queueMicrotask(() => uidInputElement.focus())
    }
  }

  async function perform<T>(
    key: string,
    run: () => Promise<T>,
    onSuccess: (result: T) => void,
  ): Promise<void> {
    if (controlsLocked())
      return

    setPending(key)
    setError()
    try {
      onSuccess(await run())
    }
    catch (caught) {
      setError(messageFrom(caught))
    }
    finally {
      setPending()
    }
  }

  async function handleOpenAddPage(): Promise<void> {
    const currentSnapshot = snapshot()
    if (!currentSnapshot)
      return

    await perform(
      'open-add',
      () => openAddPage(currentSnapshot.targetTabId),
      () => window.close(),
    )
  }

  async function handleAdd(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    const currentTargetTabId = targetTabId()
    const input = {
      uidInput: uidInput(),
      nickname: nickname(),
      resident: resident(),
    }

    await perform(
      'add',
      async () => {
        const result = await addAccounts(input, currentTargetTabId)
        await refreshSnapshot(currentTargetTabId)
        return result
      },
      (result) => {
        setUidInput('')
        setNickname('')
        setResident(false)
        nicknameInputElement.value = ''

        const added = result.added.length
        showNotice({
          kind: added > 0 ? 'success' : 'warning',
          message: result.failed > 0
            ? `已添加 ${added} 个，${result.failed} 个失败`
            : `已添加 ${added} 个账号`,
        })
        if (added > 0 && result.failed === 0) {
          window.close()
          return
        }

        queueMicrotask(() => uidInputElement.focus())
      },
    )
  }

  async function handleSwitch(account: Account): Promise<void> {
    await perform(
      `switch:${account.uid}`,
      () => switchAccount(account.uid),
      () => {
        showNotice({ kind: 'success', message: `正在切换到 ${accountName(account)}` })
        window.setTimeout(() => window.close(), 450)
      },
    )
  }

  async function handleDelete(account: Account): Promise<void> {
    const currentTargetTabId = targetTabId()
    await perform(
      `delete:${account.uid}`,
      async () => {
        await deleteAccount(account.uid)
        await refreshSnapshot(currentTargetTabId)
      },
      () => showNotice({ kind: 'success', message: `${accountName(account)} 已删除` }),
    )
  }

  async function handleCopy(
    account: Account,
    kind: 'nickname' | 'UID',
    value: string,
  ): Promise<void> {
    await perform(
      `copy:${kind}:${account.uid}`,
      () => navigator.clipboard.writeText(value),
      () => showNotice({ kind: 'success', message: `${kind} 已复制` }),
    )
  }

  async function handleClear(): Promise<void> {
    const currentTargetTabId = targetTabId()
    await perform(
      'clear',
      async () => {
        await clearSession(currentTargetTabId)
        await refreshSnapshot(currentTargetTabId)
      },
      () => showNotice({ kind: 'success', message: '登录状态已清除' }),
    )
  }

  async function handleRestore(): Promise<void> {
    const currentTargetTabId = targetTabId()
    await perform(
      'restore',
      async () => {
        await restoreExternalSession(currentTargetTabId)
        await refreshSnapshot(currentTargetTabId)
      },
      () => showNotice({ kind: 'success', message: '原账号已恢复' }),
    )
  }

  async function handleImport(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file)
      return
    const currentTargetTabId = targetTabId()

    await perform(
      'import',
      async () => {
        const importedCount = await importAccounts(await file.text(), currentTargetTabId)
        await refreshSnapshot(currentTargetTabId)
        return importedCount
      },
      importedCount => showNotice({
        kind: importedCount > 0 ? 'success' : 'warning',
        message: importedCount > 0 ? `已导入 ${importedCount} 个账号` : '没有新账号',
      }),
    )
    input.value = ''
  }

  async function handleExport(): Promise<void> {
    await perform(
      'export',
      async () => {
        const url = URL.createObjectURL(new Blob([await exportAccounts()], { type: 'application/json' }))
        try {
          const anchor = document.createElement('a')
          anchor.href = url
          anchor.download = `switch-user-accounts-${new Date().toISOString().slice(0, 10)}.json`
          anchor.click()
        }
        finally {
          URL.revokeObjectURL(url)
        }
      },
      () => showNotice({ kind: 'success', message: '账号已导出' }),
    )
  }

  function clearFilter(): void {
    setQuery('')
    filterInputElement.value = ''
    filterInputElement.focus()
  }

  onMount(() => void initialize())

  return (
    <main
      class="bg-base-200 text-base-content"
      classList={{
        'flex max-h-[580px] min-h-[260px] w-[360px] flex-col overflow-hidden': props.surface === 'popup',
        'min-h-screen w-full px-4 py-8 sm:px-6': props.surface === 'add',
      }}
    >
      <Show
        when={props.surface === 'add'}
        fallback={(
          <>
            <header class="flex items-center justify-between gap-3 border-b border-base-300 px-4 py-3">
              <h1 class="text-lg font-semibold">账号</h1>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                disabled={loading() || unsupportedReason() !== undefined || controlsLocked()}
                onClick={() => void handleOpenAddPage()}
              >
                <Show when={pending() === 'open-add'}>
                  <span class="loading loading-spinner loading-xs" aria-hidden="true" />
                </Show>
                添加账号
              </button>
            </header>

            <Show when={error()}>
              <div class="px-3 pt-3">
                <div role="alert" class="alert alert-error alert-soft py-2 text-sm">
                  <span>{error()}</span>
                </div>
              </div>
            </Show>

            <Show when={loading()}>
              <section class="flex flex-1 items-center justify-center gap-3 px-4 py-12" aria-live="polite">
                <span class="loading loading-spinner loading-md" aria-hidden="true" />
                <span class="text-sm text-base-content/60">读取账号…</span>
              </section>
            </Show>

            <Show when={!loading() && unsupportedReason()}>
              <section class="flex flex-1 items-center px-3 py-5">
                <div role="alert" class="alert alert-info alert-soft text-sm">
                  <span>{unsupportedReason()}</span>
                </div>
              </section>
            </Show>

            <Show when={!loading() && !unsupportedReason() && snapshot()} keyed>
              {state => (
                <>
                  <div class="border-b border-base-300 p-3">
                    <label class="input input-sm flex w-full items-center gap-2 bg-base-100">
                      <span class="text-base-content/45" aria-hidden="true">⌕</span>
                      <input
                        ref={filterInputElement}
                        type="search"
                        class="min-w-0 grow"
                        placeholder="筛选 UID 或 nickname"
                        aria-label="按 UID 或 nickname 筛选"
                        onInput={event => setQuery(event.currentTarget.value)}
                      />
                    </label>
                  </div>

                  <TerminalMonitor tabId={state.targetTabId} disabled={controlsLocked()} />

                  <section class="min-h-0 flex-1 overflow-y-auto p-3" aria-label="账号列表">
                    <Show
                      when={state.accounts.length > 0}
                      fallback={(
                        <div class="flex min-h-44 flex-col items-center justify-center text-center">
                          <p class="font-medium">暂无账号</p>
                          <button type="button" class="btn btn-sm mt-3" onClick={() => void handleOpenAddPage()}>
                            添加账号
                          </button>
                        </div>
                      )}
                    >
                      <Show
                        when={filteredAccounts().length > 0}
                        fallback={(
                          <div class="flex min-h-44 flex-col items-center justify-center text-center">
                            <p class="font-medium">没有匹配账号</p>
                            <button type="button" class="btn btn-ghost btn-sm mt-2" onClick={clearFilter}>清除筛选</button>
                          </div>
                        )}
                      >
                        <ul class="list gap-2">
                          <For each={filteredAccounts()}>
                            {(account) => {
                              const accountNickname = () => nicknameOf(account)
                              const isCurrent = () => state.currentUid === account.uid
                              const switchPending = () => pending() === `switch:${account.uid}`

                              return (
                                <li
                                  class="list-row isolate grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-2 rounded-box border border-base-300 bg-base-100 p-2"
                                  classList={{ 'border-primary': isCurrent() }}
                                >
                                  <button
                                    type="button"
                                    class="absolute inset-0 z-0 cursor-pointer rounded-box bg-transparent transition-colors hover:bg-base-200 disabled:cursor-not-allowed motion-reduce:transition-none"
                                    disabled={controlsLocked()}
                                    aria-busy={switchPending() ? 'true' : undefined}
                                    aria-current={isCurrent() ? 'true' : undefined}
                                    aria-label={`${isCurrent() ? '刷新' : '切换到'} ${accountName(account)}`}
                                    onClick={() => void handleSwitch(account)}
                                  />

                                  <div class="pointer-events-none relative z-10 col-start-1">
                                    <Show
                                      when={account.portrait}
                                      fallback={(
                                        <div class="avatar avatar-placeholder" aria-hidden="true">
                                          <div class="w-10 rounded-full bg-base-300 text-base-content/55">
                                            <span class="icon-[lucide--user-round] text-lg" />
                                          </div>
                                        </div>
                                      )}
                                    >
                                      <div class="avatar">
                                        <div class="w-10 rounded-full bg-base-300">
                                          <img src={account.portrait} alt="" referrerPolicy="no-referrer" />
                                        </div>
                                      </div>
                                    </Show>
                                    <Show when={switchPending()}>
                                      <span class="absolute inset-0 flex items-center justify-center rounded-full bg-base-100/70">
                                        <span class="loading loading-spinner loading-xs" aria-hidden="true" />
                                      </span>
                                    </Show>
                                    <Show when={isCurrent() && !switchPending()}>
                                      <span
                                        class="status status-primary status-sm absolute right-0 bottom-0 ring-2 ring-base-100"
                                        aria-hidden="true"
                                      />
                                    </Show>
                                  </div>

                                  <div class="pointer-events-none relative z-10 col-start-2 min-w-0">
                                    <div class="flex min-w-0 items-center gap-2 py-1">
                                      <span class="w-14 shrink-0 text-[10px] text-base-content/45">nickname</span>
                                      <span class="min-w-0 flex-1 truncate text-sm font-medium">{accountNickname() ?? '未记录'}</span>
                                      <Show when={accountNickname()} fallback={<span class="size-6 shrink-0" />}>
                                        <button
                                          type="button"
                                          class="btn btn-ghost btn-square btn-xs pointer-events-auto shrink-0 text-base-content/55"
                                          disabled={controlsLocked()}
                                          aria-label={`复制 nickname ${accountNickname()}`}
                                          title="复制 nickname"
                                          onClick={() => {
                                            const value = accountNickname()
                                            if (value)
                                              void handleCopy(account, 'nickname', value)
                                          }}
                                        >
                                          <span class="icon-[lucide--copy] text-base" aria-hidden="true" />
                                        </button>
                                      </Show>
                                    </div>

                                    <div class="flex min-w-0 items-center gap-2 py-1">
                                      <span class="w-14 shrink-0 text-[10px] text-base-content/45">UID</span>
                                      <span class="data-type min-w-0 flex-1 truncate text-xs">{account.uid}</span>
                                      <button
                                        type="button"
                                        class="btn btn-ghost btn-square btn-xs pointer-events-auto shrink-0 text-base-content/55"
                                        disabled={controlsLocked()}
                                        aria-label={`复制 UID ${account.uid}`}
                                        title="复制 UID"
                                        onClick={() => void handleCopy(account, 'UID', account.uid)}
                                      >
                                        <span class="icon-[lucide--copy] text-base" aria-hidden="true" />
                                      </button>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    class="btn btn-ghost btn-square btn-xs relative z-10 col-start-3 text-error"
                                    disabled={controlsLocked()}
                                    aria-label={`删除 ${accountName(account)}`}
                                    title="删除账号"
                                    onClick={() => void handleDelete(account)}
                                  >
                                    <span class="icon-[lucide--trash-2] text-base" aria-hidden="true" />
                                  </button>
                                </li>
                              )
                            }}
                          </For>
                        </ul>
                      </Show>
                    </Show>
                  </section>
                </>
              )}
            </Show>

            <Show when={!loading() && !unsupportedReason() && !snapshot()}>
              <section class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <p class="text-sm text-base-content/60">无法读取账号</p>
                <button type="button" class="btn btn-sm" onClick={() => void initialize()}>重试</button>
              </section>
            </Show>
          </>
        )}
      >
        <div class="mx-auto flex w-full max-w-xl flex-col gap-4">
          <header>
            <h1 class="text-2xl font-semibold">添加账号</h1>
          </header>

          <Show when={error()}>
            <div role="alert" class="alert alert-error alert-soft text-sm">
              <span>{error()}</span>
            </div>
          </Show>

          <Show when={loading()}>
            <section class="flex min-h-64 items-center justify-center gap-3" aria-live="polite">
              <span class="loading loading-spinner loading-md" aria-hidden="true" />
              <span class="text-sm text-base-content/60">读取账号…</span>
            </section>
          </Show>

          <Show when={!loading() && unsupportedReason()}>
            <div role="alert" class="alert alert-info alert-soft text-sm">
              <span>{unsupportedReason()}</span>
            </div>
          </Show>

          <Show when={!loading() && !unsupportedReason() && snapshot()} keyed>
            {state => (
              <>
                <form class="card card-border bg-base-100" onSubmit={event => void handleAdd(event)}>
                  <div class="card-body gap-4">
                    <fieldset class="fieldset p-0">
                      <legend class="fieldset-legend">
                        <label for="uid-input">UID</label>
                      </legend>
                      <textarea
                        ref={uidInputElement}
                        id="uid-input"
                        class="textarea data-type h-28 w-full bg-base-200 text-sm"
                        placeholder={'10001, 10002\n10003'}
                        value={uidInput()}
                        disabled={controlsLocked()}
                        onInput={event => setUidInput(event.currentTarget.value)}
                      />
                      <p class="label">多个 UID 用逗号或换行分隔</p>
                    </fieldset>

                    <div class="flex items-center gap-3 text-xs text-base-content/45" aria-hidden="true">
                      <span class="h-px flex-1 bg-base-300" />
                      或
                      <span class="h-px flex-1 bg-base-300" />
                    </div>

                    <fieldset class="fieldset p-0">
                      <legend class="fieldset-legend">
                        <label for="nickname-input">nickname</label>
                      </legend>
                      <input
                        ref={nicknameInputElement}
                        id="nickname-input"
                        type="text"
                        class="input w-full bg-base-200"
                        placeholder="输入账号 nickname"
                        disabled={controlsLocked() || isBatchInput()}
                        onInput={event => setNickname(event.currentTarget.value)}
                      />
                    </fieldset>

                    <label class="label cursor-pointer justify-start gap-3">
                      <input
                        type="checkbox"
                        class="checkbox checkbox-sm"
                        checked={resident()}
                        disabled={controlsLocked() || hasResident() || isBatchInput()}
                        onChange={event => setResident(event.currentTarget.checked)}
                      />
                      <span>常驻账号（保留 7 天）</span>
                    </label>

                    <Show when={hasResident()}>
                      <p class="text-xs text-warning">已有常驻账号</p>
                    </Show>
                    <Show when={isBatchInput()}>
                      <p class="text-xs text-base-content/55">批量添加按普通账号保存</p>
                    </Show>

                    <div class="card-actions justify-end">
                      <button type="submit" class="btn btn-primary" disabled={controlsLocked()}>
                        <Show when={pending() === 'add'}>
                          <span class="loading loading-spinner loading-xs" aria-hidden="true" />
                        </Show>
                        保存账号
                      </button>
                    </div>
                  </div>
                </form>

                <details class="rounded-box border border-base-300 bg-base-100">
                  <summary class="cursor-pointer px-4 py-3 text-sm text-base-content/65">更多操作</summary>
                  <div class="flex flex-wrap gap-2 border-t border-base-300 p-3">
                    <input
                      ref={importInputElement}
                      type="file"
                      class="hidden"
                      accept="application/json,.json"
                      onChange={event => void handleImport(event)}
                    />
                    <button type="button" class="btn btn-sm" disabled={controlsLocked()} onClick={() => importInputElement.click()}>
                      导入
                    </button>
                    <button type="button" class="btn btn-sm" disabled={controlsLocked() || state.accounts.length === 0} onClick={() => void handleExport()}>
                      导出
                    </button>
                    <button type="button" class="btn btn-sm" disabled={controlsLocked() || state.currentUid === null} onClick={() => void handleClear()}>
                      清除登录
                    </button>
                    <Show when={state.externalSession}>
                      <button type="button" class="btn btn-sm" disabled={controlsLocked()} onClick={() => void handleRestore()}>
                        恢复原账号
                      </button>
                    </Show>
                  </div>
                </details>
              </>
            )}
          </Show>

          <Show when={!loading() && !unsupportedReason() && !snapshot()}>
            <section class="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
              <p class="text-sm text-base-content/60">无法读取账号</p>
              <button type="button" class="btn btn-sm" onClick={() => void initialize()}>重试</button>
            </section>
          </Show>
        </div>
      </Show>

      <Show when={notice()} keyed>
        {currentNotice => (
          <div class="toast toast-center toast-bottom z-50 pb-3" aria-live="polite">
            <div
              class="alert py-2 text-sm shadow-lg"
              classList={{
                'alert-success': currentNotice.kind === 'success',
                'alert-warning': currentNotice.kind === 'warning',
              }}
            >
              <span>{currentNotice.message}</span>
            </div>
          </div>
        )}
      </Show>
    </main>
  )
}
