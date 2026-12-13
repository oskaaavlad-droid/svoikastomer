import { t } from './locales'
// Native prompt/confirm are blocked in many embedded editors. Use a modal form with focus restoration.
function ask(label: string, initial?: string) {
  return new Promise<string | null>((resolve) => {
    label = t(label)
    const box = document.createElement('dialog'),
      form = document.createElement('form'),
      title = document.createElement('h3'),
      field = document.createElement('input'),
      buttons = document.createElement('div'),
      cancel = document.createElement('button'),
      submit = document.createElement('button')
    box.className = 'ask'
    box.setAttribute('aria-label', label + ' ' + t('dialog'))
    title.textContent = label
    form.method = 'dialog'
    form.append(title)
    if (initial !== undefined) {
      field.value = initial
      field.setAttribute('aria-label', label)
      form.append(field)
    }
    buttons.className = 'row'
    cancel.type = 'button'
    cancel.textContent = t('Cancel')
    cancel.onclick = () => box.close()
    submit.className = 'primary'
    submit.value = 'ok'
    submit.textContent = t(initial === undefined ? 'Confirm' : 'Save')
    buttons.append(cancel, submit)
    form.append(buttons)
    box.append(form)
    box.onclose = () => {
      box.remove()
      resolve(box.returnValue === 'ok' ? field.value.trim() : null)
    }
    document.body.append(box)
    box.showModal()
    field.select()
  })
}
export const promptText = (label: string, initial = '') => ask(label, initial)
export async function confirmAction(label: string) {
  return (await ask(label)) !== null
}
