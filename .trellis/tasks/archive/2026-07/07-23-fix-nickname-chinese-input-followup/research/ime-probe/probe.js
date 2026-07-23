const storageKey = 'ime-probe-events'
const eventLog = document.querySelector('#event-log')
const clearButton = document.querySelector('#clear-log')
const eventNames = [
  'focusin',
  'focusout',
  'keydown',
  'keyup',
  'beforeinput',
  'input',
  'compositionstart',
  'compositionupdate',
  'compositionend',
]

let entries = []

try {
  entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
}
catch {
  entries = []
}

function render() {
  eventLog.textContent = entries.join('\n')
  eventLog.scrollTop = eventLog.scrollHeight
}

function record(event) {
  const target = event.target
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement))
    return

  const fields = [
    event.type,
    target.id,
    `value=${JSON.stringify(target.value)}`,
  ]

  if ('key' in event)
    fields.push(`key=${JSON.stringify(event.key)}`)
  if ('data' in event)
    fields.push(`data=${JSON.stringify(event.data)}`)
  if ('inputType' in event)
    fields.push(`inputType=${JSON.stringify(event.inputType)}`)
  if ('isComposing' in event)
    fields.push(`isComposing=${event.isComposing}`)

  entries.push(fields.join(' '))
  entries = entries.slice(-80)
  localStorage.setItem(storageKey, JSON.stringify(entries))
  render()
}

for (const eventName of eventNames)
  document.addEventListener(eventName, record, true)

clearButton.addEventListener('click', () => {
  entries = []
  localStorage.removeItem(storageKey)
  render()
})

render()
