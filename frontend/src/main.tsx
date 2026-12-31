
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import '@fontsource-variable/inter'

import { AuthProvider } from './context/AuthProvider'
import { ThemeProvider } from './context/ThemeContext'
import { NavigationHistoryProvider } from './context/NavigationHistoryProvider'
import PWAController from './components/PWAController'

import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <NavigationHistoryProvider>
        <ThemeProvider>
          <AuthProvider>
            <App />
            <PWAController />
          </AuthProvider>
        </ThemeProvider>
      </NavigationHistoryProvider>
    </BrowserRouter>
  </StrictMode>,
)
