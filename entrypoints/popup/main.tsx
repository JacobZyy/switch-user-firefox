import { render } from 'solid-js/web'

import App from './App'
import './style.css'

const searchParams = new URLSearchParams(window.location.search)
const surface = searchParams.get('view') === 'add' ? 'add' : 'popup'
const rawTargetTabId = searchParams.get('targetTabId')
const parsedTargetTabId = rawTargetTabId === null || rawTargetTabId.trim() === ''
  ? Number.NaN
  : Number(rawTargetTabId)
const targetTabId = surface === 'add'
  && Number.isSafeInteger(parsedTargetTabId)
  && parsedTargetTabId >= 0
  ? parsedTargetTabId
  : undefined

document.documentElement.dataset.surface = surface
document.title = surface === 'add' ? '添加账号' : '账号切换'

render(
  () => <App surface={surface} targetTabId={targetTabId} />,
  document.getElementById('root')!,
)
