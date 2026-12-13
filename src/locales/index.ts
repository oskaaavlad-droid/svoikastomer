import en from './en.json'
import ru from './ru.json'
const dictionaries: Record<string, Record<string, string>> = { en, ru }
let current = 'en'
try {
  if (localStorage.getItem('ubb.language') === 'ru') current = 'ru'
} catch {
  /* Storage is optional */
}
document.documentElement.lang = current
export function language() {
  return current
}
export function setLanguage(code: string) {
  current = code === 'ru' ? 'ru' : 'en'
  document.documentElement.lang = current
  try {
    localStorage.setItem('ubb.language', current)
  } catch {
    /* tab only */
  }
}
// English source phrases are stable message IDs. Never pass document text or source code here.
export function t(key: string): string {
  const dict = dictionaries[current]
  if (Object.hasOwn(dict, key)) return dict[key]
  if (current === 'en') return key
  if (
    /^(?:TypeError|SyntaxError|RangeError|DOMException|InvalidStateError|QuotaExceededError|NotAllowedError|SecurityError):/.test(
      key,
    )
  )
    return t('Data error')
  const mapped = key.match(/^CSS animation (.+) mapped to (.+)$/)
  if (mapped) return `${t('CSS animation')} ${mapped[1]} ${t('mapped to')} ${t(mapped[2])}`
  if (/^\d+ KB$/.test(key)) return key.replace('KB', t('KB'))
  if (key.startsWith('Cannot export ')) return t('Cannot export') + ' ' + key.slice(14)
  if (key.startsWith('Rich text kept in ')) return t('Rich text kept in') + ' ' + key.slice(18)
  const prefix = key.match(/^(Variant|Image|Repair|Color) (.+)$/)
  if (prefix) return t(prefix[1]) + ' ' + prefix[2]
  if (key.includes(': ')) return key.split(': ').map(t).join(': ')
  if (key.includes(' · ')) return key.split(' · ').map(t).join(' · ')
  return key
}
