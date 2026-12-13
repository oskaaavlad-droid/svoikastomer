import { t } from './locales'
const status = document.querySelector<HTMLElement>('#root [role="status"]')!
status.textContent = t('Loading editor…')
document.querySelector('#root a')!.textContent = t('Reload preview')
function failed() {
  if (status.isConnected) status.textContent = t('The editor could not start. Please reload the preview.')
}
window.addEventListener('error', failed, { once: true })
setTimeout(() => {
  if (status.isConnected && status.textContent === t('Loading editor…'))
    status.textContent = t('Still loading. If this continues, reload the preview.')
}, 15000)
import('./main').catch((err) => {
  console.error(err)
  failed()
})
