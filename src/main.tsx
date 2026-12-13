import { t } from './locales'
import { createRoot } from 'react-dom/client'
import { starter } from './templates'
import { load } from './store'
import { App } from './App'
import './style.css'
const root = createRoot(document.getElementById('root')!)
load()
  .then((ps) =>
    root.render(
      <App initial={ps.find((p) => p.id === localStorage.getItem('active')) ?? ps[0] ?? starter()} />,
    ),
  )
  .catch(() => root.render(<p>{t('Could not open projects. Please enable browser storage and reload.')}</p>))
