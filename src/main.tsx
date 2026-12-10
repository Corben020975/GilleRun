import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { initSecrets } from './lib/secrets'

// Petite vibration à chaque bouton touché (téléphone uniquement)
if (Capacitor.isNativePlatform()) {
  document.addEventListener(
    'click',
    (e) => {
      if ((e.target as HTMLElement | null)?.closest('button:not(:disabled)'))
        void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined)
    },
    { capture: true },
  )
}

// Les clés chiffrées sont chargées avant d'afficher l'app
void initSecrets().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
