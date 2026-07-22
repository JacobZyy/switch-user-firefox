import type { Account, PopupSnapshot } from './login-core'

import { createMemo, createSignal, For, onMount, Show } from 'solid-js'
import {
  addAccounts,
  clearSession,
  deleteAccount,
  exportAccounts,
  importAccounts,
  initializePopup,
  restoreExternalSession,
  switchAccount,
} from './login-core'

type SupportedSnapshot = Extract<PopupSnapshot, { supported: true }>
interface Notice {
  kind: 'success' | 'warning'
  message: string
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试'
}

function accountName(account: Account): string {
  return account.nickname?.trim() || `用户 ${account.uid}`
}

function accountInitials(account: Account): string {
  const nickname = account.nickname?.trim()
  return nickname ? nickname.slice(0, 2).toUpperCase() : account.uid.slice(-2)
}

function expiryLabel(account: Account): string {
  if (account.expiresAt <= Date.now())
    return '已过期 · 点击可刷新登录'
  return `保留至 ${dateFormatter.format(account.expiresAt)}`
}

export default function App() {
  const [loading, setLoading] = createSignal(true)
  const [snapshot, setSnapshot] = createSignal<SupportedSnapshot>()
  const [unsupportedReason, setUnsupportedReason] = createSignal<string>()
  const [error, setError] = createSignal<string>()
  const [notice, setNotice] = createSignal<Notice>()
  const [pending, setPending] = createSignal<string>()
  const [adding, setAdding] = createSignal(false)
  const [uidInput, setUidInput] = createSignal('')
  const [nickname, setNickname] = createSignal('')
  const [resident, setResident] = createSignal(false)
  let headerAddButton!: HTMLButtonElement
  let uidInputElement!: HTMLTextAreaElement
  let importInput!: HTMLInputElement
  let addTrigger: HTMLElement | undefined
  let noticeTimer: number | undefined

  const activeIdentityLabel = createMemo(() => {
    const currentSnapshot = snapshot()
    if (!currentSnapshot?.currentUid)
      return '未登录'

    const activeAccount = currentSnapshot.accounts.find(account => account.uid === currentSnapshot.currentUid)
    return activeAccount ? accountName(activeAccount) : currentSnapshot.currentUid
  })
  const hasResident = createMemo(() => snapshot()?.accounts.some(account => account.resident) ?? false)
  const isBatchInput = createMemo(() => /[,，\n]/.test(uidInput()))
  const controlsLocked = createMemo(() => pending() !== undefined)

  function showNotice(nextNotice: Notice): void {
    if (noticeTimer !== undefined)
      window.clearTimeout(noticeTimer)
    setNotice(nextNotice)
    noticeTimer = window.setTimeout(setNotice, 2600)
  }

  function openAddForm(trigger: HTMLElement): void {
    addTrigger = trigger
    setAdding(true)
    queueMicrotask(() => uidInputElement.focus())
  }

  function closeAddForm(): void {
    setAdding(false)
    queueMicrotask(() => {
      const target = addTrigger?.isConnected ? addTrigger : headerAddButton
      target.focus()
    })
  }

  async function refreshSnapshot(): Promise<void> {
    const next = await initializePopup()
    if (next.supported) {
      setSnapshot(next)
      setUnsupportedReason()
      if (next.expiredSessionCleared) {
        showNotice({
          kind: 'warning',
          message: '当前托管账号已过期，登录状态已清除',
        })
      }
      return
    }

    setSnapshot()
    setUnsupportedReason(next.reason)
  }

  async function initialize(): Promise<void> {
    setLoading(true)
    setError()
    try {
      await refreshSnapshot()
    }
    catch (caught) {
      setError(messageFrom(caught))
    }
    finally {
      setLoading(false)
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

  function closeSoon(): void {
    window.setTimeout(() => window.close(), 450)
  }

  async function handleAdd(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    const input = {
      uidInput: uidInput(),
      nickname: nickname(),
      resident: resident(),
    }
    await perform(
      'add',
      async () => {
        const result = await addAccounts(input)
        await refreshSnapshot()
        return result
      },
      (result) => {
        setUidInput('')
        setNickname('')
        setResident(false)
        closeAddForm()

        const added = result.added.length
        showNotice({
          kind: added > 0 ? 'success' : 'warning',
          message: result.failed > 0
            ? `已添加 ${added} 个，${result.failed} 个失败`
            : `已添加 ${added} 个账号`,
        })
      },
    )
  }

  async function handleSwitch(uid: string): Promise<void> {
    await perform(
      `switch:${uid}`,
      () => switchAccount(uid),
      (account) => {
        showNotice({ kind: 'success', message: `正在切换到 ${accountName(account)}` })
        closeSoon()
      },
    )
  }

  async function handleDelete(uid: string): Promise<void> {
    await perform(
      `delete:${uid}`,
      async () => {
        await deleteAccount(uid)
        await refreshSnapshot()
      },
      () => showNotice({ kind: 'success', message: '账号已从列表删除' }),
    )
  }

  async function handleCopy(uid: string): Promise<void> {
    await perform(
      `copy:${uid}`,
      () => navigator.clipboard.writeText(uid),
      () => showNotice({ kind: 'success', message: `UID ${uid} 已复制` }),
    )
  }

  async function handleClear(): Promise<void> {
    await perform(
      'clear',
      clearSession,
      () => {
        showNotice({ kind: 'success', message: '登录状态已清除' })
        closeSoon()
      },
    )
  }

  async function handleRestore(): Promise<void> {
    await perform(
      'restore',
      restoreExternalSession,
      () => {
        showNotice({ kind: 'success', message: '正在恢复原账号' })
        closeSoon()
      },
    )
  }

  async function handleImport(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file)
      return

    await perform(
      'import',
      async () => {
        const importedCount = await importAccounts(await file.text())
        await refreshSnapshot()
        return importedCount
      },
      importedCount => showNotice({
        kind: importedCount > 0 ? 'success' : 'warning',
        message: importedCount > 0 ? `已导入 ${importedCount} 个账号` : '没有新的账号可导入',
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
      () => showNotice({ kind: 'success', message: '账号列表已导出，不包含登录凭据' }),
    )
  }

  onMount(() => void initialize())

  return (
    <main class="popup-shell flex max-h-[580px] min-h-[280px] w-[360px] flex-col overflow-hidden bg-base-100 text-base-content">
      <header class="border-t-4 border-primary bg-base-100 px-5 pb-4 pt-4">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="text-[10px] font-bold tracking-[0.2em] text-base-content/55">QA IDENTITY RELAY</p>
            <h1 class="display-type mt-1 text-2xl font-bold leading-none tracking-tight">Switchboard</h1>
          </div>
          <button
            ref={headerAddButton}
            type="button"
            class="btn btn-sm btn-neutral"
            disabled={loading() || unsupportedReason() !== undefined || controlsLocked()}
            aria-expanded={adding()}
            aria-controls="add-account-form"
            onClick={(event) => {
              if (adding())
                closeAddForm()
              else
                openAddForm(event.currentTarget)
            }}
          >
            <span aria-hidden="true">＋</span>
            添加
          </button>
        </div>

        <div class="mt-3 flex items-center gap-2 text-xs text-base-content/60">
          <span class="status-dot" classList={{ 'status-dot-live': Boolean(snapshot()?.currentUid) }} aria-hidden="true" />
          <span class="data-type min-w-0 truncate">{snapshot()?.hostname ?? '等待目标页面'}</span>
          <span aria-hidden="true">·</span>
          <span class="min-w-0 truncate">{activeIdentityLabel()}</span>
        </div>
      </header>

      <Show when={error()}>
        <div class="px-4 pb-2">
          <div role="alert" class="alert alert-error alert-soft py-2 text-sm">
            <span>{error()}</span>
          </div>
        </div>
      </Show>

      <Show when={loading()}>
        <section class="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12" aria-live="polite">
          <span class="loading loading-ring loading-lg text-primary" aria-hidden="true" />
          <p class="text-sm text-base-content/60">正在读取当前登录状态…</p>
        </section>
      </Show>

      <Show when={!loading() && unsupportedReason()}>
        <section class="flex flex-1 flex-col justify-center px-4 pb-5">
          <div role="alert" class="alert alert-info alert-soft items-start">
            <span class="text-lg" aria-hidden="true">↗</span>
            <div>
              <h2 class="font-semibold">需要转转页面</h2>
              <p class="mt-1 text-sm leading-relaxed">{unsupportedReason()}</p>
            </div>
          </div>
          <p class="data-type mt-3 text-center text-[11px] text-base-content/50">
            快捷键 ⌘⇧U / Alt+Shift+U 也会打开此面板
          </p>
        </section>
      </Show>

      <Show when={!loading() && !unsupportedReason() && snapshot()} keyed>
        {state => (
          <>
            <Show when={adding()}>
              <form id="add-account-form" class="mx-4 mb-3 rounded-box bg-base-200 p-4" onSubmit={event => void handleAdd(event)}>
                <fieldset class="fieldset p-0">
                  <legend class="fieldset-legend text-sm font-semibold">添加测试账号</legend>
                  <label class="fieldset-label" for="uid-input">UID（支持逗号或换行批量输入）</label>
                  <textarea
                    ref={uidInputElement}
                    id="uid-input"
                    class="textarea h-20 w-full bg-base-100 data-type text-xs"
                    placeholder="10001, 10002"
                    value={uidInput()}
                    disabled={controlsLocked()}
                    onInput={event => setUidInput(event.currentTarget.value)}
                  />
                  <label class="fieldset-label mt-2" for="nickname-input">或按 nickname 查询</label>
                  <input
                    id="nickname-input"
                    class="input w-full bg-base-100"
                    placeholder="测试账号昵称"
                    value={nickname()}
                    disabled={controlsLocked() || isBatchInput()}
                    onInput={(event) => {
                      if (!event.isComposing)
                        setNickname(event.currentTarget.value)
                    }}
                    onCompositionEnd={event => setNickname(event.currentTarget.value)}
                  />
                  <label class="fieldset-label mt-2 cursor-pointer justify-start gap-2">
                    <input
                      type="checkbox"
                      class="checkbox checkbox-warning checkbox-sm"
                      checked={resident()}
                      disabled={controlsLocked() || hasResident() || isBatchInput()}
                      onChange={event => setResident(event.currentTarget.checked)}
                    />
                    <span>常驻账号（保留 7 天）</span>
                  </label>
                  <Show when={hasResident()}>
                    <p class="fieldset-label text-warning">已有常驻账号；每次只能设置一个。</p>
                  </Show>
                  <Show when={isBatchInput()}>
                    <p class="fieldset-label">批量添加会按顺序执行，并统一按普通账号保存。</p>
                  </Show>
                  <div class="mt-3 flex justify-end gap-2">
                    <button type="button" class="btn btn-ghost btn-sm" disabled={controlsLocked()} onClick={closeAddForm}>
                      取消
                    </button>
                    <button type="submit" class="btn btn-primary btn-sm" disabled={controlsLocked()}>
                      <Show when={pending() === 'add'}>
                        <span class="loading loading-spinner loading-xs" aria-hidden="true" />
                      </Show>
                      保存账号
                    </button>
                  </div>
                </fieldset>
              </form>
            </Show>

            <section class="min-h-0 flex-1 overflow-y-auto px-3 pb-2" aria-label="测试账号">
              <Show
                when={state.accounts.length > 0}
                fallback={(
                  <div class="mx-1 flex min-h-52 flex-col items-center justify-center rounded-box border border-dashed border-base-300 bg-base-200/50 px-8 text-center">
                    <div class="relay-empty" aria-hidden="true">＋</div>
                    <h2 class="mt-3 font-semibold">还没有托管账号</h2>
                    <p class="mt-1 text-sm leading-relaxed text-base-content/55">添加 UID 后，可在任何转转子域一键刷新凭据并切换。</p>
                    <button type="button" class="btn btn-sm mt-4" onClick={event => openAddForm(event.currentTarget)}>添加第一个账号</button>
                  </div>
                )}
              >
                <ul class="account-list list rounded-box bg-base-100">
                  <For each={state.accounts}>
                    {(account) => {
                      const isCurrent = () => state.currentUid === account.uid
                      const isExpired = () => account.expiresAt <= Date.now()
                      const switchPending = () => pending() === `switch:${account.uid}`

                      return (
                        <li class="list-row items-center gap-3 px-2 py-2" data-current={isCurrent()}>
                          <span class="relay-node" aria-hidden="true" />
                          <button
                            type="button"
                            class="account-button list-col-grow flex min-w-0 items-center gap-3 rounded-box px-2 py-2 text-left"
                            classList={{ 'account-button-current': isCurrent() }}
                            disabled={controlsLocked()}
                            aria-current={isCurrent() ? 'true' : undefined}
                            onClick={() => void handleSwitch(account.uid)}
                          >
                            <span class="sr-only">切换到</span>
                            <Show
                              when={account.portrait}
                              fallback={(
                                <div class="avatar avatar-placeholder shrink-0" aria-hidden="true">
                                  <div class="w-10 rounded-xl bg-base-300 text-xs font-bold text-base-content/65">
                                    <span>{accountInitials(account)}</span>
                                  </div>
                                </div>
                              )}
                            >
                              <div class="avatar shrink-0">
                                <div class="w-10 rounded-xl bg-base-300">
                                  <img src={account.portrait} alt="" referrerPolicy="no-referrer" />
                                </div>
                              </div>
                            </Show>

                            <div class="min-w-0 flex-1">
                              <div class="flex min-w-0 items-center gap-1.5">
                                <span class="truncate text-sm font-semibold">{accountName(account)}</span>
                                <Show when={switchPending()}>
                                  <span class="loading loading-spinner loading-xs text-primary" aria-hidden="true" />
                                </Show>
                              </div>
                              <p class="data-type mt-0.5 truncate text-xs text-base-content/70">{`UID ${account.uid}`}</p>
                              <div class="mt-1.5 flex flex-wrap items-center gap-1">
                                <Show when={isCurrent()}>
                                  <span class="badge badge-primary badge-xs">当前</span>
                                </Show>
                                <Show when={account.resident}>
                                  <span class="badge badge-warning badge-soft badge-xs">常驻</span>
                                </Show>
                                <Show when={account.uidEnv === '线上'}>
                                  <span class="badge badge-info badge-outline badge-xs">线上</span>
                                </Show>
                                <Show when={isExpired()}>
                                  <span class="badge badge-ghost badge-xs">已过期</span>
                                </Show>
                                <span class="text-[11px] text-base-content/65">{expiryLabel(account)}</span>
                              </div>
                            </div>
                          </button>

                          <details class="account-actions">
                            <summary class="btn btn-ghost btn-square btn-sm list-none" aria-label={`${accountName(account)} 的更多操作`}>
                              <span class="text-lg leading-none" aria-hidden="true">⋯</span>
                            </summary>
                            <ul class="account-actions-menu menu rounded-box border border-base-300 bg-base-100 p-1 shadow-sm">
                              <li>
                                <button type="button" disabled={controlsLocked()} onClick={() => void handleCopy(account.uid)}>复制 UID</button>
                              </li>
                              <li>
                                <button class="text-error" type="button" disabled={controlsLocked()} onClick={() => void handleDelete(account.uid)}>删除账号</button>
                              </li>
                            </ul>
                          </details>
                        </li>
                      )
                    }}
                  </For>
                </ul>
              </Show>
            </section>

            <footer class="border-t border-base-300 bg-base-200/60 px-4 py-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 gap-1">
                  <Show when={state.externalSession} keyed>
                    {externalSession => (
                      <button type="button" class="btn btn-ghost btn-xs max-w-36" disabled={controlsLocked()} onClick={() => void handleRestore()}>
                        <Show when={pending() === 'restore'}><span class="loading loading-spinner loading-xs" aria-hidden="true" /></Show>
                        <span class="truncate">{`恢复 ${externalSession.uid}`}</span>
                      </button>
                    )}
                  </Show>
                  <button type="button" class="btn btn-ghost btn-xs" disabled={controlsLocked() || state.currentUid === null} onClick={() => void handleClear()}>
                    <Show when={pending() === 'clear'}><span class="loading loading-spinner loading-xs" aria-hidden="true" /></Show>
                    清除登录
                  </button>
                </div>
                <div class="flex shrink-0 gap-1">
                  <input ref={importInput} type="file" class="hidden" accept="application/json,.json" onChange={event => void handleImport(event)} />
                  <button type="button" class="btn btn-ghost btn-xs" disabled={controlsLocked()} onClick={() => importInput.click()}>导入</button>
                  <button type="button" class="btn btn-ghost btn-xs" disabled={controlsLocked() || state.accounts.length === 0} onClick={() => void handleExport()}>导出</button>
                </div>
              </div>
            </footer>
          </>
        )}
      </Show>

      <Show when={!loading() && !unsupportedReason() && !snapshot()}>
        <section class="flex flex-1 flex-col items-center justify-center gap-3 px-6 pb-6 text-center">
          <p class="text-sm text-base-content/60">无法读取插件状态</p>
          <button type="button" class="btn btn-sm" onClick={() => void initialize()}>重试</button>
        </section>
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
