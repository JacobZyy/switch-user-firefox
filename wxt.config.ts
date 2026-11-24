import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'
import { TARGET_SITE_MATCH_PATTERN } from './shared/site'

const icons = {
  16: 'icon-16.png',
  32: 'icon-32.png',
  48: 'icon-48.png',
  64: 'icon-64.png',
  128: 'icon-128.png',
}

export default defineConfig({
  modules: ['@wxt-dev/module-solid'],
  manifest: ({ browser, manifestVersion }) => ({
    name: 'Switch User',
    description: 'Switch Zhuanzhuan test users from the active browser tab.',
    icons,
    [manifestVersion === 3 ? 'action' : 'browser_action']: { default_icon: icons },
    permissions: ['storage', 'cookies', 'activeTab'],
    host_permissions: [
      TARGET_SITE_MATCH_PATTERN,
      'https://qaguest.zhuanspirit.com/*',
      'http://appqa.zhuaninc.com/*',
    ],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              // AMO assigned this ID to signed version 2.0.0; keep it for every update.
              id: '{7456a5c7-d816-4f16-bc41-19a6a24162a2}',
              strict_min_version: '140.0',
              data_collection_permissions: {
                required: [
                  'authenticationInfo',
                  'personallyIdentifyingInfo',
                  'websiteContent',
                ],
              },
            },
          },
        }
      : {}),
    commands: {
      [manifestVersion === 3 ? '_execute_action' : '_execute_browser_action']: {
        suggested_key: {
          default: 'Alt+Shift+U',
          mac: 'Command+Shift+U',
        },
      },
    },
  }),
  vite: () => ({
    plugins: [tailwindcss()],
  }),
})
