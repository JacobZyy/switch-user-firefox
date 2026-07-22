import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

export default defineConfig({
  modules: ['@wxt-dev/module-solid'],
  manifest: ({ browser, manifestVersion }) => ({
    name: 'Switch User',
    description: 'Switch Zhuanzhuan test users from the active browser tab.',
    permissions: ['storage', 'cookies', 'activeTab'],
    host_permissions: [
      '*://*.zhuanzhuan.com/*',
      'https://qaguest.zhuanspirit.com/*',
      'http://appqa.zhuaninc.com/*',
    ],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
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
