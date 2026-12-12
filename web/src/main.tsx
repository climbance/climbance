import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { reloadOnStaleChunk } from './lib/fresh'
import { listenForInstall } from './lib/install'
import { restoreLoginPath } from './lib/loginPath'
import { reportUncaught } from './lib/reported'
import { follow as followTheme } from './lib/theme'

followTheme()
reportUncaught()
reloadOnStaleChunk()
listenForInstall()
restoreLoginPath()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
