import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'
import { TARGET_SITE_MATCH_PATTERN } from '../shared/site'
import {
  clearTerminalNotice,
  getTerminalTab,
  isTerminalCookieChange,
  MONITOR_KEY_PREFIX,
  NOTICE_KEY_PREFIX,
  readTerminalExpectation,
  readTerminalStatus,
} from '../terminal/monitor'

export default defineBackground(() => {
  const badge = browser.action ?? browser.browserAction
  const pendingBadges = new Map<number, Promise<void>>()

  async function updateBadge(tabId: number, storeId?: string): Promise<void> {
    const tab = await getTerminalTab(tabId, storeId)
    if (!tab) {
      await badge.setBadgeText({ tabId, text: '' })
      return
    }

    const expected = await readTerminalExpectation(tab)
    if (expected === undefined) {
      await badge.setBadgeText({ tabId, text: '' })
      return
    }

    const status = await readTerminalStatus(tab, expected)
    if (!status.mismatch && status.dismissed)
      await clearTerminalNotice(tabId)

    await badge.setBadgeText({ tabId, text: status.mismatch && !status.dismissed ? 'T!' : '' })
  }

  function reportBadgeError(error: unknown): void {
    console.warn('无法更新 T 值提醒', error)
  }

  async function queueBadge(tabId: number, storeId?: string): Promise<void> {
    const previous = pendingBadges.get(tabId)
    const pending = (async () => {
      await previous
      try {
        await updateBadge(tabId, storeId)
      }
      catch (error) {
        reportBadgeError(error)
      }
    })()
    pendingBadges.set(tabId, pending)
    await pending
    if (pendingBadges.get(tabId) === pending)
      pendingBadges.delete(tabId)
  }

  async function updateOpenTabs(changedStoreId?: string): Promise<void> {
    try {
      const [stores, tabs] = await Promise.all([
        browser.cookies.getAllCookieStores(),
        browser.tabs.query({ url: TARGET_SITE_MATCH_PATTERN }),
      ])
      const siteTabIds = new Set(tabs.map(tab => tab.id))
      await Promise.all(stores.filter(store => changedStoreId === undefined || store.id === changedStoreId)
        .flatMap(store => store.tabIds.filter(tabId => siteTabIds.has(tabId)).map(tabId => queueBadge(tabId, store.id))))
    }
    catch (error) {
      reportBadgeError(error)
    }
  }

  browser.cookies.onChanged.addListener((change) => {
    if (isTerminalCookieChange(change))
      void updateOpenTabs(change.cookie.storeId)
  })
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === 'complete')
      void queueBadge(tabId)
  })
  browser.tabs.onRemoved.addListener((tabId) => {
    clearTerminalNotice(tabId).catch(reportBadgeError)
  })
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some(key => key.startsWith(MONITOR_KEY_PREFIX)))
      void updateOpenTabs()

    if (area === 'session') {
      for (const [key, change] of Object.entries(changes)) {
        if (key.startsWith(NOTICE_KEY_PREFIX) && change.oldValue !== change.newValue)
          void queueBadge(Number(key.slice(NOTICE_KEY_PREFIX.length)))
      }
    }
  })
  browser.runtime.onInstalled.addListener(() => void updateOpenTabs())
  browser.runtime.onStartup.addListener(() => void updateOpenTabs())
})
