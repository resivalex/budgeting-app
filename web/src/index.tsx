import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { BrowserRouter } from 'react-router-dom'
import { Provider as JotaiProvider } from 'jotai'
import { AppContainer } from './components'

// A new service worker took over: reload to run the new version.
// No controller means first install, nothing to replace.
if (navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
    once: true,
  })
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)
root.render(
  <React.StrictMode>
    <JotaiProvider>
      <BrowserRouter>
        <AppContainer />
      </BrowserRouter>
    </JotaiProvider>
  </React.StrictMode>,
)
