import type { TerminalRequest } from '../terminal/monitor'
import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'
import { TARGET_SITE_MATCH_PATTERN } from '../shared/site'
import { handleTerminalCommand, repairChangedCookie, restoreTerminalTab } from '../terminal/control'
import { isTerminalCookieChange } from '../terminal/monitor'

export default defineBackground(() => {
  // Serialize user actions and cookie events. The durable hold lives in storage.
  let pending = Promise.resolve()
  function enqueue(action: () => Promise<void>): void {
    const previous = pending
    pending = (async () => {
      await previous
      try {
        await action()
      }
      catch (error) {
        console.warn('T 值操作失败', error)
      }
    })()
  }

  browser.runtime.onMessage.addListener((request: TerminalRequest, _sender, respond) => {
    if (request?.type !== 'terminal-control')
      return
    enqueue(async () => {
      try {
        await handleTerminalCommand(request)
        respond({ ok: true })
      }
      catch (error) {
        respond({ ok: false, error: error instanceof Error ? error.message : 'T 值操作失败' })
      }
    })
    return true
  })
  browser.cookies.onChanged.addListener((change) => {
    if (isTerminalCookieChange(change))
      enqueue(() => repairChangedCookie(change))
  })
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === 'complete')
      enqueue(() => restoreTerminalTab(tabId))
  })

  async function restoreOpenTabs(): Promise<void> {
    const tabs = await browser.tabs.query({ url: TARGET_SITE_MATCH_PATTERN })
    for (const { id } of tabs) {
      if (id !== undefined)
        enqueue(() => restoreTerminalTab(id))
    }
  }
  browser.runtime.onStartup.addListener(() => enqueue(restoreOpenTabs))
  browser.runtime.onInstalled.addListener(() => enqueue(restoreOpenTabs))
})
